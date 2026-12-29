/**
 * Node.js / Express specific security checks.
 * 14 targeted tests that exploit patterns unique to the Node.js ecosystem.
 */

const TIMEOUT = 10_000;
const UA = 'ReconX-NodeJS-Scanner/1.0 (authorized testing)';

async function probe(url, options = {}) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), options.timeout ?? TIMEOUT);
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.any([ctrl.signal, options.signal].filter(Boolean)),
      headers: { 'User-Agent': UA, ...options.headers },
      method: options.method ?? 'GET',
      body: options.body ?? undefined,
    });
    clearTimeout(timer);
    const body = await res.text().catch(() => '');
    return { status: res.status, headers: Object.fromEntries(res.headers), body, url: res.url ?? url };
  } catch {
    return null;
  }
}

// ── 1. X-Powered-By / Server header fingerprinting ───────────
export async function testExpressFingerprint(baseUrl, signal) {
  const findings = [];
  const r = await probe(baseUrl, { signal });
  if (!r) return { findings, tested: [baseUrl] };

  const xpb = r.headers['x-powered-by'] ?? '';
  const server = r.headers['server'] ?? '';

  if (/express/i.test(xpb)) {
    findings.push({
      rule: 'nodejs-xpoweredby',
      evidence: `X-Powered-By: ${xpb}\nThis confirms Express.js is in use and may reveal the version. Remove with: app.disable('x-powered-by') or use Helmet.`,
    });
  }
  if (/node\.js|express/i.test(server)) {
    findings.push({
      rule: 'nodejs-server-header',
      evidence: `Server: ${server}\nExposes the runtime. Remove or replace with a generic value.`,
    });
  }
  return { findings, tested: [baseUrl] };
}

// ── 2. Missing Helmet.js detection ───────────────────────────
const HELMET_HEADERS = [
  'x-content-type-options', 'x-frame-options', 'x-xss-protection',
  'strict-transport-security', 'x-download-options', 'x-permitted-cross-domain-policies',
];

export async function testHelmetMissing(baseUrl, signal) {
  const findings = [];
  const r = await probe(baseUrl, { signal });
  if (!r) return { findings, tested: [baseUrl] };

  const missing = HELMET_HEADERS.filter((h) => !r.headers[h]);
  if (missing.length >= 4) {
    findings.push({
      rule: 'nodejs-no-helmet',
      evidence: `${missing.length} Helmet.js headers are absent: ${missing.join(', ')}.\nThis Express app likely does not use Helmet. Add: const helmet = require('helmet'); app.use(helmet());`,
    });
  }
  return { findings, tested: [baseUrl] };
}

// ── 3. EJS / Pug template injection ───────────────────────────
const TEMPLATE_PROBES = [
  { payload: encodeURIComponent('<%= 7*7 %>'), expect: '49', engine: 'EJS' },
  { payload: encodeURIComponent('#{7*7}'),     expect: '49', engine: 'Pug' },
  { payload: encodeURIComponent('${7*7}'),     expect: '49', engine: 'Nunjucks' },
];

export async function testNodeTemplateInjection(baseUrl, signal) {
  const findings = [];
  const tested = [];

  for (const { payload, expect, engine } of TEMPLATE_PROBES) {
    for (const param of ['name', 'title', 'message', 'q', 'template', 'view']) {
      const url = `${baseUrl}?${param}=${payload}`;
      const r = await probe(url, { signal });
      if (!r) continue;
      tested.push(url);
      if (r.body.includes(expect)) {
        findings.push({
          rule: 'nodejs-template-injection',
          evidence: `Query param "${param}" evaluated a ${engine} expression: ${decodeURIComponent(payload)} → ${expect}.\nThis allows remote code execution on the server.`,
        });
        return { findings, tested };
      }
    }
  }
  return { findings, tested };
}

