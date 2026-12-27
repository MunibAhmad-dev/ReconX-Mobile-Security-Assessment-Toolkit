import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

process.env.DATABASE_FILE = ':memory:';
const { patientDns } = await import('../src/scanner/dns.js');
const { ScanHttp } = await import('../src/scanner/http.js');
const { exposure } = await import('../src/scanner/modules.js');

let port;
let behave; // decides what the server does with each request
const seen = [];
const server = createServer((req, res) => { seen.push(req.url); behave(req, res); });
before(() => new Promise((r) => server.listen(0, '127.0.0.1', () => { port = server.address().port; r(); })));
after(() => { server.closeAllConnections(); server.close(); });
const client = (o) => { seen.length = 0; return new ScanHttp({ lab: true, host: 'localhost', port, headers: {} }, { budget: 5, waits: [5, 5], timeout: 150, ...o }); };
const page = (path) => `http://localhost:${port}${path}`;
const ok = (_req, res) => res.end('fine');

test('a dropped connection is tried again and does not use up the allowance', async () => {
  let n = 0;
  behave = (req, res) => (++n <= 2 ? req.socket.destroy() : ok(req, res));
  const http = client({ budget: 1 });
  assert.equal((await http.get(page('/a'))).body, 'fine');
  assert.equal(seen.length, 3);
  await assert.rejects(http.get(page('/b')), /Request limit reached/);
});

test('it gives up after three attempts, and after two for a server that never answers', async () => {
  behave = (req) => req.socket.destroy();
  await assert.rejects(client().get(page('/')), { code: 'ECONNRESET' });
  assert.equal(seen.length, 3);
  behave = () => {};
  await assert.rejects(client().get(page('/')), { code: 'SLOW' });
  assert.equal(seen.length, 2);
  await assert.rejects(client().get(page('/'), { retry: false }), { code: 'SLOW' });
  assert.equal(seen.length, 1);
});

test('one scan repeats at most 15 requests', async () => {
  behave = (req) => req.socket.destroy();
  const http = client({ budget: 100 });
  for (let i = 0; i < 20; i++) await http.get(page('/')).catch(() => {});
  assert.equal(seen.length, 20 + 15);
});

test('an error page is an answer and is not requested again', async () => {
  behave = (_req, res) => { res.statusCode = 503; res.end(); };
  assert.equal((await client().get(page('/'))).status, 503);
  assert.equal(seen.length, 1);
});

test('stopping a scan ends the wait at once', async () => {
  behave = (req) => req.socket.destroy();
  const stop = new AbortController();
  const started = Date.now();
  setTimeout(() => stop.abort(), 50);
  await assert.rejects(client({ waits: [60_000], signal: stop.signal }).get(page('/')));
  assert.ok(Date.now() - started < 2000);
});

test('exposed files: one unreachable file does not end the check, and findings are kept', async () => {
  behave = (req, res) => {
    if (req.url === '/actuator/env') return req.socket.destroy();
    if (req.url === '/.git/HEAD') return res.end('ref: refs/heads/main\n');
    res.statusCode = req.url === '/' ? 200 : 404;
    res.end('x');
  };
  const { data, findings, problem } = await exposure({ http: client(), log() {} });
  assert.equal(problem, `${data.paths.length} of ${data.paths.length + 1} files checked`);
  assert.ok(data.paths.length > 20);
  assert.deepEqual(findings.map((f) => f.rule), ['exp-git']);
});

test('exposed files: stops when the server stops answering', async () => {
  let n = 0;
  behave = (req, res) => (++n > 4 ? req.socket.destroy() : ((res.statusCode = 404), res.end()));
  const { problem } = await exposure({ http: client(), log() {} });
  assert.match(problem, /^3 of \d+ files checked: the server stopped answering$/);
});

test('DNS: no record and no answer are different things', async () => {
  const fail = (code) => async () => { throw Object.assign(new Error(), { code }); };
  const asked = [];
  const json = (body) => async (url) => { asked.push(url); return { json: async () => body }; };
  const silent = { resolveTxt: fail('ETIMEOUT'), resolveMx: fail('ETIMEOUT'), resolveCaa: fail('ETIMEOUT'), resolveNs: fail('ETIMEOUT') };

  assert.deepEqual(await patientDns({ resolver: { resolveTxt: fail('ENODATA') }, fetcher: json({}) }).resolveTxt('a.com'), []);
  assert.equal(asked.length, 0);

  const via = (Answer, Status = 0) => patientDns({ resolver: silent, fetcher: json({ Status, Answer }) });
  assert.deepEqual(await via([{ type: 16, data: 'v=spf1 -all' }, { type: 5, data: 'other.' }]).resolveTxt('a.com'), [['v=spf1 -all']]);
  assert.deepEqual(await via([{ type: 16, data: '"v=DKIM1; " "p=abc"' }]).resolveTxt('a.com'), [['v=DKIM1; ', 'p=abc']]);
  assert.deepEqual(await via([{ type: 15, data: '10 mx.a.com.' }]).resolveMx('a.com'), [{ priority: 10, exchange: 'mx.a.com' }]);
  assert.deepEqual(await via([{ type: 257, data: '0 issue "letsencrypt.org"' }]).resolveCaa('a.com'), [{ critical: 0, issue: 'letsencrypt.org' }]);
  assert.deepEqual(await via(undefined, 3).resolveNs('a.com'), []);
  await assert.rejects(via(undefined, 2).resolveTxt('a.com'), /could not be read/); // never reported as "missing"
});
