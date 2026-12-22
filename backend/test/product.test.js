import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import http from 'node:http';
import { after, before, test } from 'node:test';

process.env.DATABASE_FILE = ':memory:';
process.env.LAB_PORTS = '4192,4193';
process.env.VULN_FEEDS = 'off';
const { createApp } = await import('../src/app.js');
const { sql } = await import('../src/db.js');
const { currentStep, totp } = await import('../src/services/crypto.js');
const { mail } = await import('../src/services/mailer.js');
const { setPlan } = await import('../src/services/plans.js');
const { startLab } = await import('../lab/server.js');

const inbox = [];
mail.deliver = async (m) => { inbox.push(m); };
const PASSWORD = 'correct horse battery';
let server, base, lab;

async function call(method, path, { body, token, raw } = {}) {
  const res = await fetch(base + path, {
    method, body: body && JSON.stringify(body),
    headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
  });
  if (raw) return res;
  const text = await res.text();
  return { status: res.status, ...(text ? JSON.parse(text) : {}) };
}
const join = async (email) => {
  const r = await call('POST', '/api/auth/register', { body: { name: 'Test User', email, password: PASSWORD } });
  assert.equal(r.status, 201);
  return { token: r.accessToken, id: r.user.id, email, refreshToken: r.refreshToken };
};
const login = (email, password = PASSWORD) => call('POST', '/api/auth/login', { body: { email, password } });
const tick = () => new Promise((r) => setTimeout(r, 30));
const lastCode = async (email) => { await tick(); return inbox.findLast((m) => m.to === email).text.match(/\d{8}/)[0]; };

before(async () => {
  lab = startLab([4192, 4193]);
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); lab.forEach((s) => s.close()); });

test('email address is verified with a code that works once', async () => {
  const u = await join('verify@example.com');
  const me = async () => (await call('GET', '/api/auth/me', u)).user;
  assert.equal((await me()).emailVerified, false);
  assert.equal((await call('POST', '/api/auth/verify-email', { ...u, body: { code: 'wrong-code' } })).error.code, 'bad_code');
  const code = await lastCode(u.email);
  assert.equal((await call('POST', '/api/auth/verify-email', { ...u, body: { code } })).user.emailVerified, true);
  // A new address starts unverified again.
  await call('PATCH', '/api/auth/me', { ...u, body: { email: 'verify2@example.com' } });
  assert.equal((await me()).emailVerified, false);
  assert.equal((await call('POST', '/api/auth/verify-email', { ...u, body: { code } })).status, 422);
});

test('five wrong guesses make a code useless', async () => {
  const u = await join('guess@example.com');
  const code = await lastCode(u.email);
  for (let i = 0; i < 5; i++) await call('POST', '/api/auth/verify-email', { ...u, body: { code: '00000000' } });
  assert.equal((await call('POST', '/api/auth/verify-email', { ...u, body: { code } })).error.code, 'bad_code');
});

test('forgotten password: same answer for unknown accounts, and old sessions end', async () => {
  const u = await join('forgot@example.com');
  const known = await call('POST', '/api/auth/forgot', { body: { email: u.email } });
  const unknown = await call('POST', '/api/auth/forgot', { body: { email: 'nobody@example.com' } });
  assert.deepEqual(known, unknown);
  await tick();
  assert.ok(!inbox.some((m) => m.to === 'nobody@example.com'));

  const reset = (body) => call('POST', '/api/auth/reset', { body });
  const code = await lastCode(u.email);
  assert.equal((await reset({ email: 'nobody@example.com', code, password: 'a brand new one' })).error.code, 'bad_code');
  assert.equal((await reset({ email: u.email, code, password: 'a brand new one' })).status, 204);
  assert.equal((await reset({ email: u.email, code, password: 'another new one' })).error.code, 'bad_code');
  assert.equal((await call('GET', '/api/auth/me', u)).status, 401);
  assert.equal((await login(u.email)).status, 401);
  assert.equal((await login(u.email, 'a brand new one')).status, 200);
});

test('changing the password keeps this device and signs out the others', async () => {
  const u = await join('change@example.com');
  const other = await login(u.email);
  const { sessions } = await call('GET', '/api/auth/sessions', u);
  assert.equal(sessions.length, 2);
  assert.equal(sessions.filter((s) => s.current).length, 1);
  const change = (current) => call('POST', '/api/auth/password', { ...u, body: { current, password: 'something else 9' } });
  assert.equal((await change('wrong')).status, 403);
  assert.equal((await change(PASSWORD)).status, 204);
  assert.equal((await call('GET', '/api/auth/me', { token: other.accessToken })).status, 401);
  assert.equal((await call('GET', '/api/auth/me', u)).status, 200);
});