// ── 4. Prototype pollution via querystring ───────────────────
// Express parses ?__proto__[x]=1 as req.query.__proto__.x = 1 — qs library
export async function testQsPrototypePollution(baseUrl, signal) {
  const findings = [];
  const tested = [];
  const urls = [
    `${baseUrl}?__proto__[admin]=true`,
    `${baseUrl}?constructor[prototype][admin]=true`,
    `${baseUrl}?__proto__.admin=true`,
  ];
  for (const url of urls) {
    const r = await probe(url, { signal });
    if (!r) continue;
    tested.push(url);
    if (r.status === 200 && /"admin"\s*:\s*true/i.test(r.body)) {
      findings.push({
        rule: 'nodejs-qs-pollution',
        evidence: `GET ${url.slice(baseUrl.length)} returned admin:true in the response — qs prototype pollution is reflected.\nAn attacker can pollute Object.prototype via querystring.`,
      });
      return { findings, tested };
    }
  }
  return { findings, tested };
}

// ── 5. Path normalisation bypass ─────────────────────────────
export async function testPathNormalisationBypass(baseUrl, signal) {
  const findings = [];
  const tested = [];
  const origin = new URL(baseUrl).origin;

  const probes = [
    // Double slashes
    '/api//admin', '/api//users',
    // Uppercase bypass
    '/API/admin', '/Api/Users',
    // Dot-segment trick
    '/api/./admin', '/api/users/./admin',
    // Null-byte (Node.js < 18)
    '/api/users%00admin',
    // URL-encoded slash
    '/api%2Fadmin', '/api%2Fusers',
  ];

  for (const path of probes) {
    const url = origin + path;
    const r = await probe(url, { signal });
    if (!r) continue;
    tested.push(url);
    // 200 on a normalised path that should be 404 or 401
    if (r.status === 200 && /application\/json/i.test(r.headers['content-type'] ?? '')) {
      findings.push({
        rule: 'nodejs-path-bypass',
        evidence: `${path} returned 200 JSON — path normalisation or case-insensitive routing may be bypassing access controls.\nURL: ${url}`,
      });
    }
  }
  return { findings, tested };
}

// ── 6. Node.js process / heap debug endpoints ─────────────────
const DEBUG_PATHS = [
  '/metrics', '/actuator', '/actuator/health', '/actuator/env', '/actuator/metrics',
  '/__health', '/health', '/healthz', '/readyz', '/livez',
  '/debug', '/debug/vars', '/debug/pprof', '/__debug',
  '/heap', '/heapdump', '/__dump',
  '/cluster', '/workers', '/pm2',
  '/v8-stats', '/node-stats',
  '/_nodeinfo', '/nodeinfo',
];

export async function testNodeDebugEndpoints(baseUrl, signal) {
  const findings = [];
  const tested = [];
  const origin = new URL(baseUrl).origin;

  for (const path of DEBUG_PATHS) {
    const url = origin + path;
    const r = await probe(url, { signal });
    if (!r) continue;
    tested.push(url);
    if (r.status !== 200) continue;

    if (/process\.version|node.*version|heap_used|rss|external/i.test(r.body)) {
      findings.push({
        rule: 'nodejs-process-info',
        evidence: `${path} exposes Node.js process internals (version, memory stats, heap data).\nContent snippet: ${r.body.slice(0, 200)}`,
      });
    } else if (/uptime|pid|cpu|memory/i.test(r.body) && /application\/json/i.test(r.headers['content-type'] ?? '')) {
      findings.push({
        rule: 'nodejs-metrics-exposed',
        evidence: `${path} returns public metrics including PID/uptime/CPU — an attacker can monitor internal state without authentication.`,
      });
    } else if (/pm2|cluster|worker/i.test(r.body)) {
      findings.push({
        rule: 'nodejs-process-info',
        key: 'pm2',
        evidence: `${path} exposes PM2/cluster information — process IDs and restart counts are visible to anyone.`,
      });
    }
  }
  return { findings, tested };
}

// ── 7. Webpack HMR / dev server exposure ─────────────────────
const DEVSERVER_PATHS = [
  '/__webpack_hmr', '/webpack-dev-server', '/__webpack_dev_server__',
  '/__vite_hmr', '/vite-hmr', '@vite/client',
  '/.nuxt/', '/_nuxt/', '/_next/webpack-hmr',
  '/sockjs-node', '/hot-update.json',
];

