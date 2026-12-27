import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.DATABASE_FILE = ':memory:';
process.env.VULN_FEEDS = 'off'; // tests must not depend on other people's servers
process.env.LAB_PORTS = '4190,4191'; // separate from `npm run lab`, so both can run
const { createApp } = await import('../src/app.js');
const { sql } = await import('../src/db.js');
const { runDueChecks } = await import('../src/services/monitor.js');
const { verifyTarget } = await import('../src/services/targets.js');
const { mail } = await import('../src/services/mailer.js');
const { setPlan } = await import('../src/services/plans.js');
const { startLab } = await import('../lab/server.js');

let server, base, lab, ada, bob;
const ALL = ['recon', 'tls', 'headers', 'fingerprint', 'subdomains', 'content', 'exposure', 'rate'];
const PASSWORD = 'correct horse battery';

async function call(method, path, { body, token, raw } = {}) {
  const res = await fetch(base + path, {
    method, body: body && JSON.stringify(body),
    headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
  });
  if (raw) return res;
  const text = await res.text();
  return { status: res.status, ...(text ? JSON.parse(text) : {}) };
}
const register = (name, email) => call('POST', '/api/auth/register', { body: { name, email, password: PASSWORD } });

async function waitFor(id, token) {
  for (let i = 0; i < 200; i++) {
    const { scan } = await call('GET', `/api/scans/${id}`, { token });
    if (scan.status !== 'running') return scan;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('Scan did not finish');
}
async function scan(target, modules, token) {
  const started = await call('POST', '/api/scans', { token, body: { target, modules, authorized: true } });
  assert.equal(started.status, 202, JSON.stringify(started));
  return waitFor(started.scan.id, token);
}

mail.deliver = async () => {};

before(async () => {
  lab = startLab([4190, 4191]);
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  ada = await register('Ada Lovelace', 'Ada@Example.com');
  bob = await register('Bob Stone', 'bob@example.com');
});
after(() => { server.closeAllConnections(); server.close(); lab.forEach((s) => s.close()); });

test('sign-up, login and clear errors', async () => {
  assert.equal(ada.status, 201);
  assert.equal(ada.user.email, 'ada@example.com');
  assert.ok(!JSON.stringify(ada).includes('password'));
  assert.equal((await register('Again', 'ADA@example.com')).error.code, 'email_taken');
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'ada@example.com', password: PASSWORD } })).status, 200);

  const wrong = await call('POST', '/api/auth/login', { body: { email: 'ada@example.com', password: 'wrong' } });
  const unknown = await call('POST', '/api/auth/login', { body: { email: 'nobody@example.com', password: 'wrong' } });
  assert.equal(wrong.status, 401);
  assert.deepEqual(wrong.error, unknown.error, 'must not reveal which emails exist');

  const invalid = await call('POST', '/api/auth/register', { body: { name: 'A', email: 'nope', password: '123' } });
  assert.deepEqual(Object.keys(invalid.error.fields).sort(), ['email', 'name', 'password']);
});

test('refresh tokens work once, and reuse ends the session', async () => {
  const { refreshToken } = await register('Token Test', 'token@example.com');
  const refresh = (t) => call('POST', '/api/auth/refresh', { body: { refreshToken: t } });
  const next = await refresh(refreshToken);
  assert.equal(next.status, 200);
  assert.equal((await refresh(refreshToken)).status, 401);
  assert.equal((await refresh(next.refreshToken)).status, 401);
});

test('private routes need a valid token', async () => {
  for (const path of ['/api/scans', '/api/dashboard', '/api/targets', '/api/activity', '/api/auth/me']) {
    assert.equal((await call('GET', path)).status, 401, path);
    assert.equal((await call('GET', path, { token: 'fake.token.here' })).status, 401, path);
  }
});

test('a scan needs consent, a valid target, and ownership for active checks', async () => {
  const start = (b) => call('POST', '/api/scans', { token: ada.accessToken, body: b });
  assert.match((await start({ target: 'example.com', modules: ['headers'] })).error.message, /authorized/);
  assert.equal((await start({ target: '192.168.0.1', modules: ['headers'], authorized: true })).error.code, 'invalid_target');
  assert.equal((await start({ target: 'example.com', modules: ['exposure'], authorized: true })).error.code, 'not_verified');
  assert.equal((await start({ target: 'example.com', modules: ['nmap'], authorized: true })).status, 422);
});

