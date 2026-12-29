import { X509Certificate } from 'node:crypto';
import dns from 'node:dns/promises';
import tls from 'node:tls';
import { resolvePublic } from './target.js';
import { patientDns } from './dns.js';
import { USER_AGENT } from './http.js';
import { checkApis } from './apis.js';
import { inspectPageCode } from './page-code.js';
import { readPages } from './pages.js';
import { detectTechnology, softwareFindings } from './technology.js';
import { runAttacks } from './attacks.js';
import { runAdvancedAttacks } from './attacks_advanced.js';
import { runToolsSuite } from './tools_runner.js';
import { runBrowserChecks } from './browser_checks.js';
import { runNodejsChecks } from './nodejs_checks.js';

/**
 * Scan modules. Each run(ctx) returns { data, findings } where findings name a
 * rule from rules.js. `active` modules send unusual requests, so they only run
 * on targets whose ownership has been verified.
 */
const settle = async (promise, fallback = []) => {
  try { return await promise; } catch { return fallback; }
};
const count = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;

/** Mail servers give up on an SPF record that needs more than ten DNS lookups. */
async function countSpfLookups(resolver, domain, seen = new Set()) {
  if (seen.has(domain) || seen.size > 12) return 0;
  seen.add(domain);
  const record = (await settle(resolver.resolveTxt(domain))).map((t) => t.join('')).find((t) => /^v=spf1(\s|$)/i.test(t)) ?? '';
  let total = 0;
  for (const term of record.toLowerCase().split(/\s+/).slice(1)) {
    const next = term.match(/^[+?~-]?(?:include:|redirect=)([a-z0-9._-]+)$/)?.[1];
    if (next) total += 1 + await countSpfLookups(resolver, next, seen);
    else if (/^[+?~-]?(a|mx|ptr|exists)([:/]|$)/.test(term)) total++;
    if (total > 10) break;
  }
  return total;
}

