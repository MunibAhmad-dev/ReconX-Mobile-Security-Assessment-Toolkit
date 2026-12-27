import { randomUUID } from 'node:crypto';
import { audit, now, sql } from '../db.js';
import { AppError, notFound } from '../errors.js';
import { patientDns } from '../scanner/dns.js';
import { ScanHttp } from '../scanner/http.js';
import { parseTarget } from '../scanner/target.js';
import { randomToken } from './crypto.js';
import { planError, planOf, requireRoom } from './plans.js';

const FILE = '/.well-known/reconx-verify.txt';
const INTERVAL = { daily: 864e5, weekly: 7 * 864e5 };
const VALID_DAYS = 90; // ownership can change, so it must be proven again

const fresh = (row) => !!row?.verified_at && Date.now() - Date.parse(row.verified_at) < VALID_DAYS * 864e5;

const present = (row) => ({
  id: row.id, host: row.host, verified: fresh(row), verifiedBy: row.verified_by, monitor: row.monitor, nextRunAt: row.next_run_at,
  proof: {
    dnsName: row.host.startsWith('localhost') ? null : `_reconx.${row.host}`,
    filePath: FILE, value: `reconx-verify=${row.token}`,
  },
  scores: sql("SELECT score FROM scans WHERE user_id = ? AND host = ? AND status = 'complete' ORDER BY created_at DESC LIMIT 12")
    .all(row.user_id, row.host).map((r) => r.score).reverse(),
});

/** Verified directly, or through a verified parent domain. */
export function isVerified(userId, target) {
  if (target.lab) return true; // the practice target only exists on this machine
  const rows = sql('SELECT * FROM targets WHERE user_id = ? AND verified_at IS NOT NULL').all(userId);
  return rows.some((r) => fresh(r) && (r.host === target.label || (target.domain && target.label.endsWith(`.${r.host}`))));
}

export const listTargets = (userId) =>
  sql('SELECT * FROM targets WHERE user_id = ? ORDER BY created_at DESC').all(userId).map(present);

const find = (userId, id) => {
  const row = sql('SELECT * FROM targets WHERE id = ? AND user_id = ?').get(id, userId);
  if (!row) throw notFound('This target');
  return row;
};

export function addTarget(userId, input) {
  const target = parseTarget(input);
  const old = sql('SELECT * FROM targets WHERE user_id = ? AND host = ?').get(userId, target.label);
  if (old) return present(old);
  if (!target.lab) requireRoom(userId, 'targets');
  const id = randomUUID();
  sql('INSERT INTO targets (id, user_id, host, token, verified_at, verified_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, userId, target.label, randomToken(), target.lab ? now() : null, target.lab ? 'local' : null, now());
  audit(userId, 'target.added', target.label);
  return present(find(userId, id));
}

/** Looks for the token in DNS or in a file that only the site owner can publish. */
export async function verifyTarget(userId, id, { resolver = patientDns({ signal: AbortSignal.timeout(15_000) }), http } = {}) {
  const row = find(userId, id);
  const expected = `reconx-verify=${row.token}`;
  const target = parseTarget(row.host);
  let method = null;

  const txt = target.domain ? await resolver.resolveTxt(`_reconx.${row.host}`).catch(() => []) : [];
  if (txt.some((parts) => parts.join('').trim() === expected)) method = 'dns';

  if (!method) {
    http ??= new ScanHttp(target, { budget: 2, signal: AbortSignal.timeout(30_000) });
    // Same host only: a redirect elsewhere would prove nothing about this one.
    const base = target.lab ? [`http://${row.host}`] : [`https://${row.host}`, `http://${row.host}`];
    for (const origin of base) {
      const res = await http.get(origin + FILE).catch(() => null);
      if (res?.status === 200 && res.body.trim() === expected) { method = 'file'; break; }
    }
  }
  if (!method) {
    throw new AppError(422, 'proof_not_found', 'The verification code was not found yet. DNS changes can take a few minutes.');
  }
  sql('UPDATE targets SET verified_at = ?, verified_by = ? WHERE id = ?').run(now(), method, id);
  audit(userId, 'target.verified', `${row.host} (${method})`);
  return present(find(userId, id));
}

export function setMonitor(userId, id, monitor) {
  const row = find(userId, id);
  if (monitor !== 'off' && !fresh(row)) throw new AppError(403, 'not_verified', 'Verify this target before turning on monitoring.');
  const plan = planOf(userId);
  if (monitor !== 'off' && !plan.monitoring.includes(monitor)) throw planError(`The ${plan.name} plan does not include ${monitor} monitoring. Upgrade to use it.`);
  const next = monitor === 'off' ? null : new Date(Date.now() + INTERVAL[monitor]).toISOString();
  sql('UPDATE targets SET monitor = ?, next_run_at = ? WHERE id = ?').run(monitor, next, id);
  audit(userId, 'target.monitor', `${row.host}: ${monitor}`);
  return present(find(userId, id));
}

export function deleteTarget(userId, id) {
  const row = find(userId, id);
  sql('DELETE FROM targets WHERE id = ?').run(id);
  audit(userId, 'target.removed', row.host);
}

/** Targets whose scheduled check is due. Moves the schedule forward right away. */
export function takeDueTargets() {
  const due = sql("SELECT * FROM targets WHERE monitor <> 'off' AND next_run_at <= ?").all(now());
  for (const row of due) {
    if (fresh(row)) sql('UPDATE targets SET next_run_at = ? WHERE id = ?').run(new Date(Date.now() + INTERVAL[row.monitor]).toISOString(), row.id);
    else sql("UPDATE targets SET monitor = 'off', next_run_at = NULL WHERE id = ?").run(row.id);
  }
  return due.map((row) => ({ ...row, expired: !fresh(row) }));
}

export const retryLater = (id, minutes = 5) =>
  sql('UPDATE targets SET next_run_at = ? WHERE id = ?').run(new Date(Date.now() + minutes * 60_000).toISOString(), id);
