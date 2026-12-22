/**
 * Every check the scanner can report, in one place. Modules only say WHICH rule
 * matched and WHAT they saw (evidence); wording, severity and fixes live here.
 */
const header = (name, value) => ({
  nginx: `add_header ${name} "${value}" always;`,
  apache: `Header always set ${name} "${value}"`,
  express: `res.set('${name}', "${value}");`,
});
const CSP = "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'";
const denyNginx = (p) => ({ nginx: `location ~ ${p} { deny all; return 404; }` });

export const RULES = {
  // ── Encryption ─────────────────────────────────────────────
  'tls-none': {
    category: 'tls', severity: 'high', ref: 'CWE-319', title: 'Site does not support HTTPS', affected: 'Port 443',
    detail: 'Traffic is sent in plain text, so anyone on the same network can read or change it, including passwords.',
    recommendation: 'Install a TLS certificate (Let\'s Encrypt is free) and serve the whole site over HTTPS.',
    fixes: { shell: 'sudo certbot --nginx -d yourdomain.com' },
    verify: ['Open the site with https:// and check there is no browser warning.', 'Re-run the TLS certificate module.'],
  },
  'tls-expired': {
    category: 'tls', severity: 'critical', ref: 'CWE-298', title: 'TLS certificate has expired', affected: 'TLS certificate',
    detail: 'Browsers show a full-page warning, and visitors who click through can be intercepted without noticing.',
    recommendation: 'Renew the certificate now and turn on automatic renewal.',
    fixes: { shell: 'sudo certbot renew --force-renewal' },
    verify: ['Check the new expiry date in the browser certificate viewer.', 'Re-run the TLS certificate module.'],
  },
  'tls-expiring': {
    category: 'tls', severity: 'medium', ref: 'CWE-298', title: 'TLS certificate expires soon', affected: 'TLS certificate',
    detail: 'If the certificate is not renewed in time, every visitor will see a security warning.',
    recommendation: 'Renew the certificate and confirm automatic renewal works.',
    fixes: { shell: 'sudo certbot renew --dry-run' },
    verify: ['Confirm the expiry date moved forward.', 'Re-run the TLS certificate module.'],
  },
  'tls-untrusted': {
    category: 'tls', severity: 'high', ref: 'CWE-295', title: 'TLS certificate is not trusted', affected: 'TLS certificate',
    detail: 'The certificate cannot be verified by browsers. Visitors get used to ignoring warnings, which makes interception easy.',
    recommendation: 'Use a certificate from a trusted authority and install the full certificate chain.',
    fixes: { nginx: 'ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;' },
    verify: ['Open the site in a private window and confirm there is no warning.', 'Re-run the TLS certificate module.'],
  },
  'tls-legacy': {
    category: 'tls', severity: 'medium', ref: 'CWE-326', title: 'Outdated TLS versions are accepted', affected: 'TLS configuration',
    detail: 'TLS 1.0 and 1.1 were formally retired in 2021 (RFC 8996) because of known weaknesses.',
    recommendation: 'Allow only TLS 1.2 and TLS 1.3.',
    fixes: { nginx: 'ssl_protocols TLSv1.2 TLSv1.3;', apache: 'SSLProtocol -all +TLSv1.2 +TLSv1.3' },
    verify: ['Re-run the TLS certificate module and confirm old versions are refused.'],
  },
  'tls-weak-key': {
    category: 'tls', severity: 'high', ref: 'CWE-326', title: 'TLS certificate uses a weak key', affected: 'TLS certificate',
    detail: 'RSA keys shorter than 2048 bits are considered breakable by well-funded attackers.',
    recommendation: 'Issue a new certificate with an RSA 2048-bit (or larger) or ECDSA P-256 key.',
    fixes: { shell: 'sudo certbot certonly --key-type ecdsa -d yourdomain.com' },
    verify: ['Check the key size in the browser certificate viewer.'],
  },
  'http-no-redirect': {
    category: 'tls', severity: 'medium', ref: 'CWE-319', title: 'HTTP does not redirect to HTTPS', affected: 'Port 80',
    detail: 'Visitors who type the address without https:// stay on an unencrypted connection.',
    recommendation: 'Redirect every HTTP request to HTTPS permanently.',
    fixes: { nginx: 'return 301 https://$host$request_uri;', apache: 'Redirect permanent / https://yourdomain.com/' },
    verify: ['Open http://yourdomain.com and confirm the address changes to https://.'],
  },
  // ── Browser protection ─────────────────────────────────────
  'hsts-missing': {
    category: 'headers', severity: 'medium', ref: 'CWE-319', title: 'Missing Strict-Transport-Security', affected: 'Strict-Transport-Security header',
    detail: 'Without HSTS an attacker on the network can downgrade a visitor\'s first request to plain HTTP.',
    recommendation: 'Tell browsers to always use HTTPS for this site.',
    fixes: header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains'),
    verify: ['Confirm the header appears on HTTPS responses.', 'Re-run the Security headers module.'],
  },
  'hsts-short': {
    category: 'headers', severity: 'low', ref: 'CWE-319', title: 'HSTS lifetime is short', affected: 'Strict-Transport-Security header',
    detail: 'A short max-age means the protection runs out for visitors who do not return often.',
    recommendation: 'Raise max-age to at least six months (15552000 seconds).',
    fixes: header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains'),
    verify: ['Re-run the Security headers module.'],
  },
  'csp-missing': {
    category: 'headers', severity: 'medium', ref: 'CWE-693', title: 'Missing Content-Security-Policy', affected: 'Content-Security-Policy header',
    detail: 'A Content-Security-Policy is the strongest browser defence against injected scripts (XSS). This site does not send one.',
    recommendation: 'Start with a report-only policy, fix what it reports, then enforce it.',
    fixes: header('Content-Security-Policy', CSP),
    verify: ['Check the browser console for blocked resources.', 'Re-run the Security headers module.'],
  },
  'csp-weak': {
    category: 'headers', severity: 'medium', ref: 'CWE-693', title: 'Content-Security-Policy is too loose', affected: 'Content-Security-Policy header',
    detail: 'The policy allows sources that let injected scripts run, which removes most of its protection against XSS.',
    recommendation: 'Remove unsafe-inline, unsafe-eval and wildcards from script-src. Use nonces for inline scripts.',
    fixes: header('Content-Security-Policy', CSP),
    verify: ["Check that script-src has no 'unsafe-inline', 'unsafe-eval' or *.", 'Re-run the Security headers module.'],
  },
  'nosniff-missing': {
    category: 'headers', severity: 'low', ref: 'CWE-693', title: 'Missing X-Content-Type-Options', affected: 'X-Content-Type-Options header',
    detail: 'Browsers may guess file types, so an uploaded file could be run as a script.',
    recommendation: 'Send X-Content-Type-Options: nosniff on every response.',
    fixes: header('X-Content-Type-Options', 'nosniff'),
    verify: ['Re-run the Security headers module.'],
  },
  'frame-missing': {
    category: 'headers', severity: 'medium', ref: 'CWE-1021', title: 'Site can be embedded by other sites', affected: 'X-Frame-Options / frame-ancestors',
    detail: 'Another site can load this one in an invisible frame and trick users into clicking things (clickjacking).',
    recommendation: 'Allow framing only from your own site.',
    fixes: header('Content-Security-Policy', "frame-ancestors 'self'"),
    verify: ['Re-run the Security headers module.'],
  },
  'referrer-missing': {
    category: 'headers', severity: 'low', ref: 'CWE-200', title: 'Missing Referrer-Policy', affected: 'Referrer-Policy header',
    detail: 'Older browsers may send full page addresses, including private parameters, to other sites.',
    recommendation: 'Set a referrer policy that hides paths from other sites.',
    fixes: header('Referrer-Policy', 'strict-origin-when-cross-origin'),
    verify: ['Re-run the Security headers module.'],
  },
  'permissions-missing': {
    category: 'headers', severity: 'low', ref: 'CWE-693', title: 'Missing Permissions-Policy', affected: 'Permissions-Policy header',
    detail: 'Embedded content may ask for the camera, microphone or location because the site never opted out.',
    recommendation: 'Switch off browser features the site does not use.',
    fixes: header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()'),
    verify: ['Re-run the Security headers module.'],
  },
  'cookie-flags': {
    category: 'headers', severity: 'medium', ref: 'CWE-614', title: 'Cookies are missing security flags', affected: 'Set-Cookie header',
    detail: 'Without Secure, HttpOnly and SameSite, cookies can be read by injected scripts, sent unencrypted or used in forged requests.',
    recommendation: 'Set all three flags on session cookies.',
    fixes: { express: "res.cookie('session', id, { secure: true, httpOnly: true, sameSite: 'lax' });", header: 'Set-Cookie: session=…; Secure; HttpOnly; SameSite=Lax' },
    verify: ['Look at the cookies in the browser developer tools.', 'Re-run the Security headers module.'],
  },
  'cors-open': {
    category: 'headers', severity: 'high', ref: 'CWE-942', title: 'Any website can read signed-in responses', affected: 'Access-Control-Allow-Origin header',
    detail: 'The server trusts whatever origin asks and allows cookies. A malicious page could read a signed-in visitor\'s data.',
    recommendation: 'Compare the Origin header with a fixed list of your own sites.',
    fixes: { express: "app.use(cors({ origin: ['https://app.yourdomain.com'], credentials: true }));" },
    verify: ['Send a request with a foreign Origin header and confirm it is not echoed back.'],
  },
  'mixed-content': {
    category: 'headers', severity: 'medium', ref: 'CWE-319', title: 'Secure page loads insecure resources', affected: 'Home page HTML',
    detail: 'Scripts or frames loaded over HTTP can be changed on the way, which undoes the protection of HTTPS.',
    recommendation: 'Load every resource over HTTPS.',
    fixes: header('Content-Security-Policy', 'upgrade-insecure-requests'),
    verify: ['Check the browser console for mixed-content warnings.'],
  },
  'sri-missing': {
    category: 'headers', severity: 'low', ref: 'CWE-353', title: 'External scripts have no integrity check', affected: 'Home page HTML',
    detail: 'If the external host is compromised, its changed script would run on this site.',
    recommendation: 'Add an integrity attribute to scripts loaded from fixed-version CDN addresses.',
    fixes: { html: '<script src="https://cdn.example.com/lib.js" integrity="sha384-…" crossorigin="anonymous"></script>' },
    verify: ['Confirm each external script tag has an integrity attribute.'],
  },
  // ── Email & DNS ────────────────────────────────────────────
  'spf-missing': {
    category: 'dns', severity: 'medium', ref: 'CWE-290', title: 'No SPF record', affected: 'DNS TXT record',
    detail: 'SPF lists which servers may send email for this domain. Without it, forged email is easier to deliver.',
    recommendation: 'Publish an SPF record. If the domain sends no email, use the strict one below.',
    fixes: { dns: '@  TXT  "v=spf1 -all"' },
    verify: ['Re-run the DNS & email security module after DNS updates (up to 24 hours).'],
  },
  'spf-weak': {
    category: 'dns', severity: 'high', ref: 'CWE-290', title: 'SPF record allows any sender', affected: 'DNS TXT record',
    detail: 'The record ends in +all, which tells mail servers that every computer on the internet may send as this domain.',
    recommendation: 'End the record with -all or ~all.',
    fixes: { dns: '@  TXT  "v=spf1 include:_spf.google.com -all"' },
    verify: ['Re-run the DNS & email security module.'],
  },
  'spf-lookups': {
    category: 'dns', severity: 'medium', ref: 'CWE-290', title: 'SPF record is too long to be used', affected: 'DNS TXT record',
    detail: 'Mail servers stop after 10 DNS lookups and then treat the record as broken, so real email may be rejected and forged email accepted.',
    recommendation: 'Remove services you no longer use, or replace include entries with their IP ranges.',
    fixes: { dns: '@  TXT  "v=spf1 include:_spf.google.com ip4:203.0.113.10 -all"' },
    verify: ['Re-run the DNS & email security module.'],
  },
  'mta-sts-missing': {
    category: 'dns', severity: 'info', ref: 'CWE-319', title: 'Incoming email encryption is not enforced', affected: '_mta-sts DNS record',
    detail: 'Without MTA-STS, an attacker between two mail servers can make them send email to you without encryption.',
    recommendation: 'Publish an MTA-STS record and policy file, starting in testing mode.',
    fixes: { dns: '_mta-sts  TXT  "v=STSv1; id=20260101"' },
    verify: ['Re-run the DNS & email security module.'],
  },
  'dmarc-missing': {
    category: 'dns', severity: 'medium', ref: 'CWE-290', title: 'No DMARC policy', affected: '_dmarc DNS record',
    detail: 'Without DMARC, receiving servers are not told to reject email that pretends to come from this domain.',
    recommendation: 'Publish a DMARC record, starting with monitoring and moving to reject.',
    fixes: { dns: '_dmarc  TXT  "v=DMARC1; p=quarantine; rua=mailto:dmarc@yourdomain.com"' },
    verify: ['Re-run the DNS & email security module after DNS updates.'],
  },
  'dmarc-none': {
    category: 'dns', severity: 'low', ref: 'CWE-290', title: 'DMARC only monitors', affected: '_dmarc DNS record',
    detail: 'The policy is p=none, so forged email is reported but still delivered.',
    recommendation: 'Once the reports look clean, move to p=quarantine and then p=reject.',
    fixes: { dns: '_dmarc  TXT  "v=DMARC1; p=reject; rua=mailto:dmarc@yourdomain.com"' },
    verify: ['Re-run the DNS & email security module.'],
  },
  'caa-missing': {
    category: 'dns', severity: 'low', ref: 'CWE-295', title: 'No CAA record', affected: 'DNS CAA record',
    detail: 'Any certificate authority may issue certificates for this domain. CAA limits that to the ones you use.',
    recommendation: 'Publish a CAA record naming your certificate authority.',
    fixes: { dns: '@  CAA  0 issue "letsencrypt.org"' },
    verify: ['Re-run the DNS & email security module.'],
  },
  'subdomain-takeover': {
    category: 'dns', severity: 'high', ref: 'CWE-672', title: 'Subdomain points to a deleted service', affected: 'DNS CNAME record',
    detail: 'The DNS record still leads to a hosting service name that no longer exists. If someone else registers that name, they control what visitors of your subdomain see.',
    recommendation: 'Delete the DNS record, or create the service again if you still need it.',
    fixes: {}, verify: ['Confirm the DNS record is gone, then re-run the Subdomain discovery module.'],
  },
  'subdomain-nonprod': {
    category: 'dns', severity: 'low', ref: 'CWE-200', title: 'Test or admin hosts are publicly listed', affected: 'Certificate transparency logs',
    detail: 'Public certificate logs reveal host names that look like test or admin systems. These are often less protected than the main site.',
    recommendation: 'Check that each one still needs to exist and is behind a login or VPN.',
    fixes: {}, verify: ['Open each listed host from outside your network and confirm access is restricted.'],
  },
  // ── Software ───────────────────────────────────────────────
  'version-leak': {
    category: 'software', severity: 'low', ref: 'CWE-200', title: 'Server reveals software versions', affected: 'Server / X-Powered-By header',
    detail: 'Exact version numbers help attackers look up known weaknesses.',
    recommendation: 'Hide version numbers in response headers.',
    fixes: { nginx: 'server_tokens off;', apache: 'ServerTokens Prod', express: "app.disable('x-powered-by');", php: 'expose_php = Off' },
    verify: ['Re-run the Technology & known issues module.'],
  },
  'known-vuln': {
    category: 'software', severity: 'medium', ref: 'CWE-1395', title: 'Outdated software', affected: 'Detected software',
    detail: 'The detected version has publicly known security problems.',
    recommendation: 'Update to the latest supported version.',
    fixes: {}, verify: ['Re-run the Technology & known issues module and confirm the new version is detected.'],
  },
  // ── Exposure (verified owners only) ────────────────────────
  'exp-env': {
    category: 'exposure', severity: 'critical', ref: 'CWE-538', title: 'Environment file is public', affected: '/.env',
    detail: 'This file usually holds database passwords and API keys. Anyone can download it.',
    recommendation: 'Block access now, then replace every secret in the file. Assume they have been copied.',
    fixes: denyNginx('/\\.env'),
    verify: ['Open /.env and confirm it returns 404.', 'Confirm the old secrets no longer work.'],
  },
  'exp-git': {
    category: 'exposure', severity: 'critical', ref: 'CWE-527', title: 'Git repository is public', affected: '/.git/',
    detail: 'The full source code and its history can be rebuilt from this folder, including secrets that were deleted later.',
    recommendation: 'Block the folder and stop deploying it. Replace any secret that was ever committed.',
    fixes: denyNginx('/\\.git'),
    verify: ['Open /.git/HEAD and confirm it returns 404.'],
  },
  'exp-backup': {
    category: 'exposure', severity: 'high', ref: 'CWE-530', title: 'Backup file is public', affected: 'Backup file',
    detail: 'Backups often contain a full copy of the database or source code.',
    recommendation: 'Move backups outside the web folder.',
    fixes: denyNginx('\\.(sql|bak|zip|tar\\.gz)$'),
    verify: ['Open the address and confirm it returns 404.'],
  },
  'exp-config': {
    category: 'exposure', severity: 'critical', ref: 'CWE-538', title: 'Configuration file is public', affected: 'Configuration file',
    detail: 'Configuration files show how the system is built and often contain passwords.',
    recommendation: 'Block access now, then replace every password in the file.',
    fixes: denyNginx('(docker-compose\\.yml|\\.bak|/actuator)'),
    verify: ['Open the address and confirm it returns 404.'],
  },
  'exp-log': {
    category: 'exposure', severity: 'medium', ref: 'CWE-532', title: 'Error log is public', affected: 'Log file',
    detail: 'Error logs show file paths, plugin names and sometimes personal data.',
    recommendation: 'Turn off logging to a public folder and delete the file.',
    fixes: { php: "define('WP_DEBUG_LOG', false);" }, verify: ['Open the address and confirm it returns 404.'],
  },
  'exp-listing': {
    category: 'exposure', severity: 'low', ref: 'CWE-548', title: 'Folder listing file is public', affected: '/.DS_Store',
    detail: 'This file lists names of other files in the folder, including ones that are not linked anywhere.',
    recommendation: 'Delete the file and exclude it from deployment.',
    fixes: { shell: "find . -name '.DS_Store' -delete" }, verify: ['Open /.DS_Store and confirm it returns 404.'],
  },
  // ── Page code ──────────────────────────────────────────────
  'secret-exposed': {
    category: 'exposure', severity: 'critical', ref: 'CWE-798', title: 'Secret key in public code', affected: 'Page source',
    detail: 'Everything sent to the browser can be read by every visitor, so this key must be treated as stolen.',
    recommendation: 'Revoke the key now, create a new one, and use it only on the server.',
    fixes: {}, verify: ['Confirm the old key no longer works.', 'Re-run the Page code & secrets module.'],
  },
  'key-unrestricted': {
    category: 'exposure', severity: 'low', ref: 'CWE-798', title: 'Google API key: check its restrictions', affected: 'Page source',
    detail: 'Google keys for maps and similar services are meant to be public, but without restrictions anyone can use them at your cost.',
    recommendation: 'In the Google Cloud console, limit the key to your own website and to the APIs you use.',
    fixes: {}, verify: ['Try the key from another website and confirm it is refused.'],
  },
  'sourcemap-public': {
    category: 'exposure', severity: 'low', ref: 'CWE-540', title: 'Original source code can be downloaded', affected: 'Source map file',
    detail: 'A source map turns the compressed script back into the original code, including comments and internal names.',
    recommendation: 'Do not publish source maps, or upload them only to your error-tracking service.',
    fixes: denyNginx('\\.map$'), verify: ['Open the .map address and confirm it returns 404.'],
  },
  'form-insecure': {
    category: 'tls', severity: 'high', ref: 'CWE-319', title: 'Form sends data without encryption', affected: 'Home page form',
    detail: 'What visitors type into this form can be read by anyone on the same network.',
    recommendation: 'Serve the page and the form address over HTTPS.',
    fixes: { html: '<form action="https://yourdomain.com/login" method="post">' }, verify: ['Submit the form and confirm the address starts with https://.'],
  },
  'exp-phpinfo': {
    category: 'exposure', severity: 'medium', ref: 'CWE-200', title: 'PHP information page is public', affected: '/phpinfo.php',
    detail: 'The page lists software versions, file paths and settings that help an attacker.',
    recommendation: 'Delete the file from the server.',
    fixes: { shell: 'rm phpinfo.php' }, verify: ['Open /phpinfo.php and confirm it returns 404.'],
  },
  'exp-status': {
    category: 'exposure', severity: 'medium', ref: 'CWE-200', title: 'Server status page is public', affected: '/server-status',
    detail: 'The page shows live requests, including visitor addresses and private page names.',
    recommendation: 'Allow it only from the local machine.',
    fixes: { apache: '<Location "/server-status">\n  Require local\n</Location>' },
    verify: ['Open /server-status and confirm it returns 403 or 404.'],
  },
};

