import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.DATABASE_FILE = ':memory:';
const { isPublicAddress, parseTarget } = await import('../src/scanner/target.js');
const { ScanHttp } = await import('../src/scanner/http.js');
const { findDangling, inspectHeaders } = await import('../src/scanner/modules.js');
const { inspectPageCode } = await import('../src/scanner/page-code.js');
const { readNvd, readOsv } = await import('../src/services/vulnerabilities.js');
const { compareVersions, detectTechnology, softwareFindings } = await import('../src/scanner/technology.js');
const { buildFinding, scoreFindings, RULES } = await import('../src/scanner/rules.js');

test('private and reserved addresses are refused', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1',
    '::1', '::', '::ffff:127.0.0.1', '::ffff:7f00:1', 'fe80::1', 'fc00::1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1', 'nonsense']) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  for (const ip of ['1.1.1.1', '93.184.216.34', '172.32.0.1', '2606:4700::1111']) assert.equal(isPublicAddress(ip), true, ip);
});

test('targets are cleaned, and unsafe ones are refused', () => {
  assert.equal(parseTarget(' https://WWW.Example.com/path?q=1 ').label, 'www.example.com');
  assert.equal(parseTarget('portal.uetpeshawar.edu.pk').domain, 'uetpeshawar.edu.pk');
  assert.equal(parseTarget('localhost:4100').lab, true);
  for (const bad of ['', 'not a domain', 'localhost', 'localhost:22', '127.0.0.1:4000', '10.0.0.1', '2130706433', '0x7f.1', '127.1', '[::1]',
    'example.com:8080', 'user:pass@example.com', 'ftp://example.com', 'intranet', 'printer.local', 'a..com', 'github.io']) {
    assert.throws(() => parseTarget(bad), { status: 422 }, bad);
  }
});

test('requests stay inside the authorized scope', async () => {
  const http = new ScanHttp(parseTarget('shop.example.com'), { budget: 1 });
  assert.equal(http.inScope(new URL('https://www.example.com/')), true);
  for (const url of ['https://example.org/', 'https://example.com.evil.net/', 'https://example.com:8443/', 'http://127.0.0.1/']) {
    assert.equal(http.inScope(new URL(url)), false, url);
    await assert.rejects(http.get(url), /scope/);
  }
  const alice = new ScanHttp(parseTarget('alice.github.io'), { budget: 1 });
  assert.equal(alice.inScope(new URL('https://bob.github.io/')), false);
});

const page = (headers, body = '') => inspectHeaders({ url: 'https://a.com/', headers, body });
const rules = (r) => r.findings.map((f) => f.rule);

test('good headers produce no findings', () => {
  const r = page({
    'strict-transport-security': 'max-age=31536000; includeSubDomains', 'content-security-policy': "default-src 'self'; base-uri 'self'; frame-ancestors 'none'",
    'cross-origin-opener-policy': 'same-origin', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'permissions-policy': 'camera=()',
    'set-cookie': ['id=secret; Secure; HttpOnly; SameSite=Lax'],
  });
  assert.deepEqual(r.findings, []);
  assert.ok(r.data.checks.every((c) => c.status === 'pass'));
});

test('weak policies, cookies and page content are detected', () => {
  const csp = (v) => rules(page({ 'content-security-policy': v })).includes('csp-weak');
  assert.equal(csp("script-src 'self' 'unsafe-inline'"), true);
  assert.equal(csp("script-src 'nonce-abc' 'unsafe-inline'"), false, 'a nonce makes browsers ignore unsafe-inline');
  assert.equal(csp("img-src 'self'"), true, 'scripts are not restricted');

  const r = page({ 'set-cookie': ['sid=TOPSECRET; Secure'], 'strict-transport-security': 'max-age=60' },
    '<script src="http://cdn.com/a.js"></script><script src="https://cdn.com/lib@1.2.3/x.js"></script><link rel="canonical" href="http://a.com">');
  for (const rule of ['hsts-short', 'cookie-flags', 'mixed-content', 'sri-missing', 'csp-missing']) assert.ok(rules(r).includes(rule), rule);
  assert.ok(!JSON.stringify(r).includes('TOPSECRET'), 'cookie values are never kept');
});

test('software versions are matched to known problems', async () => {
  assert.equal(compareVersions('3.10.0', '3.9.1'), 1);
  const detect = async (headers, body = '', lookup) => {
    const { data, findings } = detectTechnology({ headers, body });
    return { data, findings: [...findings, ...(await softwareFindings(data.technologies, 'a.com', lookup))] };
  };
  const old = await detect({ server: 'Apache/2.4.49 (Unix)', 'x-powered-by': 'PHP/7.4.3' }, '<script src="/js/jquery-1.12.4.min.js">');
  assert.deepEqual(old.findings.map((f) => f.key ?? f.rule).sort(), ['apache-http-server', 'jquery', 'php', 'version-leak']);
  const fixed = await detect({ server: 'Apache' }, '<script src="https://code.jquery.com/jquery-3.7.1.min.js">');
  assert.deepEqual(fixed.findings, []);
  assert.equal(fixed.data.technologies.find((t) => t.name === 'jQuery').version, '3.7.1');

  // Live data: a banner alone is never critical, a known attack is.
  const cve = (o) => ({ id: 'CVE-1', severity: 'critical', summary: 'S', fixed: null, exploited: false, epss: 0.5, ...o });
  const live = async (item) => (await detect({ server: 'nginx/1.18.0' }, '', async () => ({ source: 'NVD', total: 1, items: [item], endOfLife: null }))).findings.find((f) => f.rule === 'known-vuln');
  assert.equal((await live(cve())).severity, 'high');
  assert.equal((await live(cve({ exploited: true }))).severity, 'critical');
  assert.equal((await live(cve({ exploited: true, severity: 'high' }))).severity, 'high');
  assert.equal((await live(cve({ exploited: true, severity: 'medium' }))).severity, 'high');
});