test('full flow: insecure site, fixed site, comparison, review, report and share', async () => {
  const token = ada.accessToken;
  const bad = await scan('localhost:4190', ALL, token);
  assert.equal(bad.status, 'complete', bad.error);
  assert.equal(bad.grade, 'F');
  const ids = bad.findings.map((f) => f.id);
  for (const id of ['exp-env', 'exp-git', 'cors-open', 'cookie-flags', 'csp-missing', 'known-vuln:apache-http-server', 'known-vuln:jquery', 'secret-exposed:aws', 'sourcemap-public']) assert.ok(ids.includes(id), id);
  assert.equal(bad.findings[0].severity, 'critical', 'worst first');
  assert.ok(!JSON.stringify(bad).includes('not-a-real-password'), 'file contents are never stored');
  assert.ok(!JSON.stringify(bad).includes('AKIAIOSFODNN7EXAMPLE'), 'found keys are never stored');
  assert.equal(bad.owasp.find((o) => o.id === 'A03').status, 'issues');
  assert.equal(bad.owasp.find((o) => o.id === 'A04').status, 'manual', 'TLS is not tested on localhost');
  assert.equal(bad.owasp.find((o) => o.id === 'A06').status, 'manual', 'never claims to have tested design');
  assert.ok(bad.requests <= 45 + 100 + 60, `${bad.requests} requests`);

  const good = await scan('localhost:4191', ALL, token);
  assert.equal(good.score, 100, JSON.stringify(good.findings));
  assert.equal(good.sections.rate.limited, true);

  const diff = await call('GET', `/api/scans/compare?base=${bad.id}&latest=${good.id}`, { token });
  assert.equal(diff.introduced.length, 0);
  assert.equal(diff.resolved.length, bad.findings.length);
  assert.equal(diff.scoreChange, 100 - bad.score);

  // A smaller scan must not claim that the unchecked problems were fixed.
  const small = await scan('localhost:4191', ['headers'], token);
  const partial = await call('GET', `/api/scans/compare?base=${bad.id}&latest=${small.id}`, { token });
  assert.ok(partial.notChecked.some((f) => f.id === 'exp-env'));
  assert.ok(!partial.resolved.some((f) => f.id === 'exp-env'));
  await call('DELETE', `/api/scans/${small.id}`, { token });

  const finding = `/api/scans/${bad.id}/findings/${encodeURIComponent('known-vuln:jquery')}`;
  assert.equal((await call('PATCH', finding, { token, body: { reviewed: true } })).status, 204);
  assert.equal((await call('GET', `/api/scans/${bad.id}`, { token })).scan.findings.find((f) => f.id === 'known-vuln:jquery').reviewed, true);

  const pdf = await call('GET', `/api/scans/${bad.id}/report.pdf`, { token, raw: true });
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');

  const share = await call('POST', `/api/scans/${bad.id}/share`, { token });
  const html = await call('GET', new URL(share.url).pathname, { raw: true });
  assert.equal(html.status, 200);
  assert.match(await html.text(), /Environment file is public/);
  assert.equal((await call('GET', '/r/wrong-token', { raw: true })).status, 404);

  const board = await call('GET', '/api/dashboard', { token });
  assert.equal(board.scans, 2);
  assert.equal(board.averageScore, Math.round((100 + bad.score) / 2));

  // Another user can neither see nor change any of it.
  const other = bob.accessToken;
  for (const [method, path, body] of [['GET', ''], ['DELETE', ''], ['GET', '/report.pdf'], ['GET', '/events'], ['POST', '/share'], ['POST', '/stop'], ['PATCH', '/findings/exp-env', { reviewed: true }]]) {
    assert.equal((await call(method, `/api/scans/${bad.id}${path}`, { token: other, body })).status, 404, method + path);
  }
  assert.equal((await call('GET', `/api/scans/compare?base=${bad.id}&latest=${good.id}`, { token: other })).status, 404);
});