export async function testDevServerExposure(baseUrl, signal) {
  const findings = [];
  const tested = [];
  const origin = new URL(baseUrl).origin;

  for (const path of DEVSERVER_PATHS) {
    const url = origin + path;
    const r = await probe(url, { signal });
    if (!r) continue;
    tested.push(url);
    if (r.status === 200 || r.status === 101) {
      findings.push({
        rule: 'nodejs-devserver-exposed',
        evidence: `${path} returned ${r.status} — the development server HMR endpoint or dev-build artifact is accessible in production.\nThis leaks source code structure and may allow live code injection.`,
      });
    }
  }
  return { findings, tested };
}

// ── 8. Source map exposure (production JS) ────────────────────
export async function testSourceMapExposure(baseUrl, signal) {
  const findings = [];
  const tested = [];

  // Find JS files from the page
  const r0 = await probe(baseUrl, { signal });
  if (!r0) return { findings, tested };

  const scripts = [...(r0.body.matchAll(/<script[^>]+src=["']([^"']+\.js(?:\?[^"']*)?)/gi))].map((m) => {
    try { return new URL(m[1], baseUrl).href; } catch { return null; }
  }).filter(Boolean).slice(0, 5);

  for (const jsUrl of scripts) {
    // Check if .map file exists
    const mapUrl = jsUrl.replace(/\?.*/, '') + '.map';
    tested.push(mapUrl);
    const r = await probe(mapUrl, { signal });
    if (r?.status === 200 && /"sourcesContent"/.test(r.body)) {
      findings.push({
        rule: 'sourcemap-production',
        evidence: `${new URL(mapUrl).pathname} is publicly accessible and contains original source code (sourcesContent present).\nAttackers can read your unminified application code, including comments and business logic.`,
      });
      break;
    }
  }
  return { findings, tested };
}

// ── 9. Body parser size limit — large payload accepted ────────
export async function testBodyParserLimit(baseUrl, signal) {
  const findings = [];
  const tested = [];
  const origin = new URL(baseUrl).origin;

  const bigPayload = JSON.stringify({ data: 'A'.repeat(1_100_000) }); // 1.1 MB
  for (const path of ['/api/login', '/api/register', '/api', '/']) {
    const url = origin + path;
    const r = await probe(url, {
      signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bigPayload,
      timeout: 15_000,
    });
    if (!r) continue;
    tested.push(url);
    // 413 is the correct response; 400/200 at 1MB+ means no limit is set
    if (r.status !== 413 && r.status < 500) {
      findings.push({
        rule: 'nodejs-body-limit',
        evidence: `${path} accepted a 1.1 MB POST body without returning 413.\nDefault Express body-parser limit is 100 KB. Missing limit allows memory exhaustion attacks.`,
      });
      return { findings, tested };
    }
  }
  return { findings, tested };
}

// ── 10. CORS on API reflecting arbitrary origin ───────────────
export async function testExpressCors(baseUrl, signal) {
  const findings = [];
  const tested = [];
  const origin = new URL(baseUrl).origin;

  for (const path of ['/api', '/api/v1', '/api/users', '/api/me']) {
    const url = origin + path;
    const r = await probe(url, { signal, headers: { Origin: 'https://evil.example.com' } });
    if (!r) continue;
    tested.push(url);
    const acao = r.headers['access-control-allow-origin'] ?? '';
    const acac = r.headers['access-control-allow-credentials'] ?? '';
    if (acao === 'https://evil.example.com' && acac === 'true') {
      findings.push({
        rule: 'cors-open',
        key: 'api',
        evidence: `${path} reflects Origin: https://evil.example.com with Access-Control-Allow-Credentials: true.\nAny website can make authenticated API requests on behalf of logged-in users.`,
      });
      return { findings, tested };
    }
    if (acao === '*' && /authorization/i.test(r.headers['access-control-allow-headers'] ?? '')) {
      findings.push({
        rule: 'cors-wildcard',
        key: 'api',
        evidence: `${path} returns CORS wildcard (*) while allowing Authorization header — authenticated responses are readable cross-origin.`,
      });
    }
  }
  return { findings, tested };
}