test('a session can be ended from another device, but not by another user', async () => {
  const u = await join('device@example.com');
  const stranger = await join('stranger@example.com');
  const other = await login(u.email);
  const { sessions } = await call('GET', '/api/auth/sessions', u);
  const id = sessions.find((s) => !s.current).id;
  assert.equal((await call('DELETE', `/api/auth/sessions/${id}`, stranger)).status, 404);
  assert.equal((await call('DELETE', `/api/auth/sessions/${id}`, u)).status, 204);
  assert.equal((await call('GET', '/api/auth/me', { token: other.accessToken })).status, 401);
  assert.equal((await call('POST', '/api/auth/refresh', { body: { refreshToken: other.refreshToken } })).status, 401);
});

test('two-factor login: a code works once, recovery codes work once', async () => {
  // Published test vector of RFC 6238.
  assert.equal(totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082');

  const u = await join('twofactor@example.com');
  const { secret, url } = await call('POST', '/api/auth/2fa/setup', u);
  assert.match(url, /^otpauth:\/\/totp\/ReconX:/);
  assert.ok(!sql('SELECT totp_secret FROM users WHERE id = ?').get(u.id).totp_secret.includes(secret), 'stored encrypted');
  assert.equal((await call('POST', '/api/auth/2fa/enable', { ...u, body: { code: 'abcdef' } })).status, 422);
  const used = totp(secret, currentStep());
  const { recoveryCodes } = await call('POST', '/api/auth/2fa/enable', { ...u, body: { code: used } });
  assert.equal(recoveryCodes.length, 8);

  const first = await login(u.email);
  assert.equal(first.twoFactorRequired, true);
  assert.equal(first.accessToken, undefined);
  assert.equal((await call('GET', '/api/auth/me', { token: first.challenge })).status, 401, 'the challenge is not a session');
  const second = (code) => call('POST', '/api/auth/login/2fa', { body: { challenge: first.challenge, code } });
  assert.equal((await second(used)).status, 401, 'an already used code is refused');
  assert.ok((await second(totp(secret, currentStep() + 1))).accessToken);
  assert.ok((await second(recoveryCodes[0].toUpperCase())).accessToken);
  assert.equal((await second(recoveryCodes[0])).status, 401);

  assert.equal((await call('POST', '/api/auth/2fa/disable', { ...u, body: { password: 'wrong' } })).status, 403);
  assert.equal((await call('POST', '/api/auth/2fa/disable', { ...u, body: { password: PASSWORD } })).status, 204);
  assert.ok((await login(u.email)).accessToken);
});

test('plans limit targets, monitoring, keys and webhooks, and end on time', async () => {
  const u = await join('plan@example.com');
  const add = (host) => call('POST', '/api/targets', { ...u, body: { host } });
  assert.equal((await add('one.example.com')).status, 201);
  assert.equal((await add('two.example.com')).status, 201);
  assert.equal((await add('three.example.com')).error.code, 'plan_limit');
  const { target } = await add('localhost:4192'); // the practice site never counts
  const monitor = (interval) => call('PATCH', `/api/targets/${target.id}`, { ...u, body: { monitor: interval } });
  assert.equal((await monitor('daily')).status, 402);
  assert.equal((await monitor('weekly')).status, 200);
  assert.equal((await call('POST', '/api/keys', { ...u, body: { name: 'CI', scope: 'scan' } })).status, 402);
  assert.equal((await call('POST', '/api/webhooks', { ...u, body: { url: 'https://example.com/' } })).status, 402);

  // The monthly limit is checked before any request is sent.
  for (let i = 0; i < 20; i++) sql("INSERT INTO audit_log (user_id, action, detail, created_at) VALUES (?, 'scan.started', 'example.com (manual)', ?)").run(u.id, new Date().toISOString());
  assert.equal((await call('POST', '/api/scans', { ...u, body: { target: 'example.com', modules: ['headers'], authorized: true } })).error.code, 'plan_limit');

  setPlan(u.id, 'pro', 30);
  const plan = await call('GET', '/api/plan', u);
  assert.equal(plan.current, 'pro');
  assert.equal(plan.usage.scans, 20);
  assert.equal((await add('three.example.com')).status, 201);
  sql("UPDATE users SET plan_expires_at = '2020-01-01' WHERE id = ?").run(u.id);
  assert.equal((await call('GET', '/api/plan', u)).current, 'free');
});

test('API keys: shown once, limited to their scope, useless after deletion or downgrade', async () => {
  const u = await join('keys@example.com');
  setPlan(u.id, 'pro');
  const make = (scope) => call('POST', '/api/keys', { ...u, body: { name: 'CI', scope } });
  const [reader, scanner] = [await make('read'), await make('scan')];
  const list = await call('GET', '/api/keys', u);
  assert.ok(!JSON.stringify(list).includes(reader.key));
  assert.equal(sql('SELECT COUNT(*) AS n FROM api_keys WHERE key_hash = ?').get(reader.key).n, 0, 'only the hash is stored');

  const start = (key) => call('POST', '/api/scans', { token: key, body: { target: 'localhost:4193', modules: ['headers'], authorized: true } });
  assert.equal((await call('GET', '/api/scans', { token: reader.key })).status, 200);
  assert.equal((await start(reader.key)).error.code, 'read_only');
  assert.equal((await start(scanner.key)).status, 202);
  assert.equal((await call('DELETE', '/api/scans', { token: scanner.key })).status, 403);
  for (const [method, path, body] of [['GET', '/api/keys'], ['GET', '/api/webhooks'], ['GET', '/api/auth/me'], ['GET', '/api/auth/sessions'], ['PATCH', '/api/auth/me', { email: 'x@example.com' }]]) {
    assert.equal((await call(method, path, { token: scanner.key, body })).error.code, 'session_required', path);
  }
  setPlan(u.id, 'free');
  assert.equal((await call('GET', '/api/scans', { token: reader.key })).status, 402);
  setPlan(u.id, 'pro');
  assert.equal((await call('DELETE', `/api/keys/${reader.id}`, u)).status, 204);
  assert.equal((await call('GET', '/api/scans', { token: reader.key })).status, 401);
});

test('webhooks are signed, retried and cannot reach private addresses', async () => {
  const u = await join('hooks@example.com');
  setPlan(u.id, 'pro');
  const add = (url) => call('POST', '/api/webhooks', { ...u, body: { url } });
  for (const bad of ['nonsense', 'http://example.com/x', 'https://127.0.0.1/', 'https://169.254.169.254/latest', 'https://localhost/', 'https://a:b@example.com/']) {
    assert.equal((await add(bad)).error?.code, 'invalid_url', bad);
  }

  const received = [];
  let answer = 500;
  const receiver = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; }).on('end', () => { received.push({ headers: req.headers, body }); res.writeHead(answer).end(); });
  }).listen(0, '127.0.0.1');
  await new Promise((r) => receiver.once('listening', r));
  try {
    const { webhook } = await add(`http://localhost:${receiver.address().port}/hook`);
    const test = () => call('POST', `/api/webhooks/${webhook.id}/test`, u);
    const failed = await test();
    assert.equal(failed.webhook.deliveries[0].status, 'pending');
    assert.equal(failed.webhook.deliveries[0].response, 'HTTP 500');
    answer = 200;
    assert.equal((await test()).webhook.deliveries[0].status, 'delivered');

    const { headers, body } = received.at(-1);
    const [, time, signature] = headers['x-reconx-signature'].match(/^t=(\d+),v1=([0-9a-f]{64})$/);
    assert.equal(signature, createHmac('sha256', webhook.secret).update(`${time}.${body}`).digest('hex'));
    assert.ok(!JSON.stringify(await call('GET', '/api/webhooks', u)).includes(webhook.secret));

    received.length = 0;
    await call('POST', '/api/scans', { ...u, body: { target: 'localhost:4193', modules: ['headers'], authorized: true } });
    for (let i = 0; i < 100 && !received.length; i++) await tick();
    const event = JSON.parse(received[0].body);
    assert.equal(event.event, 'scan.complete');
    assert.equal(event.data.scan.host, 'localhost:4193');
  } finally {
    receiver.closeAllConnections();
    receiver.close();
  }
});

test('build pipelines: the script passes the fixed site and fails the insecure one', async () => {
  const u = await join('ci@example.com');
  setPlan(u.id, 'pro');
  const { key } = await call('POST', '/api/keys', { ...u, body: { name: 'CI', scope: 'scan' } });
  const run = (target) => new Promise((resolve) => {
    let out = '';
    const p = spawn(process.execPath, ['ci/reconx-scan.mjs', target, '--modules', 'headers'], { env: { ...process.env, RECONX_URL: base, RECONX_API_KEY: key } });
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => resolve({ code, out }));
  });
  const good = await run('localhost:4193');
  assert.equal(good.code, 0, good.out);
  const bad = await run('localhost:4192');
  assert.equal(bad.code, 1, bad.out);
  assert.match(bad.out, /HIGH/);

  const { scans } = await call('GET', '/api/scans', u);
  const csv = await (await call('GET', `/api/scans/${scans[0].id}/findings.csv`, { ...u, raw: true })).text();
  assert.match(csv, /^"Severity","Title"/);
  assert.equal((await call('GET', `/api/scans/${scans[0].id}/gate?fail_on=nonsense`, u)).status, 422);
});