export const CATEGORIES = {
  tls: 'Encryption', headers: 'Browser protection', dns: 'Email & DNS', software: 'Software', exposure: 'Exposure',
};
const ORDER = ['critical', 'high', 'medium', 'low', 'info'];

/** Turns { rule, evidence, key?, …overrides } into the finding stored and shown. */
export function buildFinding({ rule, key, evidence, module, ...override }) {
  const { category, severity, ref, title, affected, detail, recommendation, fixes, verify, vulnerabilities } = { ...RULES[rule], ...override };
  return {
    id: key ? `${rule}:${key}` : rule,
    module, category: CATEGORIES[category], severity, reference: ref, title, affected, detail, evidence, recommendation, fixes,
    verifySteps: verify, ...(vulnerabilities && { vulnerabilities }),
  };
}

/** OWASP Top 10:2025 and the category each rule belongs to. */
const OWASP = {
  A01: 'Broken Access Control', A02: 'Security Misconfiguration', A03: 'Software Supply Chain Failures', A04: 'Cryptographic Failures',
  A05: 'Injection', A06: 'Insecure Design', A07: 'Authentication Failures', A08: 'Software or Data Integrity Failures',
  A09: 'Security Logging and Alerting Failures', A10: 'Mishandling of Exceptional Conditions',
};
const OWASP_RULES = {
  A01: ['exp-env', 'exp-git', 'exp-backup', 'exp-config', 'exp-log', 'exp-listing', 'sourcemap-public'],
  A03: ['known-vuln'],
  A04: ['tls-none', 'tls-expired', 'tls-expiring', 'tls-untrusted', 'tls-weak-key', 'tls-legacy', 'http-no-redirect', 'hsts-missing', 'hsts-short', 'mixed-content', 'form-insecure', 'mta-sts-missing'],
  A07: ['secret-exposed', 'key-unrestricted', 'spf-missing', 'spf-weak', 'spf-lookups', 'dmarc-missing', 'dmarc-none'],
  A08: ['sri-missing'],
};
const owaspOf = (rule) => Object.keys(OWASP_RULES).find((id) => OWASP_RULES[id].includes(rule)) ?? 'A02';