// ── 1. DNS and email security ────────────────────────────────
async function recon({ target, http, signal, log }) {
  const findings = [];
  const { all } = await resolvePublic(target.host, target);
  const data = { ip: all.slice(0, 4), records: {}, files: {} };
  log(`Resolved ${target.host} to ${count(all.length, 'address')}`.replace('addresss', 'addresses'));

  if (target.domain) {
    const d = target.domain;
    const resolver = patientDns({ signal });
    const [mx, ns, txt, dmarcTxt, caa] = await Promise.all([
      resolver.resolveMx(d), resolver.resolveNs(d), resolver.resolveTxt(d),
      resolver.resolveTxt(`_dmarc.${d}`), resolver.resolveCaa(d),
    ]);
    if (!ns.length) throw new Error('DNS records could not be read'); // every domain has NS records
    const spf = txt.map((t) => t.join('')).find((t) => /^v=spf1(\s|$)/i.test(t));
    const dmarc = dmarcTxt.map((t) => t.join('')).find((t) => /^v=DMARC1/i.test(t));
    const policy = dmarc?.match(/;\s*p=(\w+)/i)?.[1].toLowerCase();
    const hosts = mx.sort((a, b) => a.priority - b.priority).map((m) => m.exchange).filter(Boolean);
    log(`Mail: ${count(hosts.length, 'MX record')} · SPF ${spf ? 'found' : 'missing'} · DMARC ${policy ?? 'missing'}`);

    data.records = {
      MX: hosts.slice(0, 3).join('\n') || 'None',
      NS: ns.slice(0, 4).join('\n'),
      SPF: spf ?? 'Missing',
      DMARC: dmarc ?? 'Missing',
      CAA: caa.map((c) => c.issue ?? c.issuewild).filter(Boolean).join('\n') || 'Missing',
    };
    // Domains that receive mail are the most attractive to forge.
    const severity = hosts.length ? 'medium' : 'low';
    if (!spf) findings.push({ rule: 'spf-missing', severity, evidence: `No v=spf1 record found in the TXT records of ${d}.` });
    else if (/\s\+?all\s*$/i.test(spf)) findings.push({ rule: 'spf-weak', evidence: spf });
    if (!dmarc) findings.push({ rule: 'dmarc-missing', severity, evidence: `No TXT record found at _dmarc.${d}.` });
    else if (policy === 'none') findings.push({ rule: 'dmarc-none', evidence: dmarc });
    else {
      if (Number(dmarc.match(/;\s*pct=(\d+)/i)?.[1] ?? 100) < 100) findings.push({ rule: 'dmarc-partial', evidence: dmarc });
      if (/;\s*sp=none/i.test(dmarc)) findings.push({ rule: 'dmarc-subdomains', evidence: dmarc });
    }
    if (dmarc && !/;\s*rua=/i.test(dmarc)) findings.push({ rule: 'dmarc-no-reports', evidence: dmarc });
    const spfRecords = txt.map((t) => t.join('')).filter((t) => /^v=spf1(\s|$)/i.test(t));
    if (spfRecords.length > 1) findings.push({ rule: 'spf-multiple', evidence: spfRecords.join('\n') });
    if (/\s[+?~-]?ptr\b/i.test(spf ?? '')) findings.push({ rule: 'spf-ptr', evidence: spf });
    if (ns.length === 1) findings.push({ rule: 'ns-single', evidence: `The only name server is ${ns[0]}.` });
    if (spf) {
      const lookups = await countSpfLookups(resolver, d);
      if (lookups > 10) findings.push({ rule: 'spf-lookups', evidence: `Reading the record of ${d} needs more than 10 DNS lookups.` });
    }
    if (hosts.length) {
      const [sts, report] = await Promise.all(['_mta-sts', '_smtp._tls'].map((n) => resolver.resolveTxt(`${n}.${d}`)));
      const has = (records, tag) => records.some((t) => t.join('').startsWith(`v=${tag}`));
      data.records['MTA-STS'] = has(sts, 'STSv1') ? 'Published' : 'Missing';
      data.records['TLS reports'] = has(report, 'TLSRPTv1') ? 'Published' : 'Missing';
      if (!has(report, 'TLSRPTv1')) findings.push({ rule: 'tlsrpt-missing', evidence: `No TXT record found at _smtp._tls.${d}.` });
      if (!has(sts, 'STSv1')) findings.push({ rule: 'mta-sts-missing', evidence: `No TXT record found at _mta-sts.${d}.` });
    }
    if (!caa.length) findings.push({ rule: 'caa-missing', evidence: `No CAA record found for ${d}.` });
  }

  const origin = await settle(http.home().then((r) => new URL(r.url).origin), null);
  if (origin) {
    for (const path of ['/robots.txt', '/.well-known/security.txt']) {
      const r = await settle(http.get(origin + path), null);
      const text = r && !/^\s*</.test(r.body); // many sites answer 200 with an HTML error page
      const exists = r?.status === 200 && text;
      data.files[path.split('/').pop()] = exists ? 'Found' : 'Not found';
      if (!r || !path.endsWith('security.txt') || !target.domain) continue;
      const expires = new Date(r.body.match(/^Expires:\s*(.+)$/im)?.[1] ?? NaN);
      if (!exists) findings.push({ rule: 'securitytxt-missing', evidence: `${path} was not found.` });
      else if (expires < new Date()) findings.push({ rule: 'securitytxt-expired', evidence: `Expired on ${expires.toDateString()}.` });
    }
    log('Checked robots.txt and security.txt');
  }
  return { data, findings, untested: !target.domain };
}

// ── 2. TLS certificate and protocol ──────────────────────────
function handshake(address, host, options = {}) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({
      host: address, port: 443, servername: /^[\d.]+$/.test(host) ? undefined : host,
      rejectUnauthorized: false, ALPNProtocols: ['h2', 'http/1.1'], ...options,
    });
    socket.setTimeout(15_000, () => socket.destroy(new Error('Timed out')));
    socket.once('error', reject);
    socket.once('secureConnect', () => {
      const cert = socket.getPeerCertificate();
      resolve({
        cert, protocol: socket.getProtocol(), cipher: socket.getCipher()?.name, alpn: socket.alpnProtocol,
        trusted: socket.authorized, reason: socket.authorizationError?.code ?? socket.authorizationError,
        nameError: cert.subject ? tls.checkServerIdentity(host, cert) : undefined,
      });
      socket.end();
    });
  });
}

const TRUST_REASONS = {
  DEPTH_ZERO_SELF_SIGNED_CERT: 'The certificate is self-signed.',
  SELF_SIGNED_CERT_IN_CHAIN: 'The chain ends in a certificate that browsers do not trust.',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'The server does not send the full certificate chain.',
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 'The certificate issuer is unknown.',
};

