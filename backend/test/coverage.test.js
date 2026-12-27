import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import { after, before, test } from 'node:test';

process.env.DATABASE_FILE = ':memory:';
process.env.LAB_PORTS = '4198,4199,4200';
process.env.VULN_FEEDS = 'off';
const { runScan, selectModules } = await import('../src/scanner/engine.js');
const { findErrorText, parseRobots } = await import('../src/scanner/pages.js');
const { readOperations } = await import('../src/scanner/apis.js');
const { parseTarget } = await import('../src/scanner/target.js');
const { Scope } = await import('../src/scanner/scope.js');
const { startLab } = await import('../lab/server.js');

let lab;
let small;
let asked = [];
let answer; // set by each test
before(async () => {
  lab = startLab([4198, 4199]);
  small = http.createServer((req, res) => { asked.push(`${req.method} ${req.url}`); answer(req, res); }).listen(4200, '127.0.0.1');
  await Promise.all([...lab, small].map((s) => s.listening || once(s, 'listening')));
});
after(() => { for (const s of [...lab, small]) { s.closeAllConnections(); s.close(); } });

const run = (host, ids, options = {}, extra = {}) => runScan({
  target: { ...parseTarget(host), ...extra }, modules: selectModules(ids, true), signal: new AbortController().signal, ...options,
});
const html = (res, body, status = 200) => res.writeHead(status, { 'content-type': 'text/html' }).end(body);

test('reads more than 100 pages, finds problems on inner pages only once, and respects robots.txt', async () => {
  const r = await run('localhost:4198', ['headers', 'content', 'pages'], { pageLimit: 300 });
  const s = r.sections.pages;
  assert.ok(s.checked >= 125, `${s.checked} pages`);
  assert.equal(s.notChecked, 0);
  assert.equal(s.skippedByRobots, 1);
  assert.ok(!s.pages.some((p) => p.path.startsWith('/private')));
  const ids = r.findings.map((f) => f.id);
  for (const id of ['page-errors', 'page-listing', 'secret-exposed:database-pages']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('csp-missing:pages'), 'the start page already reported this');
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!JSON.stringify(r).includes('not-a-real-password'));
});

test('stops at the page limit of the plan and says so', async () => {
  const r = await run('localhost:4199', ['pages'], { pageLimit: 20 });
  assert.equal(r.sections.pages.checked, 20);
  assert.ok(r.sections.pages.notChecked >= 100);
  assert.match(r.sections.pages.note, /limit of 20/);
  assert.ok(r.requests <= 24, `${r.requests} requests`);
});

test('waits when the server asks for a break, and gives up after several times', async () => {
  let refuse = 1;
  answer = (req, res) => {
    if (req.url === '/robots.txt' || req.url === '/sitemap.xml') return html(res, '', 404);
    if (req.url === '/') return html(res, '<a href="/a">a</a> <a href="/logout">out</a> <a href="/file.pdf">pdf</a> <a href="https://example.com/x">x</a>');
    if (refuse-- > 0) return res.writeHead(429, { 'retry-after': '1' }).end();
    html(res, '<p>ok</p>');
  };
  asked = [];
  const good = await run('localhost:4200', ['pages']);
  assert.deepEqual(good.sections.pages.pages.map((p) => p.path).sort(), ['/', '/a']);
  assert.deepEqual([...new Set(asked)].sort(), ['GET /', 'GET /a', 'GET /robots.txt', 'GET /sitemap.xml']);

  refuse = Infinity;
  const busy = await run('localhost:4200', ['pages']);
  assert.match(busy.sections.pages.note, /slow down/);
  assert.equal(busy.steps[0].partial, true);
});

test('never leaves the scope of a bug bounty program', async () => {
  answer = (req, res) => html(res, '<a href="/shop/a">a</a><a href="/shop/admin/x">x</a><a href="/other">o</a>');
  asked = [];
  const scope = new Scope({ inScope: ['localhost:4200/shop'], outOfScope: ['localhost:4200/shop/admin'] });
  const r = await run('localhost:4200', ['pages'], {}, { scope, startPath: '/shop' });
  assert.deepEqual([...new Set(asked)].sort(), ['GET /shop', 'GET /shop/a']);
  assert.equal(r.sections.pages.outOfScope, 2);
});

test('calls every documented GET endpoint and no other method', async () => {
  const bad = (await run('localhost:4198', ['apis']));
  const { endpoints, total, called } = bad.sections.apis;
  assert.deepEqual([total, called], [9, 5]);
  assert.deepEqual(bad.findings.map((f) => f.id).sort(), ['api-errors', 'api-no-auth', 'cors-open:api']);
  assert.match(bad.findings.find((f) => f.id === 'api-no-auth').evidence, /GET \/orders\nGET \/customers/);
  assert.ok(endpoints.filter((e) => e.method !== 'GET').every((e) => e.result === 'not-called'));
  assert.match(endpoints.find((e) => e.path === '/customers/{id}').note, /example/);
  assert.ok(!JSON.stringify(bad).includes('Example"'), 'answers are not saved');

  const good = await run('localhost:4199', ['apis']);
  assert.equal(good.findings.length, 0);
  assert.equal(good.sections.apis.endpoints.filter((e) => e.result === 'protected').length, 3);
});