test('scoring is explainable', () => {
  const f = (rule) => buildFinding({ rule, evidence: 'x' });
  assert.deepEqual(scoreFindings([], new Set(['tls'])), { score: 100, grade: 'A+', categories: [{ name: 'Encryption', score: 100 }] });
  assert.equal(scoreFindings([f('csp-missing')], new Set(['headers'])).score, 93);
  assert.ok(scoreFindings([f('exp-env')], new Set(['exposure'])).score <= 49, 'a critical finding always means grade F');
  for (const [id, r] of Object.entries(RULES)) assert.ok(r.title && r.detail && r.recommendation && r.verify.length && r.affected, id);
});

test('vulnerability feeds are read correctly', () => {
  const osv = readOsv({ vulns: [
    { id: 'GHSA-1', aliases: ['X-1', 'CVE-2020-1'], database_specific: { severity: 'MODERATE' }, summary: 'XSS', affected: [
      { package: { name: 'jquery', ecosystem: 'npm' }, ranges: [{ events: [{ introduced: '1.0' }, { fixed: '3.5.0' }] }] },
      { package: { name: 'drupal', ecosystem: 'Packagist' }, ranges: [{ events: [{ fixed: '9.0.0' }] }] }] },
    { id: 'GHSA-2', withdrawn: '2024-01-01', affected: [] },
  ] }, 'jquery', '1.12.4', compareVersions);
  assert.deepEqual(osv, [{ id: 'CVE-2020-1', severity: 'medium', score: null, summary: 'XSS', fixed: '3.5.0' }]);

  const cve = (id, extra) => ({ cve: { id, vulnStatus: 'Analyzed', descriptions: [{ lang: 'en', value: 'Bug' }], metrics: { cvssMetricV31: [{ type: 'Primary', cvssData: { baseScore: 9.8, baseSeverity: 'CRITICAL' } }] }, configurations: [{ nodes: [{ cpeMatch: [{ vulnerable: true, criteria: 'cpe:2.3:a:php:php:*:*:*:*:*:*:*:*', versionEndExcluding: '8.4.2' }] }] }], ...extra } });
  const nvd = readNvd({ vulnerabilities: [cve('CVE-1'), cve('CVE-2', { vulnStatus: 'Rejected' }), cve('CVE-3', { cveTags: [{ tags: ['disputed'] }] }),
    cve('CVE-4', { configurations: [{ nodes: [{ cpeMatch: [{ vulnerable: true, criteria: 'cpe:2.3:a:php:php:*:*:*:*:*:*:*:*' }] }] }] })] }, 'php:php', '8.4.1');
  assert.deepEqual(nvd.map((v) => [v.id, v.severity, v.score, v.fixed]), [['CVE-1', 'critical', 9.8, '8.4.2']]);
});

test('secrets in page code are reported without their value', () => {
  // Built from parts, so secret scanners do not mistake this file for a leak.
  const key = ['sk', 'live', 'a1B2c3D4e5F6g7H8i9J0'].join('_');
  const script = { url: 'https://a.com/app.js', path: '/app.js', body: `x="${key}";\n//# sourceMappingURL=app.js.map` };
  const r = inspectPageCode({ url: 'https://a.com/', body: '<form action="http://a.com/login">' }, [script]);
  assert.deepEqual(r.findings.map((f) => f.rule), ['secret-exposed', 'form-insecure']);
  assert.ok(!JSON.stringify(r).includes(key));
  assert.equal(r.maps[0].href, 'https://a.com/app.js.map');
  assert.deepEqual(inspectPageCode({ url: 'https://a.com/', body: 'const db = `postgres://${user}:${pass}@host`' }, []).findings, []);
});

test('only aliases to a missing outside service count as dangling', async () => {
  const names = { 'old.a.com': 'gone.herokuapp.com', 'live.a.com': 'ok.herokuapp.com', 'own.a.com': 'x.a.com' };
  const resolver = {
    resolveCname: async (h) => { if (!names[h]) throw new Error('none'); return [names[h]]; },
    resolve4: async (h) => { if (h === 'ok.herokuapp.com') return ['1.1.1.1']; throw Object.assign(new Error('x'), { code: h === 'gone.herokuapp.com' ? 'ENOTFOUND' : 'ESERVFAIL' }); },
  };
  assert.deepEqual(await findDangling([...Object.keys(names), 'plain.a.com'], 'a.com', resolver), [{ host: 'old.a.com', points: 'gone.herokuapp.com' }]);
});
