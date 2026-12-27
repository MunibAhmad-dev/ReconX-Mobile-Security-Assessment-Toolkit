import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.DATABASE_FILE = ':memory:';
process.env.LAB_PORTS = '4196,4197';
process.env.VULN_FEEDS = 'off';
const { createApp } = await import('../src/app.js');
const { sql } = await import('../src/db.js');
const { ScanHttp } = await import('../src/scanner/http.js');
const { parseScope, Scope } = await import('../src/scanner/scope.js');
const { mail } = await import('../src/services/mailer.js');
const { setPlan } = await import('../src/services/plans.js');
const { startLab } = await import('../lab/server.js');
mail.deliver = async () => {};

let server, base, lab;
async function call(method, path, { body, token } = {}) {
  const res = await fetch(base + path, {
    method, body: body && JSON.stringify(body),
    headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
  });
  const text = await res.text();
  return { status: res.status, ...(text ? JSON.parse(text) : {}) };
}
async function join(email, verified = true) {
  const r = await call('POST', '/api/auth/register', { body: { name: 'Test User', email, password: 'correct horse battery' } });
  if (verified) sql('UPDATE users SET email_verified_at = ? WHERE id = ?').run(new Date().toISOString(), r.user.id);
  return { token: r.accessToken, id: r.user.id };
}
const PROGRAM = {
  name: 'Practice program', platform: 'own', policyUrl: 'https://example.com/security', inScope: ['localhost:4196'], outOfScope: [],
  automation: true, maxRps: 10, confirmed: true,
};
const add = (u, changes = {}) => call('POST', '/api/programs', { ...u, body: { ...PROGRAM, ...changes } });
async function scan(u, body) {
  const started = await call('POST', '/api/scans', { ...u, body: { target: 'localhost:4196', modules: ['headers', 'content'], authorized: true, ...body } });
  if (started.status !== 202) return started;
  for (;;) {
    const { scan: s } = await call('GET', `/api/scans/${started.scan.id}`, u);
    if (s.status !== 'running') return s;
    await new Promise((r) => setTimeout(r, 40));
  }
}

before(async () => {
  lab = startLab([4196, 4197]);
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); lab.forEach((s) => s.close()); });

test('scope: wildcards, paths and exclusions', () => {
  const scope = new Scope({
    inScope: parseScope(['- *.example.com', 'https://shop.example.org/eu/*']), outOfScope: parseScope(['blog.example.com', 'app.example.com/Admin']),
  });
  const allows = (u) => scope.allows(new URL(u));
  for (const u of ['https://a.example.com/', 'https://a.b.example.com/x', 'https://shop.example.org/eu/1', 'https://app.example.com/administrator']) assert.ok(allows(u), u);
  for (const u of ['https://example.com/', 'https://evilexample.com/', 'https://a.example.com.evil.net/', 'https://blog.example.com/x', 'https://shop.example.org/us',
    'https://app.example.com/%61dmin/x', 'https://app.example.com//admin', 'https://app.example.com/x/../admin', 'https://a.example.com:8443/']) assert.ok(!allows(u), u);
  for (const bad of ['*.com', '*.co.uk', 'a.*.example.com', '10.0.0.1', 'not a host']) assert.throws(() => parseScope([bad]), undefined, bad);
});

test('the scanner itself refuses addresses outside the program and keeps its speed', async () => {
  const target = { host: 'localhost', port: 4197, lab: true, scope: new Scope({ inScope: ['localhost:4197'], outOfScope: ['localhost:4197/private'] }), maxRps: 10 };
  const http = new ScanHttp(target, { budget: 9 });
  await assert.rejects(http.get('http://localhost:4197/private/x'), /Outside the authorized scope/);
  await assert.rejects(http.get('http://localhost:4196/'), /Outside the authorized scope/);
  assert.equal(http.sent, 0);
  const started = performance.now();
  await Promise.all([1, 2, 3, 4].map(() => http.get('http://localhost:4197/')));
  assert.ok(performance.now() - started >= 290, 'four requests at 10 per second need at least 0.3 s');
});

test('a program needs a verified email, a real policy address and a confirmation', async () => {
  assert.equal((await add(await join('p-new@example.com', false))).error.code, 'email_unverified');
  const u = await join('p-rules@example.com');
  assert.equal((await add(u, { confirmed: false })).status, 422);
  assert.ok((await add(u, { platform: 'bugcrowd', policyUrl: 'https://example.com/bugcrowd.com' })).error.fields.policyUrl);
  assert.ok((await add(u, { platform: 'bugcrowd', policyUrl: 'https://bugcrowd.com/' })).error.fields.policyUrl);
  assert.ok((await add(u, { inScope: ['*.example.org'] })).error.fields.policyUrl, 'own rules must be on a domain in scope');
  assert.ok((await add(u, { headerName: 'Cookie', headerValue: 'x' })).error.fields.headerName);
  assert.equal((await add(u, { platform: 'bugcrowd', policyUrl: 'https://bugcrowd.com/engagements/demo' })).status, 201);
  assert.equal((await add(u)).error.code, 'plan_limit');
});