test('API check: only GET reaches the server, other hosts are left alone, missing description is explained', async () => {
  answer = (req, res) => {
    if (req.url !== '/my/api.json') return html(res, '<p>home</p>', req.url === '/' ? 200 : 404);
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
      swagger: '2.0', host: 'example.com', basePath: '/v1', paths: { '/a': { get: {}, delete: {} } },
    }));
  };
  asked = [];
  const other = await run('localhost:4200', ['pages', 'apis'], {}, { apiSpec: '/my/api.json' });
  assert.equal(other.sections.apis.endpoints[0].note, 'On another host');
  assert.ok(asked.every((a) => a.startsWith('GET ')));

  const none = await run('localhost:4200', ['pages', 'apis']);
  assert.equal(none.sections.apis.spec, null);
  assert.match(none.sections.apis.note, /No API description/);
  assert.equal(none.steps[1].partial, true);
});

test('reads OpenAPI details: references, optional sign-in, required values', () => {
  const ops = readOperations({
    openapi: '3.0.0', security: [{ key: [] }], servers: [{ url: 'https://api.example.com/v2/' }],
    components: { parameters: { Id: { name: 'id', in: 'path', required: true, schema: { type: 'string', example: 'a/b' } } } },
    paths: {
      '/x/{id}': { parameters: [{ $ref: '#/components/parameters/Id' }], get: {} },
      '/open': { get: { security: [] } }, '/maybe': { get: { security: [{}, { key: [] }] } },
      '/need': { get: { parameters: [{ name: 'q', in: 'query', required: true }] } },
    },
  }, 'https://example.com/openapi.json');
  assert.equal(ops[0].url.href, 'https://api.example.com/v2/x/a%2Fb');
  assert.deepEqual(ops.map((o) => o.signIn), [true, false, false, true]);
  assert.equal(ops[3].url, null);
});

test('robots.txt rules and error text', () => {
  const r = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: ReconX\nUser-agent: other\nCrawl-delay: 2\nDisallow: /a\nAllow: /a/b\nDisallow: /*.php$ # old\nSitemap: https://example.com/s.xml');
  assert.deepEqual(['/', '/a', '/a/b/c', '/x/y.php', '/x/y.phpx'].map(r.allows), [true, false, true, false, true]);
  assert.deepEqual([r.delay, r.sitemaps], [2, ['https://example.com/s.xml']]);
  assert.equal(findErrorText('<pre><b>Warning</b>: x in y on line <b>3</b></pre>', 200), null, 'an article about errors');
  assert.equal(findErrorText('Traceback (most recent call last)', 200), null);
  assert.match(findErrorText('Error: x\n    at run (/srv/app.js:10:5)', 500), /Node/);
});

test('the list of checks is complete and has more than 100 entries', async () => {
  const { catalogue, COVERED_BY_DETAILS, LISTED } = await import('../src/scanner/catalogue.js');
  const { RULES } = await import('../src/scanner/rules.js');
  assert.deepEqual([...LISTED, ...COVERED_BY_DETAILS].sort(), Object.keys(RULES).sort());
  const all = catalogue();
  const titles = all.modules.flatMap((m) => m.checks.map((c) => c.title));
  assert.equal(new Set(titles).size, titles.length, 'no check is counted twice');
  assert.ok(all.total >= 100, `${all.total} checks`);
  assert.deepEqual(all.modules.map((m) => m.ownerOnly), [false, false, false, false, false, false, true, true, true, true]);
});

test('owner-only modules stay locked; a program unlocks only reading pages', () => {
  const ids = ['headers', 'pages', 'exposure', 'apis', 'rate'];
  const chosen = (...a) => selectModules(ids, ...a).map((m) => m.id);
  assert.deepEqual(chosen(false), ['headers']);
  assert.deepEqual(chosen(false, true), ['headers', 'pages']);
  assert.deepEqual(chosen(true), ids);
});

test('new page and header checks', async () => {
  const { inspectHeaders } = await import('../src/scanner/modules.js');
  const { inspectPageCode } = await import('../src/scanner/page-code.js');
  const { findDebugPage } = await import('../src/scanner/pages.js');
  const rules = (headers, body = '') => inspectHeaders({ url: 'https://example.com/', headers, body }).findings.map((f) => f.rule);
  const bad = rules({ 'x-xss-protection': '1; mode=block', 'referrer-policy': 'unsafe-url', 'x-debug-token': 'x', 'set-cookie': ['a=b'], 'cache-control': 'public, max-age=60', 'strict-transport-security': 'max-age=31536000', 'content-security-policy': "default-src 'self'" });
  for (const id of ['xss-filter-old', 'referrer-unsafe', 'debug-header', 'cookie-cached', 'hsts-subdomains', 'csp-base', 'coop-missing']) assert.ok(bad.includes(id), id);
  assert.ok(!rules({ 'set-cookie': ['a=b'], 'cache-control': 'private, max-age=60' }).includes('cookie-cached'));

  const code = (body) => inspectPageCode({ url: 'https://example.com/login', body }, []).findings.map((f) => f.key ?? f.rule);
  assert.deepEqual(code('<form method="get"><input type="password"></form>'), ['password-in-url']);
  assert.deepEqual(code('<form method="post"><input type="password"></form><form method="get"><input name="q"></form>'), []);
  assert.deepEqual(code("fetch('http://192.168.1.20/api')"), ['internal-address']);
  assert.deepEqual(code(`token = 'glpat-${'a'.repeat(20)}'`), ['gitlab']);
  assert.equal(findDebugPage("You're seeing this error because you have <code>DEBUG = True</code>"), 'Django');
  assert.equal(findDebugPage('<title>Shop</title>'), null);
});