test('progress is streamed live and a scan can be stopped', async () => {
  const token = bob.accessToken;
  const body = { target: 'localhost:4190', modules: ['headers', 'rate'], authorized: true };
  const { scan: started } = await call('POST', '/api/scans', { token, body });
  assert.equal((await call('POST', '/api/scans', { token, body })).error.code, 'scan_running');

  const events = await call('GET', `/api/scans/${started.id}/events`, { token, raw: true });
  const reading = events.text();
  await new Promise((r) => setTimeout(r, 700));
  assert.equal((await call('POST', `/api/scans/${started.id}/stop`, { token })).scan.status, 'stopped');
  const stream = await reading;
  assert.match(stream, /event: progress/);
  assert.match(stream, /event: end/);
});

test('ownership: a redirect or a wrong code is refused, the right one is accepted', async () => {
  const { target } = await call('POST', '/api/targets', { token: ada.accessToken, body: { host: 'example.com' } });
  assert.equal(target.verified, false);
  assert.equal((await call('PATCH', `/api/targets/${target.id}`, { token: ada.accessToken, body: { monitor: 'daily' } })).error.code, 'not_verified');
  const noDns = { resolveTxt: async () => { throw new Error('none'); } };
  const http = (r) => ({ get: async () => r });
  const verify = (o) => verifyTarget(ada.user.id, target.id, o);
  await assert.rejects(verify({ resolver: noDns, http: http({ status: 200, body: 'reconx-verify=wrong' }) }), { code: 'proof_not_found' });
  await assert.rejects(verify({ resolver: noDns, http: http({ status: 302, body: target.proof.value }) }), { code: 'proof_not_found' });
  assert.equal((await verify({ resolver: noDns, http: http({ status: 200, body: `${target.proof.value}\n` }) })).verifiedBy, 'file');
  assert.equal((await verify({ resolver: { resolveTxt: async () => [[target.proof.value]] } })).verifiedBy, 'dns');
});

test('monitoring runs due checks and reports what changed', async () => {
  const token = ada.accessToken;
  setPlan(ada.user.id, 'pro');
  const { target } = await call('POST', '/api/targets', { token, body: { host: 'localhost:4190' } });
  assert.equal(target.verified, true);
  await call('PATCH', `/api/targets/${target.id}`, { token, body: { monitor: 'daily' } });
  // Pretend the previous scan had been clean, then make the check due.
  sql("DELETE FROM findings WHERE id = 'exp-env' AND scan_id IN (SELECT id FROM scans WHERE user_id = ?)").run(ada.user.id);
  sql("UPDATE targets SET next_run_at = '2000-01-01' WHERE id = ?").run(target.id);
  runDueChecks();
  const { scans } = await call('GET', '/api/scans', { token });
  assert.equal(scans[0].source, 'monitor');
  await waitFor(scans[0].id, token);
  const { notifications } = await call('GET', '/api/notifications', { token });
  assert.match(notifications[0].body, /New: .*Environment file is public/);
  await call('POST', '/api/notifications/read', { token });
  assert.equal((await call('GET', '/api/dashboard', { token })).unread, 0);
});

test('deleting an account needs the password and removes everything', async () => {
  const u = await register('Temp User', 'temp@example.com');
  await scan('localhost:4191', ['headers'], u.accessToken);
  assert.equal((await call('DELETE', '/api/auth/me', { token: u.accessToken, body: { password: 'nope' } })).status, 403);
  assert.equal((await call('DELETE', '/api/auth/me', { token: u.accessToken, body: { password: PASSWORD } })).status, 204);
  assert.equal((await call('GET', '/api/auth/me', { token: u.accessToken })).status, 401);
  assert.equal(sql('SELECT COUNT(*) AS n FROM scans WHERE user_id = ?').get(u.user.id).n, 0);
});

test('bad JSON gets a clean error and repeated wrong passwords are slowed down', async () => {
  const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
  assert.equal(res.status, 400);
  let last;
  for (let i = 0; i < 11; i++) last = await call('POST', '/api/auth/login', { body: { email: 'bob@example.com', password: 'wrong' } });
  assert.equal(last.status, 429);
});