// ── 11. JWT implementation — library version fingerprint ──────
const KNOWN_VULNERABLE_JWT = {
  'jsonwebtoken 8': 'CVE-2022-23529 (arbitrary code exec via malformed JWK)',
  'jsonwebtoken 7': 'CVE-2015-9235 (alg:none bypass)',
};

export async function testJwtLibraryFingerprint(baseUrl, signal) {
  const findings = [];
  const tested = [baseUrl];
  const r = await probe(baseUrl, { signal });
  if (!r) return { findings, tested };

  // Look for version hints in headers or error bodies
  const body = r.body + JSON.stringify(r.headers);
  for (const [pattern, cve] of Object.entries(KNOWN_VULNERABLE_JWT)) {
    if (body.toLowerCase().includes(pattern)) {
      findings.push({
        rule: 'nodejs-jwt-version',
        evidence: `Response hints at ${pattern}: ${cve}.\nCheck package.json and upgrade jsonwebtoken to the latest version.`,
      });
    }
  }

  // Check if error response leaks jsonwebtoken error format
  const fakeToken = 'eyJhbGciOiJIUzI1NiJ9.e30.fake';
  const origin = new URL(baseUrl).origin;
  for (const path of ['/api/me', '/api/auth/me', '/api/user']) {
    const r2 = await probe(origin + path, { signal, headers: { Authorization: `Bearer ${fakeToken}` } });
    if (!r2) continue;
    if (/invalid signature|jwt malformed|JsonWebTokenError/i.test(r2.body)) {
      findings.push({
        rule: 'nodejs-jwt-error-leak',
        evidence: `${path} returns the raw jsonwebtoken error message:\n"${r2.body.match(/JsonWebTokenError[^"]{0,100}|invalid signature|jwt malformed/i)?.[0] ?? ''}"\nInternal library errors expose the JWT implementation being used.`,
      });
      break;
    }
  }
  return { findings, tested };
}

// ── 12. node_modules / package.json exposure ──────────────────
const NODE_EXPOSE_PATHS = [
  '/node_modules/.package-lock.json',
  '/node_modules/express/package.json',
  '/package.json',
  '/package-lock.json',
  '/yarn.lock',
  '/.npmrc',
  '/npm-debug.log',
  '/yarn-error.log',
];

export async function testNodeModulesExposure(baseUrl, signal) {
  const findings = [];
  const tested = [];
  const origin = new URL(baseUrl).origin;

  for (const path of NODE_EXPOSE_PATHS) {
    const url = origin + path;
    const r = await probe(url, { signal });
    if (!r) continue;
    tested.push(url);
    if (r.status !== 200) continue;

    if (/"dependencies"|"devDependencies"/.test(r.body)) {
      findings.push({
        rule: 'nodejs-packagejson-exposed',
        evidence: `${path} exposes the application's dependency list.\nAn attacker can identify every library version and check for known CVEs.`,
      });
    } else if (/_authToken\s*=|npm_token/.test(r.body)) {
      findings.push({
        rule: 'nodejs-npm-token',
        evidence: `${path} contains an npm auth token — this allows publishing packages under your npm account.`,
      });
    } else if (r.body.length > 1000 && /node_modules/.test(path)) {
      findings.push({
        rule: 'nodejs-modules-exposed',
        evidence: `${path} returned ${r.body.length}B — node_modules contents are accessible via HTTP.`,
      });
    }
  }
  return { findings, tested };
}

// ── 13. Server-side eval injection ───────────────────────────
const EVAL_PAYLOADS = [
  { payload: 'require("child_process").execSync("id").toString()', expect: /uid=\d+/ },
  { payload: 'process.version',                                      expect: /v\d+\.\d+/ },
  { payload: '7*7',                                                   expect: /49/ },
];