async function tlsModule({ target, http, log }) {
  if (target.lab) {
    log('Local practice target: TLS is not used on localhost');
    return { data: { skipped: 'Browsers treat localhost as secure, so TLS is not checked for practice targets.' }, findings: [], untested: true };
  }
  const { address } = await resolvePublic(target.host);
  const findings = [];
  let result;
  try {
    result = await handshake(address, target.host).catch(() => handshake(address, target.host)); // once more if it was dropped
  } catch (e) {
    if (e.code === 'ETIMEDOUT' || e.code === 'ECONNREFUSED' || e.message === 'Timed out') {
      log('No HTTPS service on port 443');
      findings.push({ rule: 'tls-none', evidence: 'The server does not accept connections on port 443.' });
      return { data: { https: 'Not available' }, findings };
    }
    throw e;
  }

  const { cert, protocol, cipher, alpn, trusted, reason, nameError } = result;
  const expires = new Date(cert.valid_to);
  const days = Math.floor((expires - Date.now()) / 864e5);
  log(`${protocol} · certificate from ${cert.issuer?.O ?? cert.issuer?.CN ?? 'unknown issuer'} · ${days} days left`);

  if (days < 0) findings.push({ rule: 'tls-expired', evidence: `Expired on ${expires.toDateString()}.` });
  else if (days < 15) findings.push({ rule: 'tls-expiring', evidence: `Expires on ${expires.toDateString()} (${count(days, 'day')} left).` });
  if (nameError) {
    findings.push({ rule: 'tls-name', evidence: `The certificate is not valid for ${target.host}.` });
  } else if (!trusted && reason !== 'CERT_HAS_EXPIRED') {
    findings.push({ rule: 'tls-untrusted', evidence: TRUST_REASONS[reason] ?? `Verification failed (${reason}).` });
  }
  if (cert.modulus && cert.bits < 2048) findings.push({ rule: 'tls-weak-key', evidence: `RSA key of ${cert.bits} bits.` });

  const signature = cert.raw && new X509Certificate(cert.raw).signatureAlgorithm;
  if (/sha1|md5/i.test(signature ?? '')) findings.push({ rule: 'tls-old-signature', evidence: `Signature: ${signature}.` });
  if (protocol !== 'TLSv1.3') {
    findings.push({ rule: 'tls-no-13', evidence: `The best shared version is ${protocol}.` });
    if (!/^(ECDHE|DHE)-/.test(cipher ?? '')) findings.push({ rule: 'tls-no-forward-secrecy', evidence: `Cipher: ${cipher}.` });
  }

  // Offer only the retired versions; a completed handshake means they are accepted.
  const legacy = await settle(
    handshake(address, target.host, { minVersion: 'TLSv1', maxVersion: 'TLSv1.1', ciphers: 'DEFAULT@SECLEVEL=0' })
      .then((r) => r.protocol), null);
  log(legacy ? `Outdated ${legacy} is accepted` : 'Outdated TLS versions are refused');
  if (legacy) findings.push({ rule: 'tls-legacy', evidence: `The server completed a ${legacy} handshake.` });

  // Does plain HTTP lead to HTTPS?
  let plain = await settle(http.get(`http://${target.host}/`, { retry: false }), null); // port 80 is often closed
  for (let hop = 0; plain && hop < 3; hop++) {
    const next = plain.status >= 300 && plain.status < 400 && plain.headers.location
      ? new URL(plain.headers.location, plain.url) : null;
    if (!next || next.protocol === 'https:') { plain = next ? 'secure' : plain; break; }
    plain = http.inScope(next) ? await settle(http.get(next.href), null) : null;
  }
  const redirect = plain === 'secure' ? 'Yes' : plain ? 'No' : 'Port 80 closed';
  if (redirect === 'No') findings.push({ rule: 'http-no-redirect', evidence: `http://${target.host}/ answered ${plain.status} without redirecting to HTTPS.` });

  return {
    findings,
    data: {
      protocol, cipher, http2: alpn === 'h2', trusted: trusted && !nameError,
      issuer: cert.issuer?.O ?? cert.issuer?.CN ?? 'Unknown', subject: cert.subject?.CN ?? target.host,
      validFrom: new Date(cert.valid_from).toISOString(), validTo: expires.toISOString(), daysLeft: days,
      key: cert.modulus ? `RSA ${cert.bits}` : `ECDSA ${cert.nistCurve ?? cert.asn1Curve ?? cert.bits}`,
      legacyAccepted: legacy, httpsRedirect: redirect,
    },
  };
}