/**
 * What this scan says about each OWASP category. An outside scan cannot judge
 * every category; those are reported as "manual" instead of being passed.
 */
export function owaspCoverage(findings, categories) {
  const tested = new Set(categories.map((c) => c.name));
  return Object.entries(OWASP).map(([id, name]) => {
    const count = findings.filter((f) => owaspOf(f.id.split(':')[0]) === id).length;
    const checked = Object.entries(RULES).some(([rule, r]) => owaspOf(rule) === id && tested.has(CATEGORIES[r.category]));
    return { id, name, findings: count, status: count ? 'issues' : checked ? 'clear' : 'manual' };
  });
}

export const bySeverity = (a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity);

const WEIGHT = { critical: 35, high: 18, medium: 7, low: 3, info: 0 };

/**
 * Score = 100 minus the weight of each finding. One category can cost at most 45
 * points, and any critical finding caps the total at 49 (grade F).
 */
export function scoreFindings(findings, categoriesTested) {
  const loss = {};
  for (const f of findings) loss[f.category] = Math.min(45, (loss[f.category] ?? 0) + WEIGHT[f.severity]);
  let score = Math.max(0, 100 - Object.values(loss).reduce((a, b) => a + b, 0));
  if (findings.some((f) => f.severity === 'critical')) score = Math.min(score, 49);
  const grade = score >= 97 ? 'A+' : score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F';
  const categories = Object.entries(CATEGORIES)
    .filter(([id]) => categoriesTested.has(id))
    .map(([, name]) => ({ name, score: Math.round(100 - ((loss[name] ?? 0) / 45) * 100) }));
  return { score, grade, categories };
}