export async function testEvalInjection(baseUrl, signal) {
  const findings = [];
  const tested = [];

  for (const { payload, expect } of EVAL_PAYLOADS) {
    for (const param of ['code', 'expr', 'eval', 'exec', 'script', 'cmd', 'formula']) {
      const url = `${baseUrl}?${param}=${encodeURIComponent(payload)}`;
      const r = await probe(url, { signal });
      if (!r) continue;
      tested.push(url);
      if (expect.test(r.body)) {
        findings.push({
          rule: 'nodejs-eval-injection',
          evidence: `Query param "${param}" evaluated JavaScript: ${payload.slice(0, 60)}.\nOutput matched: ${r.body.match(expect)?.[0]}\nThis is remote code execution on the Node.js server.`,
        });
        return { findings, tested };
      }
    }
  }
  return { findings, tested };
}

// ── 14. Rate limit bypass via headers ────────────────────────
const RATELIMIT_BYPASS_HEADERS = [
  { 'X-Forwarded-For': '127.0.0.1' },
  { 'X-Real-IP': '127.0.0.1' },
  { 'X-Originating-IP': '127.0.0.1' },
  { 'CF-Connecting-IP': '127.0.0.1' },
  { 'True-Client-IP': '127.0.0.1' },
];

export async function testRateLimitBypass(baseUrl, signal) {
  const findings = [];
  const tested = [];
  const origin = new URL(baseUrl).origin;

  // First, hit a login endpoint 6 times to trigger rate limiting
  const loginUrl = origin + '/api/auth/login';
  let limited = false;
  for (let i = 0; i < 7; i++) {
    const r = await probe(loginUrl, {
      signal, method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@test.com', password: 'wrong' }),
    });
    if (!r) break;
    tested.push(loginUrl);
    if (r.status === 429) { limited = true; break; }
  }

  if (!limited) return { findings, tested }; // no rate limit to bypass

  // Now try bypass headers
  for (const headers of RATELIMIT_BYPASS_HEADERS) {
    const r = await probe(loginUrl, {
      signal, method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ email: 'test@test.com', password: 'wrong' }),
    });
    if (!r) continue;
    tested.push(loginUrl);
    if (r.status !== 429) {
      findings.push({
        rule: 'ratelimit-bypass',
        evidence: `Rate limiting was bypassed using ${Object.keys(headers)[0]}: ${Object.values(headers)[0]}.\nThe Express rate-limit middleware trusts this IP header, allowing an attacker to spoof their IP.`,
      });
      return { findings, tested };
    }
  }
  return { findings, tested };
}

// ── Main export ───────────────────────────────────────────────
export async function runNodejsChecks({ target, signal, log }) {
  const baseUrl = `https://${target.host}`;
  const findings = [];

  log('Running Node.js / Express specific security checks (14 tests)');

  const tests = [
    ['Express fingerprint',    testExpressFingerprint],
    ['Helmet.js missing',      testHelmetMissing],
    ['Template injection',     testNodeTemplateInjection],
    ['QS prototype pollution', testQsPrototypePollution],
    ['Path normalisation',     testPathNormalisationBypass],
    ['Debug endpoints',        testNodeDebugEndpoints],
    ['Dev server exposure',    testDevServerExposure],
    ['Source map exposure',    testSourceMapExposure],
    ['Body parser limit',      testBodyParserLimit],
    ['Express CORS',           testExpressCors],
    ['JWT fingerprint',        testJwtLibraryFingerprint],
    ['node_modules exposure',  testNodeModulesExposure],
    ['eval injection',         testEvalInjection],
    ['Rate limit bypass',      testRateLimitBypass],
  ];

  const results = await Promise.allSettled(
    tests.map(([, fn]) => fn(baseUrl, signal)),
  );

  for (const [i, settled] of results.entries()) {
    const [name] = tests[i];
    if (settled.status === 'fulfilled') {
      findings.push(...settled.value.findings.map((f) => ({ ...f, module: 'nodejs' })));
    } else {
      log(`${name}: ${settled.reason?.message ?? 'failed'}`, 'warning');
    }
  }

  const critical = findings.filter((f) => f.severity === 'critical').length;
  log(`Node.js checks complete — ${findings.length} finding(s) [crit:${critical}]`);
  return { findings, data: { testsRun: tests.length } };
}