test('program scans stay in scope and respect a ban on automation', async () => {
  const u = await join('p-scan@example.com');
  const { program } = await add(u, { outOfScope: ['localhost:4196/.env'] });
  const outside = await scan(u, { target: 'localhost:4197', programId: program.id });
  assert.equal(outside.error.code, 'out_of_scope');

  const done = await scan(u, { modules: ['headers', 'exposure'], programId: program.id });
  assert.equal(done.status, 'complete');
  assert.equal(done.programId, program.id);
  assert.ok(!done.sections.exposure.paths.some((p) => p.path === '/.env'), 'the excluded file is never requested');
  assert.ok(done.sections.exposure.paths.some((p) => p.path === '/.git/HEAD'));

  await call('PUT', `/api/programs/${program.id}`, { ...u, body: { ...PROGRAM, automation: false } });
  assert.equal((await scan(u, { programId: program.id })).error.code, 'automation_forbidden');
  const check = await call('POST', `/api/programs/${program.id}/check`, { ...u, body: { address: 'http://localhost:4197/x' } });
  assert.equal(check.allowed, false);

  const other = await join('p-other@example.com');
  assert.equal((await call('GET', `/api/programs/${program.id}`, other)).status, 404);
  assert.equal((await scan(other, { programId: program.id })).status, 404);
});

test('an API key can scan for a program but cannot change its scope', async () => {
  const u = await join('p-key@example.com');
  setPlan(u.id, 'pro');
  const { program } = await add(u);
  const { key } = await call('POST', '/api/keys', { ...u, body: { name: 'CI', scope: 'scan' } });
  assert.equal((await call('PUT', `/api/programs/${program.id}`, { token: key, body: PROGRAM })).error.code, 'session_required');
  assert.equal((await scan({ token: key }, { programId: program.id })).status, 'complete');
});

test('decisions and notes carry over, and a fixed problem that returns is new again', async () => {
  const u = await join('p-triage@example.com');
  const first = await scan(u);
  const set = (s, id, body) => call('PATCH', `/api/scans/${s.id}/findings/${id}`, { ...u, body });
  assert.equal((await set(first, 'csp-missing', { status: 'false_positive', note: 'Set by the CDN.' })).status, 204);
  assert.equal((await set(first, 'cors-open', { status: 'confirmed' })).status, 204);
  assert.equal((await set(first, 'nosniff-missing', { status: 'fixed' })).status, 204);
  assert.equal((await set(first, 'csp-missing', { status: 'nonsense' })).status, 422);
  const second = await scan(u);
  const f = (id) => second.findings.find((x) => x.id === id);
  assert.deepEqual([f('csp-missing').status, f('csp-missing').note, f('csp-missing').reviewed], ['false_positive', 'Set by the CDN.', true]);
  assert.deepEqual([f('cors-open').status, f('cors-open').reviewed], ['confirmed', false]);
  assert.deepEqual([f('nosniff-missing').status, f('nosniff-missing').reviewed], ['new', false]);
});

test('report drafts: rating, checklist, status and rewards', async () => {
  const u = await join('p-report@example.com');
  const { program } = await add(u);
  const s = await scan(u, { programId: program.id });
  const draft = (findingId) => call('POST', '/api/submissions', { ...u, body: { scanId: s.id, findingId } });
  const { submission } = await draft('secret-exposed:aws');
  assert.equal(submission.priority, 1);
  assert.equal(submission.programId, program.id);
  assert.match(submission.body, /## How to confirm/);
  assert.ok(!submission.body.includes('AKIA'), 'the key itself is never written into a report');
  assert.equal((await draft('secret-exposed:aws')).submission.id, submission.id, 'one draft per finding');
  assert.equal((await draft('csp-missing')).submission.priority, 5);

  const patch = (body) => call('PATCH', `/api/submissions/${submission.id}`, { ...u, body });
  assert.equal((await patch({ status: 'submitted' })).error.code, 'not_ready');
  const ready = await patch({ body: 'Everything in my own words.', status: 'submitted', reference: 'ABC-1' });
  assert.equal(ready.submission.status, 'submitted');
  const after = await call('GET', `/api/scans/${s.id}`, u);
  assert.equal(after.scan.findings.find((x) => x.id === 'secret-exposed:aws').status, 'reported');
  await patch({ status: 'resolved', reward: 500 });
  const { stats } = await call('GET', '/api/submissions', u);
  assert.deepEqual(stats, { open: 1, accepted: 1, rewards: 500, acceptance: 100 });

  const other = await join('p-report2@example.com');
  assert.equal((await call('GET', `/api/submissions/${submission.id}`, other)).status, 404);
  // Reports survive when the scan or the program is deleted.
  await call('DELETE', `/api/scans/${s.id}`, u);
  await call('DELETE', `/api/programs/${program.id}`, u);
  const kept = (await call('GET', `/api/submissions/${submission.id}`, u)).submission;
  assert.deepEqual([kept.programId, kept.scanId, kept.reward], [null, null, 500]);
});

test('onboarding answers are saved once', async () => {
  const u = await join('p-start@example.com');
  const { user } = await call('PATCH', '/api/auth/me', { ...u, body: { purpose: 'hunter', rulesAccepted: true } });
  assert.deepEqual([user.purpose, user.rulesAccepted], ['hunter', true]);
  assert.equal((await call('PATCH', '/api/auth/me', { ...u, body: { rulesAccepted: false } })).status, 422);
});