// ── 3. Security headers, cookies, CORS, page content ─────────
export function inspectHeaders({ url, headers, body, lab = false }) {
  const checks = [];
  const findings = [];
  const secure = url.startsWith('https:');
  const pass = (name, note) => checks.push({ name, status: 'pass', note });
  const fail = (name, rule, note, evidence = note, status = 'missing') => {
    checks.push({ name, status, note });
    findings.push({ rule, evidence });
  };

  if (secure) {
    const hsts = headers['strict-transport-security'];
    const age = Number(hsts?.match(/max-age="?(\d+)/i)?.[1] ?? 0);
    if (!hsts || !age) fail('Strict-Transport-Security', 'hsts-missing', 'Header not returned');
    else if (age < 15552000) fail('Strict-Transport-Security', 'hsts-short', `max-age is ${Math.round(age / 86400)} days`, hsts, 'weak');
    else {
      pass('Strict-Transport-Security', `max-age ${Math.round(age / 86400)} days`);
      if (!/includeSubDomains/i.test(hsts)) findings.push({ rule: 'hsts-subdomains', evidence: hsts });
    }
  } else if (!lab) {
    checks.push({ name: 'Strict-Transport-Security', status: 'missing', note: 'Only works over HTTPS' });
  }

  const csp = headers['content-security-policy'];
  const directives = Object.fromEntries((csp ?? '').toLowerCase().split(/[;,]/).map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).reverse().map(([n, ...v]) => [n, v]));
  if (!csp) {
    const only = headers['content-security-policy-report-only'];
    fail('Content-Security-Policy', 'csp-missing', only ? 'Report-only: nothing is blocked' : 'Header not returned');
  } else {
    const script = directives['script-src'] ?? directives['default-src'];
    const strict = script?.some((s) => /^'(nonce-|sha\d{3}-|strict-dynamic)/.test(s)); // makes browsers ignore unsafe-inline
    const problems = !script ? ['no script-src or default-src']
      : script.filter((s) => (s === "'unsafe-inline'" && !strict) || s === "'unsafe-eval'" || (!strict && ['*', 'http:', 'https:', 'data:'].includes(s)));
    if (problems.length) fail('Content-Security-Policy', 'csp-weak', `Allows ${problems.join(', ')}`.replace('Allows no', 'Has no'), `script sources: ${script?.join(' ') ?? 'not restricted'}`.slice(0, 400), 'weak');
    else pass('Content-Security-Policy', 'Restricts script sources');
    if (!directives['base-uri']) findings.push({ rule: 'csp-base', evidence: 'The policy has no base-uri.' });
  }

  if (/nosniff/i.test(headers['x-content-type-options'] ?? '')) pass('X-Content-Type-Options', 'nosniff');
  else fail('X-Content-Type-Options', 'nosniff-missing', 'Header not returned');

  const xfo = headers['x-frame-options'];
  if (directives['frame-ancestors'] && !directives['frame-ancestors'].includes('*')) pass('Frame protection', 'Set by CSP frame-ancestors');
  else if (/^\s*(deny|sameorigin)\s*$/i.test(xfo ?? '')) pass('Frame protection', `X-Frame-Options: ${xfo}`);
  else fail('Frame protection', 'frame-missing', 'Any site can embed this page', 'Neither X-Frame-Options nor frame-ancestors restricts framing.');

  if (/unsafe-url\s*$/i.test(headers['referrer-policy'] ?? '')) fail('Referrer-Policy', 'referrer-unsafe', 'unsafe-url', headers['referrer-policy'], 'weak');
  else if (headers['referrer-policy']) pass('Referrer-Policy', headers['referrer-policy'].slice(0, 80));
  else fail('Referrer-Policy', 'referrer-missing', 'Header not returned');
  if (headers['permissions-policy']) pass('Permissions-Policy', 'Set');
  else fail('Permissions-Policy', 'permissions-missing', 'Header not returned');

  if (!headers['cross-origin-opener-policy']) findings.push({ rule: 'coop-missing', evidence: 'Header not returned' });
  if (/^\s*1/.test(headers['x-xss-protection'] ?? '')) findings.push({ rule: 'xss-filter-old', evidence: `X-XSS-Protection: ${headers['x-xss-protection']}` });
  const debug = ['x-debug-token', 'x-debug-token-link'].filter((h) => headers[h]);
  if (debug.length) findings.push({ rule: 'debug-header', evidence: `Returned: ${debug.join(', ')}` });
  const cache = headers['cache-control'] ?? '';
  if (headers['set-cookie'] && !/private|no-store|no-cache/i.test(cache) && /\bpublic\b|s-maxage=[1-9]/i.test(cache)) findings.push({ rule: 'cookie-cached', evidence: `Cache-Control: ${cache}` });

  const cookies = (headers['set-cookie'] ?? []).map((c) => {
    const [pair, ...attrs] = c.split(';').map((s) => s.trim());
    const has = (n) => attrs.some((a) => a.toLowerCase().split('=')[0] === n);
    const missing = [['Secure', secure && !has('secure')], ['HttpOnly', !has('httponly')], ['SameSite', !has('samesite')]].filter(([, m]) => m).map(([n]) => n);
    return { name: pair.split('=')[0], missing }; // the value is never kept
  });
  const unsafe = cookies.filter((c) => c.missing.length);
  if (unsafe.length) fail('Cookies', 'cookie-flags', `${unsafe.length} of ${cookies.length} missing flags`, unsafe.slice(0, 6).map((c) => `${c.name}: missing ${c.missing.join(', ')}`).join('\n'), 'weak');
  else if (cookies.length) pass('Cookies', `${count(cookies.length, 'cookie')} with all flags`);

  if (headers['access-control-allow-origin'] === PROBE_ORIGIN && headers['access-control-allow-credentials'] === 'true') {
    fail('CORS', 'cors-open', 'Trusts every origin with cookies', `Origin ${PROBE_ORIGIN} was echoed back with credentials allowed.`, 'weak');
  }

  const insecure = secure ? [...body.matchAll(/<(?:script|iframe|link)\b[^>]*?\b(?:src|href)=["']?(http:\/\/[^"'\s>]+)/gi)].filter((m) => !/rel=["']?(canonical|alternate|profile|shortlink|pingback)/i.test(m[0])) : [];
  if (insecure.length) findings.push({ rule: 'mixed-content', evidence: insecure.slice(0, 3).map((m) => m[1].slice(0, 160)).join('\n') });

  const pinned = [...body.matchAll(/<script\b[^>]*\bsrc=["']?((?:https?:)?\/\/[^"'\s>]+)[^>]*>/gi)]
    .filter((m) => !/\bintegrity=/i.test(m[0]) && /@?\d+\.\d+\.\d+/.test(m[1]) && new URL(m[1], url).hostname !== new URL(url).hostname);
  if (pinned.length) findings.push({ rule: 'sri-missing', evidence: pinned.slice(0, 3).map((m) => m[1].slice(0, 160)).join('\n') });

  return { data: { url, checks }, findings };
}

const PROBE_ORIGIN = 'https://reconx-origin-check.example';

async function headers({ target, http, log }) {
  const home = await http.home();
  if (home.offsite) throw new Error(`The site redirects to ${home.offsite}, which is out of scope. Scan that domain instead.`);
  log(`GET ${new URL(home.url).pathname} → ${home.status} in ${home.ms} ms`);
  const cors = await settle(http.get(home.url, { headers: { origin: PROBE_ORIGIN } }), null);
  const { 'access-control-allow-origin': allow, 'access-control-allow-credentials': creds } = cors?.headers ?? {};
  const result = inspectHeaders({
    ...home, lab: target.lab,
    headers: { ...home.headers, 'access-control-allow-origin': allow, 'access-control-allow-credentials': creds },
  });
  const passed = result.data.checks.filter((c) => c.status === 'pass').length;
  log(`${passed} of ${result.data.checks.length} header checks passed`);
  return result;
}

// ── 4. Technology fingerprinting ─────────────────────────────
async function fingerprint({ http, log, lookup }) {
  const home = await http.home();
  if (home.offsite) throw new Error(`The site redirects to ${home.offsite}, which is out of scope.`);
  const { data, findings } = detectTechnology({ ...home, scripts: await http.scripts() });
  log(`Identified ${count(data.technologies.length, 'technology')}`.replace('technologys', 'technologies'));
  const versions = data.technologies.filter((t) => t.version).length;
  if (versions) log(`Checking ${count(versions, 'version')} against public vulnerability databases`);
  const outdated = await softwareFindings(data.technologies, new URL(home.url).hostname, lookup);
  return { data, findings: [...findings, ...outdated] };
}

// ── 5. Subdomains from public certificate logs (no traffic to the target) ──
const NONPROD = /(^|[.-])(dev|test|testing|staging|stage|uat|qa|beta|demo|old|backup|admin|internal|vpn|jenkins|gitlab|grafana|phpmyadmin)\d*([.-]|$)/;

// Services where anyone can register a name that was given up.
const CLAIMABLE = /\.(azurewebsites\.net|cloudapp\.net|cloudapp\.azure\.com|trafficmanager\.net|blob\.core\.windows\.net|azureedge\.net|herokuapp\.com|herokudns\.com|github\.io|amazonaws\.com|elasticbeanstalk\.com|netlify\.app|vercel\.app|surge\.sh|pantheonsite\.io|readthedocs\.io)$/;

/** Hosts whose alias (CNAME) leads to a name that does not exist. Uses DNS only. */
export async function findDangling(hosts, domain, resolver = new dns.Resolver({ timeout: 3000, tries: 1 })) {
  const check = async (host) => {
    const [points] = await settle(resolver.resolveCname(host));
    if (!points || points === domain || points.endsWith(`.${domain}`)) return null;
    const gone = await resolver.resolve4(points).then(() => false, (e) => e.code === 'ENOTFOUND');
    return gone ? { host, points } : null;
  };
  const found = [];
  // In groups, so a domain with hundreds of names does not flood the DNS server.
  for (let i = 0; i < Math.min(hosts.length, 300); i += 40) {
    found.push(...await Promise.all(hosts.slice(i, Math.min(i + 40, 300)).map(check)));
  }
  return found.filter(Boolean);
}

async function subdomains({ target, signal, log }) {
  if (!target.domain) return { data: { hosts: [], total: 0, note: 'Only available for domain names.' }, findings: [], untested: true };
  const d = target.domain;
  const load = async (url) => {
    const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]), headers: { 'user-agent': USER_AGENT } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  };
  const sources = [
    ['Cert Spotter', `https://api.certspotter.com/v1/issuances?domain=${d}&include_subdomains=true&expand=dns_names`, (r) => r.flatMap((c) => c.dns_names)],
    ['crt.sh', `https://crt.sh/?q=${encodeURIComponent(`%.${d}`)}&output=json`, (r) => r.flatMap((c) => c.name_value.split('\n'))],
  ];
  for (const [name, url, read] of sources) {
    try {
      const names = read(await load(url)).map((n) => n.toLowerCase().replace(/^\*\./, ''));
      const hosts = [...new Set(names)].filter((n) => n.endsWith(`.${d}`) && /^[a-z0-9._-]+$/.test(n)).sort();
      log(`${count(hosts.length, 'host')} found in public certificate logs (${name})`);
      const dangling = await findDangling(hosts, d);
      if (dangling.length) log(`${count(dangling.length, 'host')} point to a service that no longer exists`, 'warning');
      const odd = hosts.filter((h) => NONPROD.test(h.slice(0, -d.length - 1)));
      return {
        data: { hosts: hosts.slice(0, 500), total: hosts.length, source: name },
        findings: [
          ...(dangling.length ? [{
            rule: 'subdomain-takeover', severity: dangling.some((x) => CLAIMABLE.test(x.points)) ? 'high' : 'medium',
            evidence: dangling.slice(0, 10).map((x) => `${x.host} → ${x.points}`).join('\n'),
          }] : []),
          ...(odd.length ? [{ rule: 'subdomain-nonprod', evidence: odd.slice(0, 10).join('\n') }] : []),
        ],
      };
    } catch {
      signal.throwIfAborted();
      log(`${name} did not answer`);
    }
  }
  throw new Error('The public certificate logs did not answer. Try again later.');
}

// ── 6. Page code: secrets, source maps, unsafe forms ─────────
async function content({ http, log }) {
  const home = await http.home();
  if (home.offsite) throw new Error(`The site redirects to ${home.offsite}, which is out of scope.`);
  const scripts = await http.scripts();
  const result = inspectPageCode(home, scripts);
  log(`Read the page and ${count(scripts.length, 'script')} · ${result.data.secrets ? `${count(result.data.secrets, 'key')} exposed` : 'no keys found'}`);

  // A source map is only a problem if it can really be downloaded.
  for (const url of result.maps.filter((u) => http.inScope(u)).slice(0, 2)) {
    const map = await settle(http.get(url.href), null);
    if (map?.status !== 200 || !/"sourcesContent"\s*:/.test(map.body)) continue;
    result.data.sourceMaps = 'Public';
    result.findings.push({ rule: 'sourcemap-public', evidence: `${url.pathname} contains the original source code.` });
    break;
  }
  return { data: result.data, findings: result.findings };
}

// ── 7. Every page of the site ────────────────────────────────
const pages = (ctx) => readPages({ ...ctx, inspectHeaders });

// ── 8. Exposed files (verified owners only) ──────────────────
const isHtml = (b) => /<html|<!doctype/i.test(b);
const settings = (b) => /^\s*[A-Z][A-Z0-9_]{2,}\s*=/m.test(b) && !isHtml(b);
const dump = (b) => /(CREATE TABLE|INSERT INTO|mysqldump|PostgreSQL database dump)/i.test(b);
const zip = (b) => b.startsWith('PK\x03\x04');
export const EXPOSURE = [
  { path: '/.env', rule: 'exp-env', match: (b) => /^\s*[A-Z][A-Z0-9_]{2,}\s*=/m.test(b) && !/<html/i.test(b), saw: 'KEY=value lines' },
  { path: '/.git/HEAD', rule: 'exp-git', match: (b) => /^(ref: refs\/|[0-9a-f]{40}\s*$)/.test(b), saw: 'a Git reference' },
  { path: '/backup.sql', rule: 'exp-backup', match: (b) => /(CREATE TABLE|INSERT INTO|mysqldump|PostgreSQL database dump)/i.test(b), saw: 'SQL statements' },
  { path: '/phpinfo.php', rule: 'exp-phpinfo', match: (b) => /<title>[^<]*phpinfo\(\)/i.test(b), saw: 'phpinfo() output' },
  { path: '/wp-config.php.bak', rule: 'exp-config', match: (b) => /define\(\s*['"]DB_PASSWORD/.test(b), saw: 'WordPress database settings' },
  { path: '/docker-compose.yml', rule: 'exp-config', match: (b) => /^services:\s*$/m.test(b), saw: 'a Docker Compose file' },
  { path: '/actuator/env', rule: 'exp-config', match: (b) => /"propertySources"/.test(b), saw: 'Spring Boot settings' },
  { path: '/wp-content/debug.log', rule: 'exp-log', match: (b) => /PHP (Warning|Notice|Fatal error|Deprecated)/.test(b), saw: 'PHP error messages' },
  { path: '/.DS_Store', rule: 'exp-listing', match: (b) => b.slice(4, 8) === 'Bud1', saw: 'a macOS folder listing' },
  { path: '/server-status', rule: 'exp-status', match: (b) => /Apache Server Status/i.test(b), saw: 'an Apache status page' },
  { path: '/server-info', rule: 'exp-status', key: 'info', match: (b) => /Apache Server Information/i.test(b), saw: 'an Apache settings page' },
  { path: '/.env.local', rule: 'exp-env', key: 'local', match: settings, saw: 'KEY=value lines' },
  { path: '/.env.production', rule: 'exp-env', key: 'production', match: settings, saw: 'KEY=value lines' },
  { path: '/.env.backup', rule: 'exp-env', key: 'backup', match: settings, saw: 'KEY=value lines' },
  { path: '/.git/config', rule: 'exp-git', key: 'config', match: (b) => /^\[core\]/m.test(b), saw: 'Git settings' },
  { path: '/.svn/wc.db', rule: 'exp-git', key: 'svn', match: (b) => b.startsWith('SQLite format 3'), saw: 'a Subversion database' },
  { path: '/database.sql', rule: 'exp-backup', key: 'database', match: dump, saw: 'SQL statements' },
  { path: '/dump.sql', rule: 'exp-backup', key: 'dump', match: dump, saw: 'SQL statements' },
  { path: '/backup.zip', rule: 'exp-backup', key: 'zip', match: zip, saw: 'a ZIP archive' },
  { path: '/error_log', rule: 'exp-log', key: 'error-log', match: (b) => /PHP (Warning|Notice|Fatal error|Deprecated)/.test(b), saw: 'PHP error messages' },
  { path: '/storage/logs/laravel.log', rule: 'exp-log', key: 'laravel', match: (b) => /^\[\d{4}-\d\d-\d\d .*\] \w+\.(ERROR|INFO|DEBUG)/m.test(b), saw: 'Laravel log lines' },
  { path: '/.aws/credentials', rule: 'exp-key', key: 'aws', match: (b) => /aws_secret_access_key/i.test(b) && !isHtml(b), saw: 'AWS credentials' },
  { path: '/.ssh/id_rsa', rule: 'exp-key', key: 'ssh', match: (b) => /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(b), saw: 'a private key' },
  { path: '/.npmrc', rule: 'exp-key', key: 'npm', match: (b) => /_authToken\s*=/.test(b) && !isHtml(b), saw: 'an npm token' },
  { path: '/.htpasswd', rule: 'exp-key', key: 'htpasswd', match: (b) => /^[^\s:<]+:(\$apr1\$|\$2[aby]\$|\{SHA\})/m.test(b), saw: 'password hashes' },
  { path: '/adminer.php', rule: 'exp-tool', key: 'adminer', match: (b) => /<title>[^<]*Adminer/i.test(b), saw: 'the Adminer database tool' },
  { path: '/_profiler/latest', rule: 'exp-tool', key: 'symfony', match: (b) => /Symfony Profiler/i.test(b), saw: 'the Symfony profiler' },
  { path: '/elmah.axd', rule: 'exp-tool', key: 'elmah', match: (b) => /Error Log for/i.test(b) && /ELMAH/i.test(b), saw: 'the ELMAH error log' },
];

export async function exposure({ http, signal, log }) {
  const origin = new URL((await http.home()).url).origin;
  const findings = [];
  const paths = [];
  const reserved = http.budget - http.sent;
  http.budget += EXPOSURE.length; // its own allowance, so the other modules keep theirs
  const files = EXPOSURE.filter((f) => http.inScope(new URL(origin + f.path)));
  let inARow = 0;
  let reason = '';
  for (const { path, rule, key, match, saw } of files) {
    const r = await http.get(origin + path).catch(() => null);
    signal?.throwIfAborted();
    if (!r) {
      log(`${path} → no answer`, 'warning');
      if (++inARow < 3) continue; // one dropped connection must not end the check
      reason = 'the server stopped answering';
      break;
    }
    inARow = 0;
    if (r.status === 429) { reason = 'the server asked us to slow down'; break; }
    const exposed = r.status === 200 && match(r.body);
    paths.push({ path, status: r.status, exposed });
    log(`${path} → ${r.status}${exposed ? ' · exposed' : ''}`);
    // File contents are deliberately not stored: they may contain secrets.
    if (exposed) findings.push({ rule, key: key ?? (rule === 'exp-config' ? path : undefined), affected: path, evidence: `${path} answered 200 and contains ${saw}. The contents were not saved.` });
  }
  http.budget = http.sent + reserved;
  if (!paths.length && files.length) throw new Error(`Nothing could be checked: ${reason || 'the server did not answer'}.`);
  const problem = paths.length < files.length ? `${paths.length} of ${files.length} files checked${reason ? `: ${reason}` : ''}` : undefined;
  return { data: { paths }, findings, problem };
}

// ── 9. Rate limiting (verified owners only) ──────────────────
async function rate({ http, signal, log }) {
  const { url } = await http.home();
  const samples = [];
  let limited = null;
  for (let i = 0; i < 10; i++) {
    const r = await http.get(url);
    samples.push(r.ms);
    if (r.status === 429) { limited = r; break; }
    if (r.status >= 500) { log(`Stopped early: server answered ${r.status}`); break; }
    await new Promise((ok) => setTimeout(ok, 250));
    signal.throwIfAborted();
  }
  const average = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
  log(`${count(samples.length, 'request')} · average ${average} ms · ${limited ? 'limit reached' : 'no limit seen'}`);
  return {
    findings: [], untested: true, // too few requests to judge, so it never affects the score
    data: { samples, average, limited: !!limited, retryAfter: limited?.headers['retry-after'] ?? null, verdict: limited ? 'Rate limiting is active' : 'Inconclusive' },
  };
}

export const MODULES = [
  { id: 'recon', title: 'DNS & email security', category: 'dns', run: recon },
  { id: 'tls', title: 'TLS certificate', category: 'tls', run: tlsModule },
  { id: 'headers', title: 'Security headers', category: 'headers', run: headers },
  { id: 'fingerprint', title: 'Technology & known issues', category: 'software', run: fingerprint },
  { id: 'subdomains', title: 'Subdomain discovery', category: 'dns', run: subdomains },
  { id: 'content', title: 'Page code & secrets', category: 'exposure', run: content },
  { id: 'pages', title: 'All pages', category: 'exposure', run: pages, active: true, inProgram: true },
  { id: 'exposure', title: 'Exposed files', category: 'exposure', run: exposure, active: true },
  { id: 'apis', title: 'API endpoints', category: 'exposure', run: checkApis, active: true },
  { id: 'rate', title: 'Rate limiting', category: null, run: rate, active: true },
  { id: 'attacks', title: 'Active injection tests', category: 'injection', run: runAttacks, active: true, inProgram: true },
  { id: 'attacks-advanced', title: 'Advanced attack suite', category: 'injection', run: runAdvancedAttacks, active: true, inProgram: true },
  { id: 'tools', title: 'Industry security tools', category: 'tools', run: runToolsSuite, active: true, inProgram: true },
  { id: 'browser', title: 'Headless browser tests', category: 'browser', run: runBrowserChecks, active: true, inProgram: true },
  { id: 'nodejs', title: 'Node.js / Express checks', category: 'nodejs', run: runNodejsChecks, active: true, inProgram: true },
];
