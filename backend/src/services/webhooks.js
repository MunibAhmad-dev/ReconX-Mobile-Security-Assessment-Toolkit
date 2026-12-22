import { createHmac, randomUUID } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { config } from '../config.js';
import { audit, now, sql } from '../db.js';
import { AppError, notFound } from '../errors.js';
import { resolvePublic } from '../scanner/target.js';
import { open, randomToken, seal } from './crypto.js';
import { notify } from './notifications.js';
import { planOf, requireRoom } from './plans.js';

/**
 * Signed callbacks to the customer's own systems. Deliveries are stored first
 * and sent afterwards, so a restart or an outage on the other side loses nothing.
 */
const RETRY_MINUTES = [1, 5, 30, 180]; // then the delivery is given up
const DISABLE_AFTER = 20; // failed attempts in a row

const isLocal = (url) => config.localWebhooks && url.hostname === 'localhost' && url.protocol === 'http:';
const present = (w) => ({
  id: w.id, url: w.url, active: !!w.active, createdAt: w.created_at,
  deliveries: sql('SELECT event, status, response, attempts, created_at AS createdAt FROM webhook_deliveries WHERE webhook_id = ? ORDER BY rowid DESC LIMIT 5').all(w.id),
});

export const listWebhooks = (userId) => sql('SELECT * FROM webhooks WHERE user_id = ? ORDER BY created_at DESC').all(userId).map(present);

function find(userId, id) {
  const row = sql('SELECT * FROM webhooks WHERE id = ? AND user_id = ?').get(id, userId);
  if (!row) throw notFound('This webhook');
  return row;
}

export async function addWebhook(userId, input) {
  requireRoom(userId, 'webhooks');
  const refuse = (m) => new AppError(422, 'invalid_url', m, { url: m });
  const url = URL.canParse(input) ? new URL(input) : null;
  if (!url || url.username || url.password) throw refuse('Enter a full address, e.g. https://example.com/hooks');
  if (!isLocal(url)) {
    if (url.protocol !== 'https:') throw refuse('The address must start with https://');
    await resolvePublic(url.hostname).catch((e) => { throw refuse(e.message); });
  }
  const id = randomUUID();
  const secret = `whsec_${randomToken()}`;
  sql('INSERT INTO webhooks (id, user_id, url, secret, created_at) VALUES (?, ?, ?, ?, ?)').run(id, userId, url.href, seal(secret), now());
  audit(userId, 'webhook.added', url.host);
  return { ...present(find(userId, id)), secret };
}

export function deleteWebhook(userId, id) {
  const row = find(userId, id);
  sql('DELETE FROM webhooks WHERE id = ?').run(id);
  audit(userId, 'webhook.deleted', new URL(row.url).host);
}

/** Sends a test event and waits for the answer. Also switches a disabled webhook on again. */
export async function testWebhook(userId, id) {
  const hook = find(userId, id);
  sql('UPDATE webhooks SET active = 1, failures = 0 WHERE id = ?').run(id);
  const delivery = queue(hook, 'test', { message: 'Your webhook works.' });
  await send(delivery);
  return present(find(userId, id));
}

function queue(hook, event, data) {
  const id = randomUUID();
  const payload = JSON.stringify({ id, event, createdAt: now(), data });
  sql('INSERT INTO webhook_deliveries (id, webhook_id, event, payload, next_try_at, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, hook.id, event, payload, now(), now());
  return id;
}

/** Queues an event for every active webhook of the account. */
export function publish(userId, event, data) {
  if (!planOf(userId).webhooks) return;
  const hooks = sql('SELECT * FROM webhooks WHERE user_id = ? AND active = 1').all(userId);
  if (!hooks.length) return;
  hooks.forEach((h) => queue(h, event, data));
  // After the current database transaction, never inside it.
  setImmediate(() => deliverDue().catch((e) => console.error('Webhooks failed', e)));
}

export async function deliverDue() {
  const due = sql("SELECT d.id FROM webhook_deliveries d JOIN webhooks w ON w.id = d.webhook_id WHERE d.status = 'pending' AND w.active = 1 AND d.next_try_at <= ? ORDER BY d.rowid LIMIT 50").all(now());
  await Promise.all(due.map((d) => send(d.id)));
}

async function send(id) {
  // Moving the time forward first claims the delivery, so it is never sent twice at once.
  const claimed = sql("UPDATE webhook_deliveries SET attempts = attempts + 1, next_try_at = ? WHERE id = ? AND status = 'pending' AND next_try_at <= ? RETURNING *")
    .get(new Date(Date.now() + 60_000).toISOString(), id, now());
  if (!claimed) return;
  const hook = sql('SELECT * FROM webhooks WHERE id = ?').get(claimed.webhook_id);
  const time = Math.floor(Date.now() / 1000);
  const signature = createHmac('sha256', open(hook.secret)).update(`${time}.${claimed.payload}`).digest('hex');
  let ok = false;
  let response;
  try {
    const status = await post(new URL(hook.url), claimed.payload, { 'x-reconx-event': claimed.event, 'x-reconx-signature': `t=${time},v1=${signature}` });
    ok = status >= 200 && status < 300;
    response = `HTTP ${status}`;
  } catch (e) {
    response = (e.code ?? e.message).slice(0, 100);
  }

  const wait = RETRY_MINUTES[claimed.attempts - 1];
  sql('UPDATE webhook_deliveries SET status = ?, response = ?, next_try_at = ? WHERE id = ?')
    .run(ok ? 'delivered' : wait ? 'pending' : 'failed', response, new Date(Date.now() + (wait ?? 0) * 60_000).toISOString(), id);
  const updated = sql('UPDATE webhooks SET failures = CASE WHEN ? THEN 0 ELSE failures + 1 END WHERE id = ? RETURNING *').get(ok ? 1 : 0, hook.id);
  if (updated?.active && updated.failures >= DISABLE_AFTER) {
    sql('UPDATE webhooks SET active = 0 WHERE id = ?').run(hook.id);
    notify(hook.user_id, null, 'warning', 'A webhook was switched off', `${new URL(hook.url).host} did not answer ${DISABLE_AFTER} times in a row. Send a test event to switch it on again.`);
  }
  sql("DELETE FROM webhook_deliveries WHERE webhook_id = ? AND status <> 'pending' AND rowid NOT IN (SELECT rowid FROM webhook_deliveries WHERE webhook_id = ? ORDER BY rowid DESC LIMIT 50)").run(hook.id, hook.id);
}

/** Connects only to the checked address and never follows redirects. Returns the status code. */
async function post(url, body, headers) {
  const { address, family } = await resolvePublic(url.hostname, { lab: isLocal(url) });
  return new Promise((resolve, reject) => {
    const req = (url.protocol === 'https:' ? https : http).request(url, {
      method: 'POST', agent: false, signal: AbortSignal.timeout(10_000),
      lookup: (_h, o, cb) => (o.all ? cb(null, [{ address, family }]) : cb(null, address, family)),
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), 'user-agent': 'ReconX-Webhook/1', ...headers },
    }, (res) => { res.resume(); resolve(res.statusCode); });
    req.on('error', reject);
    req.end(body);
  });
}
