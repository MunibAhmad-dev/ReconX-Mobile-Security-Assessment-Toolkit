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
  'hsts-subdomains': {
    category: 'headers', severity: 'info', ref: 'CWE-319', title: "HTTPS is not enforced on subdomains", affected: "Strict-Transport-Security header",
    detail: "The header protects this host only. Subdomains can still be opened without encryption.",
    recommendation: "Add includeSubDomains after checking that every subdomain supports HTTPS.",
    fixes: header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains'),
    verify: ["Check that the header contains includeSubDomains.", 'Re-run the Security headers module.'],
  },
  'csp-base': {
    category: 'headers', severity: 'info', ref: 'CWE-693', title: "Content-Security-Policy does not restrict base-uri", affected: "Content-Security-Policy header",
    detail: "A policy without base-uri lets injected code change where relative links and scripts are loaded from.",
    recommendation: "Add base-uri 'self' to the policy.",
    fixes: header('Content-Security-Policy', CSP),
    verify: ["Check that the policy contains base-uri.", 'Re-run the Security headers module.'],
  },
  'coop-missing': {
    category: 'headers', severity: 'info', ref: 'CWE-693', title: "Missing Cross-Origin-Opener-Policy", affected: "Cross-Origin-Opener-Policy header",
    detail: "Pages from other sites that open this one in a new window keep a connection to it.",
    recommendation: "Send same-origin, or same-origin-allow-popups if you use sign-in windows of other services.",
    fixes: header('Cross-Origin-Opener-Policy', 'same-origin'),
    verify: ["Check that the header is returned.", 'Re-run the Security headers module.'],
  },
  'referrer-unsafe': {
    category: 'headers', severity: 'low', ref: 'CWE-200', title: "Full addresses are sent to other sites", affected: "Referrer-Policy header",
    detail: "The policy unsafe-url sends the complete address of your pages, including anything after the question mark, to every linked site.",
    recommendation: "Use strict-origin-when-cross-origin.",
    fixes: header('Referrer-Policy', 'strict-origin-when-cross-origin'),
    verify: ["Check the new header value.", 'Re-run the Security headers module.'],
  },
  'xss-filter-old': {
    category: 'headers', severity: 'info', ref: 'CWE-693', title: "Outdated X-XSS-Protection header", affected: "X-XSS-Protection header",
    detail: "Browsers removed this filter because it could itself be misused. It gives no protection today.",
    recommendation: "Remove the header, or set it to 0, and rely on a Content-Security-Policy.",
    fixes: header('X-XSS-Protection', '0'),
    verify: ["Check that the header is gone or set to 0.", 'Re-run the Security headers module.'],
  },
  'cookie-cached': {
    category: 'headers', severity: 'medium', ref: 'CWE-524', title: "Personal page may be stored by shared caches", affected: "Cache-Control header",
    detail: "The page sets a cookie and also allows public caches to store it. One visitor could receive the page or session of another.",
    recommendation: "Send Cache-Control: private, no-store on pages that set cookies.",
    fixes: header('Cache-Control', 'private, no-store'),
    verify: ["Check the Cache-Control header of the page.", 'Re-run the Security headers module.'],
  },
  'debug-header': {
    category: 'headers', severity: 'medium', ref: 'CWE-489', title: "Debug mode is visible in the headers", affected: "X-Debug-Token header",
    detail: "The framework sends debugging information to every visitor. The linked debug pages can show settings and past requests.",
    recommendation: "Turn off debug mode on the public server.",
    fixes: { shell: 'APP_ENV=prod APP_DEBUG=0' },
    verify: ["Check that no X-Debug header is returned.", 'Re-run the Security headers module.'],
  },
  'ns-single': {
    category: 'dns', severity: 'low', ref: 'CWE-1391', title: "Only one name server", affected: "DNS NS record",
    detail: "If this one server fails, the website and email of the domain cannot be reached.",
    recommendation: "Use at least two name servers on different networks.",
    fixes: { dns: 'example.com. NS ns1.provider.com.\nexample.com. NS ns2.provider.com.' },
    verify: ["Look up the NS records again.", 'Re-run the DNS & email security module.'],
  },
  'spf-multiple': {
    category: 'dns', severity: 'medium', ref: 'CWE-290', title: "More than one SPF record", affected: "DNS TXT record",
    detail: "Mail servers treat several SPF records as an error, so none of them protects the domain.",
    recommendation: "Merge all senders into one record.",
    fixes: { dns: 'v=spf1 include:_spf.first.com include:_spf.second.com -all' },
    verify: ["Check that only one v=spf1 record is left.", 'Re-run the DNS & email security module.'],
  },
  'spf-ptr': {
    category: 'dns', severity: 'info', ref: 'CWE-290', title: "SPF record uses the retired ptr rule", affected: "DNS TXT record",
    detail: "The SPF standard says that ptr should no longer be used. It is slow and some mail servers ignore it.",
    recommendation: "Replace ptr with ip4, ip6 or include.",
    fixes: { dns: 'v=spf1 ip4:203.0.113.10 -all' },
    verify: ["Check that the record has no ptr.", 'Re-run the DNS & email security module.'],
  },
  'dmarc-partial': {
    category: 'dns', severity: 'low', ref: 'CWE-290', title: "DMARC covers only part of the email", affected: "_dmarc DNS record",
    detail: "With pct below 100, some forged messages are still delivered.",
    recommendation: "Remove pct, or set it to 100.",
    fixes: { dns: '_dmarc TXT "v=DMARC1; p=reject; rua=mailto:dmarc@example.com"' },
    verify: ["Look up the _dmarc record again.", 'Re-run the DNS & email security module.'],
  },
  'dmarc-subdomains': {
    category: 'dns', severity: 'low', ref: 'CWE-290', title: "DMARC does not protect subdomains", affected: "_dmarc DNS record",
    detail: "The policy for subdomains is none, so messages from invented subdomains are still delivered.",
    recommendation: "Remove sp=none, or set it to quarantine or reject.",
    fixes: { dns: '_dmarc TXT "v=DMARC1; p=reject; sp=reject"' },
    verify: ["Look up the _dmarc record again.", 'Re-run the DNS & email security module.'],
  },
  'dmarc-no-reports': {
    category: 'dns', severity: 'info', ref: 'CWE-778', title: "DMARC reports are not collected", affected: "_dmarc DNS record",
    detail: "Without a report address you cannot see who sends email in your name.",
    recommendation: "Add rua with an address that you read.",
    fixes: { dns: '_dmarc TXT "v=DMARC1; p=reject; rua=mailto:dmarc@example.com"' },
    verify: ["Look up the _dmarc record again.", 'Re-run the DNS & email security module.'],
  },
  'tlsrpt-missing': {
    category: 'dns', severity: 'info', ref: 'CWE-778', title: "Failed email encryption is not reported", affected: "_smtp._tls DNS record",
    detail: "Without this record you do not learn when other servers cannot send you encrypted email.",
    recommendation: "Publish a TLS reporting record.",
    fixes: { dns: '_smtp._tls TXT "v=TLSRPTv1; rua=mailto:tls@example.com"' },
    verify: ["Look up the _smtp._tls record again.", 'Re-run the DNS & email security module.'],
  },
  'securitytxt-missing': {
    category: 'dns', severity: 'info', ref: 'CWE-1059', title: "No security contact is published", affected: "/.well-known/security.txt",
    detail: "People who find a problem on the site do not know whom to tell.",
    recommendation: "Publish a security.txt file with a contact and an expiry date.",
    fixes: { text: 'Contact: mailto:security@example.com\nExpires: 2027-12-31T23:59:00Z' },
    verify: ["Open /.well-known/security.txt.", 'Re-run the DNS & email security module.'],
  },
  'securitytxt-expired': {
    category: 'dns', severity: 'low', ref: 'CWE-1059', title: "The security contact file has expired", affected: "/.well-known/security.txt",
    detail: "The date in the file has passed, so readers cannot trust the contact in it.",
    recommendation: "Check the contact and set a new expiry date.",
    fixes: { text: 'Expires: 2027-12-31T23:59:00Z' },
    verify: ["Check the date in /.well-known/security.txt.", 'Re-run the DNS & email security module.'],
  },
  'tls-name': {
    category: 'tls', severity: 'high', ref: 'CWE-297', title: "TLS certificate belongs to another name", affected: "TLS certificate",
    detail: "Browsers show a full-page warning because the certificate was not issued for this address.",
    recommendation: "Issue a certificate that contains this host name.",
    fixes: { shell: 'sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com' },
    verify: ["Open the site and check that there is no warning.", 'Re-run the TLS certificate module.'],
  },
  'tls-old-signature': {
    category: 'tls', severity: 'high', ref: 'CWE-328', title: "TLS certificate uses an outdated signature", affected: "TLS certificate",
    detail: "SHA-1 and MD5 signatures can be forged. Browsers no longer accept them.",
    recommendation: "Issue a new certificate. Every current authority uses SHA-256 or better.",
    fixes: { shell: 'sudo certbot renew --force-renewal' },
    verify: ["Check the signature in the certificate viewer.", 'Re-run the TLS certificate module.'],
  },
  'tls-no-forward-secrecy': {
    category: 'tls', severity: 'low', ref: 'CWE-326', title: "Recorded traffic can be decrypted later", affected: "TLS configuration",
    detail: "The chosen cipher has no forward secrecy. If the server key is ever stolen, old recordings can be read.",
    recommendation: "Prefer ECDHE ciphers, or allow only TLS 1.3.",
    fixes: { nginx: 'ssl_protocols TLSv1.2 TLSv1.3;\nssl_ciphers ECDHE+AESGCM:ECDHE+CHACHA20;' },
    verify: ["Check that the cipher name starts with ECDHE or TLS_.", 'Re-run the TLS certificate module.'],
  },
  'tls-no-13': {
    category: 'tls', severity: 'info', ref: 'CWE-326', title: "TLS 1.3 is not supported", affected: "TLS configuration",
    detail: "TLS 1.3 is faster and leaves out all old, weak options.",
    recommendation: "Turn on TLS 1.3 next to TLS 1.2.",
    fixes: { nginx: 'ssl_protocols TLSv1.2 TLSv1.3;' },
    verify: ["Check that the protocol is TLSv1.3.", 'Re-run the TLS certificate module.'],
  },
  'password-in-url': {
    category: 'exposure', severity: 'medium', ref: 'CWE-598', title: "Password form puts the password in the address", affected: "Page form",
    detail: "The form uses the GET method, so the password ends up in the browser history and in server logs.",
    recommendation: "Send the form with method=\"post\".",
    fixes: { html: '<form method="post" action="/login">' },
    verify: ["Submit the form and check that the address contains no password.", 'Re-run the Page code & secrets module.'],
  },
  'internal-address': {
    category: 'exposure', severity: 'low', ref: 'CWE-200', title: "Internal address in public code", affected: "Page source",
    detail: "The code names a private network address. It reveals how the internal network is built, and the link does not work for visitors.",
    recommendation: "Replace it with a public address, or remove it from the public code.",
    fixes: { text: 'Use a setting that is filled in when the site is built.' },
    verify: ["Search the public code for the listed address.", 'Re-run the Page code & secrets module.'],
  },
  'debug-mode': {
    category: 'exposure', severity: 'high', ref: 'CWE-489', title: "Framework debug mode is on", affected: "Page",
    detail: "Debug pages show source code, settings and sometimes passwords to every visitor.",
    recommendation: "Turn off debug mode on the public server.",
    fixes: { django: 'DEBUG = False', laravel: 'APP_DEBUG=false' },
    verify: ["Open a page that does not exist and check that a plain error page appears.", 'Re-run the All pages module.'],
  },
  'exp-key': {
    category: 'exposure', severity: 'critical', ref: 'CWE-538', title: "Private key or login file is public", affected: "Key file",
    detail: "Anyone can download this file and may use it to sign in to your systems.",
    recommendation: "Remove the file, then replace every key and password in it. Assume it was already copied.",
    fixes: denyNginx('/(\\.ssh|\\.aws|\\.npmrc|\\.htpasswd|id_rsa)'),
    verify: ["Open the address and check for 403 or 404.", 'Re-run the Exposed files module.'],
  },
  'exp-tool': {
    category: 'exposure', severity: 'high', ref: 'CWE-489', title: "Administration tool is public", affected: "Tool",
    detail: "A database or debugging tool can be opened by anyone. These tools are a favourite target of attackers.",
    recommendation: "Remove the tool from the public server, or allow it only from your own network.",
    fixes: { nginx: 'location = /adminer.php { allow 203.0.113.10; deny all; }' },
    verify: ["Open the address and check for 403 or 404.", 'Re-run the Exposed files module.'],
  },
  'api-open-writes': {
    category: 'exposure', severity: 'info', ref: 'CWE-306', title: "Write endpoints are documented without sign-in", affected: "API description",
    detail: "According to the API description, these addresses can change data without signing in. ReconX did not call them.",
    recommendation: "Check them by hand. If they need sign-in, say so in the API description.",
    fixes: { json: '"security": [{ "login": [] }]' },
    verify: ["Read the API description again.", 'Re-run the API endpoints module.'],
  },
  'api-no-auth': {
    category: 'exposure', severity: 'high', ref: 'CWE-306', title: 'API answers without sign-in', affected: 'API',
    detail: 'The API description says that these addresses need sign-in, but they gave a normal answer to a visitor who was not signed in. Private data may be readable by anyone.',
    recommendation: 'Check the login on the server for every one of these addresses, before any data is read. If an address is meant to be public, say so in the API description.',
    fixes: { express: "app.use('/api', requireLogin); // before the routes" },
    verify: ['Open a listed address in a private window: it must answer 401 or 403.', 'Re-run the API endpoints module.'],
  },
  'api-errors': {
    category: 'exposure', severity: 'medium', ref: 'CWE-209', title: 'API shows internal error messages', affected: 'API',
    detail: 'Error messages written for developers reveal file paths, software and database details.',
    recommendation: 'Answer with a short, general message and write the details to a log on the server.',
    fixes: { express: "app.use((err, req, res, next) => {\n  console.error(err);\n  res.status(500).json({ error: 'Something went wrong' });\n});" },
    verify: ['Call the listed addresses and check that no technical details appear.', 'Re-run the API endpoints module.'],
  },
  'api-server-error': {
    category: 'exposure', severity: 'low', ref: 'CWE-755', title: 'API answers with a server error', affected: 'API',
    detail: 'These documented addresses fail on the server when they are called as described.',
    recommendation: 'Look up the errors in the server log and fix the cause.',
    fixes: { shell: 'sudo journalctl -u your-api -n 100' },
    verify: ['Call the listed addresses and check that they work.', 'Re-run the API endpoints module.'],
  },
  'page-errors': {
    category: 'exposure', severity: 'medium', ref: 'CWE-209', title: 'Pages show internal error messages', affected: 'Page',
    detail: 'Error messages written for developers reveal file paths, software and database details. They help an attacker and confuse visitors.',
    recommendation: 'Show visitors a short, general error page and write the details to a log on the server.',
    fixes: { php: 'display_errors = Off\nlog_errors = On', express: "app.use((err, req, res, next) => {\n  console.error(err);\n  res.status(500).send('Something went wrong');\n});" },
    verify: ['Open the listed pages and check that no technical details appear.', 'Re-run the All pages module.'],
  },
  'page-server-error': {
    category: 'exposure', severity: 'low', ref: 'CWE-755', title: 'Pages answer with a server error', affected: 'Page',
    detail: 'These pages are linked on the site but fail on the server. Unhandled errors can hide a bug that others may use.',
    recommendation: 'Look up the errors in the server log, fix the cause, and remove links to pages that no longer exist.',
    fixes: { shell: 'sudo tail -n 100 /var/log/nginx/error.log' },
    verify: ['Open the listed pages and check that they load.', 'Re-run the All pages module.'],
  },
  'page-listing': {
    category: 'exposure', severity: 'medium', ref: 'CWE-548', title: 'Folder contents are listed publicly', affected: 'Folder',
    detail: 'The server shows a list of all files in the folder. Visitors can find files that were never meant to be seen.',
    recommendation: 'Turn off directory listing.',
    fixes: { nginx: 'autoindex off;', apache: 'Options -Indexes' },
    verify: ['Open the folder and check that the file list is gone.', 'Re-run the All pages module.'],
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
  // ── Active injection & attack findings ─────────────────────
  'sqli-reflected': {
    category: 'injection', severity: 'critical', ref: 'CWE-89', title: 'SQL injection', affected: 'Query parameter',
    detail: 'A query parameter is inserted into a SQL statement without proper escaping. An attacker can read, change or delete any database record.',
    recommendation: 'Use parameterised queries or a prepared statement — never concatenate input into SQL.',
    fixes: {
      node: "db.query('SELECT * FROM users WHERE id = ?', [req.query.id])",
      python: "cursor.execute('SELECT * FROM users WHERE id = %s', (request.args['id'],))",
    },
    verify: ['Send a single-quote to the parameter and confirm no database error appears.', 'Re-run the active attacks module.'],
  },
  'xss-reflected': {
    category: 'injection', severity: 'high', ref: 'CWE-79', title: 'Reflected cross-site scripting (XSS)', affected: 'Query parameter',
    detail: 'The server echoes a parameter value into the HTML response without encoding it. An attacker can craft a link that runs a script in the victim\'s browser.',
    recommendation: 'HTML-encode all output. Use a template engine that escapes by default.',
    fixes: {
      node: 'const he = require("he"); res.send(he.encode(userInput));',
      php: 'echo htmlspecialchars($input, ENT_QUOTES | ENT_HTML5, "UTF-8");',
    },
    verify: ['Send <b>test</b> to the parameter and confirm it appears as literal text, not bold.', 'Re-run the active attacks module.'],
  },
  'path-traversal': {
    category: 'injection', severity: 'critical', ref: 'CWE-22', title: 'Path traversal — arbitrary file read', affected: 'Query parameter',
    detail: 'A filename parameter is not normalised before being used. An attacker can read files outside the web root, including /etc/passwd and application secrets.',
    recommendation: 'Resolve the path and confirm it starts with the allowed base directory before reading.',
    fixes: {
      node: "const safe = path.resolve(BASE, name);\nif (!safe.startsWith(BASE)) return res.status(400).end();",
    },
    verify: ['Send ../../etc/passwd to the parameter and confirm it returns a 400 or a fixed error page.', 'Re-run the active attacks module.'],
  },
  'open-redirect': {
    category: 'injection', severity: 'medium', ref: 'CWE-601', title: 'Open redirect', affected: 'Redirect parameter',
    detail: 'The application redirects the user to a URL taken from a parameter without checking it. Attackers use this to send victims to phishing pages while they trust the original site.',
    recommendation: 'Only redirect to relative paths, or compare the target host to a strict allowlist.',
    fixes: { node: "const url = new URL(req.query.next, req.headers.origin);\nif (url.origin !== MY_ORIGIN) return res.status(400).end();" },
    verify: ['Supply https://evil.example as the redirect parameter and confirm you stay on the original domain.', 'Re-run the active attacks module.'],
  },
  'jwt-alg-none': {
    category: 'auth', severity: 'critical', ref: 'CWE-347', title: 'JWT algorithm confusion — alg:none accepted', affected: 'Authorization header',
    detail: 'The server accepted a JWT whose header declares alg:none and has no signature. Any user can forge a token with any claims, including admin privileges.',
    recommendation: 'Hard-code the expected algorithm in the verification call; never read it from the token header.',
    fixes: {
      node: "jwt.verify(token, SECRET, { algorithms: ['HS256'] });",
      python: "jwt.decode(token, SECRET, algorithms=['HS256'])",
    },
    verify: ['Confirm the endpoint returns 401 when given an unsigned alg:none token.', 'Re-run the active attacks module.'],
  },
  'jwt-weak-alg': {
    category: 'auth', severity: 'medium', ref: 'CWE-327', title: 'JWT uses HMAC — secret may be brute-forced', affected: 'Set-Cookie header',
    detail: 'HMAC-signed JWTs (HS256/384/512) use the same secret for signing and verification. If the secret is weak, it can be found offline using wordlists.',
    recommendation: 'Switch to RS256 or ES256 (asymmetric) so the signing key is never shared with clients.',
    fixes: { node: "jwt.sign(payload, privateKey, { algorithm: 'RS256' });" },
    verify: ['Check the JWT header alg claim and confirm an asymmetric algorithm is used.'],
  },
  'integer-overflow': {
    category: 'injection', severity: 'medium', ref: 'CWE-190', title: 'Integer overflow causes HTTP 500', affected: 'Query parameter',
    detail: 'The server returns a 500 error when given a 64-bit integer boundary value (2^63). This suggests the value is passed to a fixed-width integer type without range checking, causing an overflow that crashes the handler.',
    recommendation: 'Validate numeric parameters before use: check they fall within the allowed range and return 400 for values outside it.',
    fixes: {
      node: "const v = Number(req.query.amount);\nif (!Number.isSafeInteger(v) || v < 0 || v > 1e12) return res.status(400).json({ error: 'Invalid amount' });",
    },
    verify: ['Send 9223372036854775808 to the parameter and confirm a 400, not 500, is returned.', 'Re-run the active attacks module.'],
  },
  'http-trace': {
    category: 'headers', severity: 'low', ref: 'CWE-16', title: 'HTTP TRACE method is enabled', affected: 'HTTP methods',
    detail: 'TRACE echoes the full request back to the browser. Combined with XSS it can expose session cookies set with HttpOnly.',
    recommendation: 'Disable the TRACE method on the web server.',
    fixes: { apache: 'TraceEnable Off', nginx: 'if ($request_method = TRACE) { return 405; }' },
    verify: ['Send a TRACE request and confirm the server returns 405.', 'Re-run the active attacks module.'],
  },
  'http-methods-exposed': {
    category: 'headers', severity: 'low', ref: 'CWE-650', title: 'Dangerous HTTP methods advertised', affected: 'Allow header',
    detail: 'OPTIONS reveals that DELETE, PUT or PATCH are supported. If not properly protected these could allow data to be changed without authentication.',
    recommendation: 'Remove or protect dangerous methods, and verify each requires authentication.',
    fixes: { nginx: 'limit_except GET POST { deny all; }' },
    verify: ['Try a DELETE or PUT request without credentials and confirm a 401 or 403 is returned.', 'Re-run the active attacks module.'],
  },
  'idor-sequential': {
    category: 'auth', severity: 'high', ref: 'CWE-639', title: 'IDOR — object IDs are sequential and unauthenticated', affected: 'API endpoint',
    detail: 'The endpoint returns data for sequential numeric IDs without requiring authentication. An attacker can iterate IDs to harvest every record.',
    recommendation: 'Require authentication on every data endpoint. Use random UUIDs instead of sequential integers for resource IDs.',
    fixes: { express: "router.get('/api/users/:id', authenticate, async (req, res) => { ... });" },
    verify: ['Confirm the endpoint returns 401 or 403 when no token is provided.', 'Re-run the active attacks module.'],
  },
  // ── Advanced attack findings (Pro) ─────────────────────────
  'nosql-injection': {
    category: 'injection', severity: 'critical', ref: 'CWE-943', title: 'NoSQL injection', affected: 'Request body / query parameter',
    detail: 'MongoDB operator payloads ($ne, $gt, $regex) were accepted and altered query behaviour. An attacker can bypass authentication, extract all records, or perform regex DoS.',
    recommendation: 'Validate that every user-supplied field is a plain scalar before passing it to the database. Use schema validation (e.g. Joi, Zod) and reject objects.',
    fixes: { node: "if (typeof req.body.email !== 'string') return res.status(400).end();" },
    verify: ['Send {"email": {"$ne": null}} and confirm it returns 401, not 200.', 'Re-run the advanced attacks module.'],
  },
  'ssti': {
    category: 'injection', severity: 'critical', ref: 'CWE-1336', title: 'Server-side template injection (SSTI)', affected: 'Query parameter',
    detail: 'The server evaluated a template expression (e.g. {{7*7}} → 49) from user input. Full SSTI leads to remote code execution.',
    recommendation: 'Never pass user input directly into a template engine. Render only fixed templates; pass user data as context variables.',
    fixes: { jinja2: "return render_template('page.html', name=name)  # not render_template_string(input)" },
    verify: ['Send {{7*7}} to the parameter and confirm 49 does not appear in the response.', 'Re-run the advanced attacks module.'],
  },
  'xxe': {
    category: 'injection', severity: 'critical', ref: 'CWE-611', title: 'XML external entity (XXE) injection', affected: 'XML endpoint',
    detail: 'The XML parser resolved an external entity and included the target file in the response. An attacker can read any server-readable file or perform SSRF.',
    recommendation: 'Disable external entity processing in the XML parser.',
    fixes: {
      java: 'factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);',
      python: "from lxml import etree\nparser = etree.XMLParser(resolve_entities=False)",
    },
    verify: ['Send the XXE payload and confirm /etc/passwd is not returned.', 'Re-run the advanced attacks module.'],
  },
  'command-injection': {
    category: 'injection', severity: 'critical', ref: 'CWE-78', title: 'OS command injection', affected: 'Query parameter',
    detail: 'User input was passed to a shell command and the output appeared in the response. An attacker has full control of the server.',
    recommendation: 'Never pass user input to shell functions. Use language-native libraries instead of shelling out.',
    fixes: { node: "const { execFile } = require('child_process');\nexecFile('ping', ['-c', '1', sanitizedHost], ...);" },
    verify: ['Send a semicolon followed by a command and confirm no output appears.', 'Re-run the advanced attacks module.'],
  },
  'crlf-injection': {
    category: 'injection', severity: 'high', ref: 'CWE-93', title: 'CRLF injection (HTTP response splitting)', affected: 'Query parameter',
    detail: 'An injected \\r\\n sequence in a parameter was reflected in the HTTP response headers. An attacker can inject arbitrary headers, set cookies, or redirect users.',
    recommendation: 'Strip or encode CR and LF characters from any value placed in a response header.',
    fixes: { node: "const safe = value.replace(/[\\r\\n]/g, '');\nres.set('X-Custom', safe);" },
    verify: ['Send %0d%0aSet-Cookie:injected and confirm no injected cookie appears.', 'Re-run the advanced attacks module.'],
  },
  'host-header-injection': {
    category: 'injection', severity: 'high', ref: 'CWE-20', title: 'Host header injection', affected: 'Host / X-Forwarded-Host header',
    detail: 'The server reflects the Host or X-Forwarded-Host header value in its response or redirects. This enables cache poisoning, password-reset link hijacking, and phishing.',
    recommendation: 'Hardcode the application\'s own hostname; never use the Host header to build URLs.',
    fixes: { express: "const APP_HOST = process.env.APP_HOST; // never use req.headers.host in links" },
    verify: ['Send a request with Host: evil.example and confirm the response does not reflect it.'],
  },
  'ssrf': {
    category: 'injection', severity: 'critical', ref: 'CWE-918', title: 'Server-side request forgery (SSRF)', affected: 'URL parameter',
    detail: 'The server fetched a URL supplied by the user and returned the response. An attacker can reach internal services, cloud metadata endpoints, and private networks.',
    recommendation: 'Validate that the URL belongs to an explicit allowlist. Block requests to private IP ranges, loopback and cloud metadata addresses.',
    fixes: { node: "const allowed = new URL(input);\nif (!ALLOWLIST.includes(allowed.hostname)) throw new Error('Not allowed');" },
    verify: ['Supply https://169.254.169.254 as the URL parameter and confirm it returns 403 or 400.', 'Re-run the advanced attacks module.'],
  },
  'method-override': {
    category: 'auth', severity: 'high', ref: 'CWE-650', title: 'HTTP method override bypass', affected: 'X-HTTP-Method-Override header',
    detail: 'The server honoured a method override header, allowing a POST to act as a DELETE. Firewalls or middleware that only inspect the outer method can be bypassed.',
    recommendation: 'Ignore X-HTTP-Method-Override and X-Method-Override headers, or restrict them to authenticated admin clients.',
    fixes: { express: "// Remove any method-override middleware if not needed\n// app.use(methodOverride(...))" },
    verify: ['Send a POST with X-HTTP-Method-Override: DELETE and confirm the method override is not honoured.'],
  },
  'admin-panel-exposed': {
    category: 'auth', severity: 'high', ref: 'CWE-284', title: 'Admin panel accessible without authentication', affected: 'Admin path',
    detail: 'An administrative interface responded with 200 and contains admin controls without requiring login. Any visitor can access it.',
    recommendation: 'Require strong authentication before serving any admin interface. Consider IP allowlisting.',
    fixes: { nginx: 'location /admin {\n  allow 10.0.0.0/8;\n  deny all;\n  auth_basic "Admin";\n  auth_basic_user_file /etc/.htpasswd;\n}' },
    verify: ['Open the admin path in a private window (no session) and confirm you get a login prompt, not the dashboard.'],
  },
  'broken-function-auth': {
    category: 'auth', severity: 'high', ref: 'CWE-285', title: 'Admin API endpoints accessible without authentication', affected: 'Admin API path',
    detail: 'An administrative API endpoint returned data without a valid session. An attacker can read or modify privileged data without signing in.',
    recommendation: 'Apply authentication middleware to every route, including admin ones. Fail open to 401, not 200.',
    fixes: { express: "router.use('/api/admin', requireAdmin);" },
    verify: ['Call the admin endpoint with no Authorization header and confirm 401 or 403 is returned.', 'Re-run the advanced attacks module.'],
  },
  'mass-assignment': {
    category: 'auth', severity: 'high', ref: 'CWE-915', title: 'Mass assignment — privileged fields accepted', affected: 'Request body',
    detail: 'The API accepted and reflected privileged properties (admin: true, role: admin) from a user-supplied POST body. An attacker can self-promote without any special access.',
    recommendation: 'Use an explicit allowlist of fields that users may set. Never bind entire request bodies to model objects.',
    fixes: {
      node: "const { name, email } = req.body; // pick only allowed fields\nconst user = await User.create({ name, email });",
    },
    verify: ['POST with admin:true and confirm it is not reflected in the response or stored.', 'Re-run the advanced attacks module.'],
  },
  'username-enumeration': {
    category: 'auth', severity: 'medium', ref: 'CWE-204', title: 'Username enumeration via different responses', affected: 'Login endpoint',
    detail: 'The login endpoint returns different HTTP status codes or error messages for valid vs invalid usernames. An attacker can enumerate valid accounts.',
    recommendation: 'Return the same response (status and body) for both "user not found" and "wrong password".',
    fixes: { express: "res.status(401).json({ error: 'Invalid credentials' }); // same message always" },
    verify: ['Try a valid and invalid username with a wrong password and confirm responses are identical.'],
  },
  'default-credentials': {
    category: 'auth', severity: 'critical', ref: 'CWE-1392', title: 'Default credentials accepted', affected: 'Login endpoint',
    detail: 'The application accepted a commonly known default password (admin/admin, admin/password, etc.). Any attacker can sign in immediately.',
    recommendation: 'Force a password change on first login. Reject passwords that match a list of common defaults.',
    fixes: { node: "const BANNED = ['admin', 'password', '123456'];\nif (BANNED.includes(newPassword)) throw new Error('Too common');" },
    verify: ['Try the default credential and confirm the response is 401.', 'Re-run the advanced attacks module.'],
  },
  'jwks-exposed': {
    category: 'auth', severity: 'medium', ref: 'CWE-200', title: 'JWKS endpoint publicly accessible', affected: '/.well-known/jwks.json',
    detail: 'The public key set is reachable without authentication. Combined with an RS256→HS256 algorithm confusion weakness, it enables token forgery.',
    recommendation: 'Ensure JWT verification hard-codes the allowed algorithm (RS256). The JWKS endpoint itself can remain public — the risk is in the verification code.',
    fixes: { node: "jwt.verify(token, getPublicKey(), { algorithms: ['RS256'] });" },
    verify: ['Confirm the JWT verification code rejects tokens with alg:HS256 or alg:none.'],
  },
  'jwt-alg-confusion': {
    category: 'auth', severity: 'high', ref: 'CWE-347', title: 'JWT algorithm confusion (RS256 → HS256)', affected: 'Authorization endpoint',
    detail: 'The server leaks the expected algorithm in its error response. An attacker can use the exposed public key as an HMAC secret to forge RS256→HS256 tokens.',
    recommendation: 'Hard-code the expected algorithm and suppress algorithm details from error messages.',
    fixes: { node: "jwt.verify(token, PUBLIC_KEY, { algorithms: ['RS256'] });" },
    verify: ['Send an HS256-signed token and confirm the error message does not reveal the expected algorithm.'],
  },
  'graphql-introspection': {
    category: 'exposure', severity: 'medium', ref: 'CWE-200', title: 'GraphQL introspection enabled', affected: 'GraphQL endpoint',
    detail: 'The GraphQL __schema query is enabled in production. An attacker can map the full API: all types, queries, mutations and their arguments.',
    recommendation: 'Disable introspection in production. Most GraphQL servers have a one-line config option.',
    fixes: {
      apollo: "ApolloServer({ introspection: process.env.NODE_ENV !== 'production' })",
      graphene: "graphene.Schema(auto_camelcase=True, introspection=False)",
    },
    verify: ['Send {"query":"{ __schema { types { name } } }"} and confirm it returns an error.'],
  },
  'graphql-batching': {
    category: 'exposure', severity: 'medium', ref: 'CWE-770', title: 'GraphQL query batching enabled', affected: 'GraphQL endpoint',
    detail: 'The GraphQL endpoint accepts arrays of queries in one HTTP request. An attacker can send thousands of queries in a single request to amplify load or bypass rate limits.',
    recommendation: 'Disable query batching or limit batch size to 1–5 operations.',
    fixes: { apollo: "ApolloServer({ allowBatchedHttpRequests: false })" },
    verify: ['Send a JSON array of 100 identical queries and confirm the server rejects or limits it.'],
  },
  'parameter-pollution': {
    category: 'injection', severity: 'medium', ref: 'CWE-235', title: 'HTTP parameter pollution', affected: 'Query parameter',
    detail: 'Sending a parameter twice with different values changed the response. The last (or first) value took precedence, which may bypass filters, validators or access checks.',
    recommendation: 'Explicitly parse only the first or last occurrence of each parameter. Reject requests with duplicate parameters.',
    fixes: { express: "const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;" },
    verify: ['Send id=1&id=2 and confirm the application uses one value consistently.'],
  },
  'business-logic-value': {
    category: 'injection', severity: 'high', ref: 'CWE-840', title: 'Negative or zero values accepted in financial fields', affected: 'Request parameter / body',
    detail: 'The server accepted a negative amount, price or quantity without returning an error. This can be exploited to reverse charges, obtain items for free, or corrupt account balances.',
    recommendation: 'Validate that every financial/quantity field is a positive number within a reasonable range.',
    fixes: { node: "if (amount <= 0 || amount > MAX_AMOUNT) return res.status(400).json({ error: 'Invalid amount' });" },
    verify: ['Send amount: -100 and confirm the response is 400, not 200.', 'Re-run the advanced attacks module.'],
  },
  'insecure-deserialization': {
    category: 'injection', severity: 'critical', ref: 'CWE-502', title: 'Insecure deserialization', affected: 'API endpoint / Cookie',
    detail: 'The server deserializes user-supplied data. If the input is not validated before deserialization, an attacker can achieve remote code execution by crafting a malicious object.',
    recommendation: 'Never deserialize untrusted data. If unavoidable, sign and verify the data before deserialization.',
    fixes: { php: '// Never: unserialize($_COOKIE["session"])\n// Use: json_decode() or verify an HMAC signature first' },
    verify: ['Confirm the endpoint validates data before deserialization and rejects unexpected content types.'],
  },
  'verbose-errors': {
    category: 'exposure', severity: 'medium', ref: 'CWE-209', title: 'Verbose error messages expose internals', affected: 'API endpoint',
    detail: 'The server returned a full stack trace or framework error message. Stack traces leak file paths, library names and versions, helping an attacker build a targeted attack.',
    recommendation: 'Show generic error messages to clients. Log details server-side only.',
    fixes: {
      express: "app.use((err, req, res, next) => res.status(500).json({ error: 'Internal server error' }));",
      django: "DEBUG = False  # in production settings",
    },
    verify: ['Trigger an error and confirm the response contains no stack trace or internal path.', 'Re-run the advanced attacks module.'],
  },
  'api-version-bypass': {
    category: 'auth', severity: 'high', ref: 'CWE-285', title: 'Old API version bypasses access controls', affected: 'API versioned endpoint',
    detail: 'An older API version (v1) returned data that the current version (v2) restricts. Authentication or authorisation checks added in newer versions do not apply to old endpoints.',
    recommendation: 'Apply the same middleware and access controls to all API versions. Deprecate and remove old versions.',
    fixes: { express: "// Apply auth middleware before ALL version routers\napp.use('/api', authenticate);\napp.use('/api/v1', v1Router);\napp.use('/api/v2', v2Router);" },
    verify: ['Call the v1 endpoint without credentials and confirm it returns 401.', 'Re-run the advanced attacks module.'],
  },
  'prototype-pollution': {
    category: 'injection', severity: 'critical', ref: 'CWE-1321', title: 'Prototype pollution via JSON', affected: 'Request body',
    detail: 'The server merged user-supplied JSON into an object using a recursive merge, allowing __proto__ to be overwritten. This can override application-wide properties and escalate privileges.',
    recommendation: 'Use a safe merge library that ignores __proto__ and constructor keys, or validate input before merging.',
    fixes: { node: "const safeAssign = (target, src) => {\n  for (const k of Object.keys(src))\n    if (k !== '__proto__' && k !== 'constructor') target[k] = src[k];\n};" },
    verify: ['POST {"__proto__":{"admin":true}} and confirm admin is not reflected in subsequent responses.', 'Re-run the advanced attacks module.'],
  },
  'jwt-expiry-ignored': {
    category: 'auth', severity: 'high', ref: 'CWE-613', title: 'JWT expiry (exp) is not enforced', affected: 'Authorization header',
    detail: 'The server accepted a JWT with an expiry timestamp in the year 2000. Tokens never actually expire, which means stolen tokens remain valid indefinitely.',
    recommendation: 'Always pass the clockTolerance option and reject tokens whose exp is in the past.',
    fixes: { node: "jwt.verify(token, SECRET, { algorithms: ['HS256'], clockTolerance: 30 });" },
    verify: ['Send a token with exp:946684801 (year 2000) and confirm the response is 401.', 'Re-run the advanced attacks module.'],
  },
  'directory-listing': {
    category: 'exposure', severity: 'medium', ref: 'CWE-548', title: 'Directory listing is enabled', affected: 'File path',
    detail: 'The web server lists the contents of a directory. An attacker can browse uploaded files, backups or configuration files directly.',
    recommendation: 'Disable directory listing in the web server.',
    fixes: {
      nginx: 'autoindex off;',
      apache: 'Options -Indexes',
      express: '// Do not use express.static on directories containing private files',
    },
    verify: ['Open the path in a browser and confirm a 403 or 404 is returned, not a file list.'],
  },
  'cors-wildcard': {
    category: 'headers', severity: 'high', ref: 'CWE-942', title: 'CORS allows any origin (wildcard)', affected: 'Access-Control-Allow-Origin header',
    detail: 'The server returns Access-Control-Allow-Origin: * for authenticated endpoints. Any website can read the response, including private data.',
    recommendation: 'Replace * with a specific list of trusted origins.',
    fixes: { express: "app.use(cors({ origin: ['https://app.yourdomain.com'] }));" },
    verify: ['Check that Access-Control-Allow-Origin no longer returns *.', 'Re-run the advanced attacks module.'],
  },
  'cors-null-origin': {
    category: 'headers', severity: 'high', ref: 'CWE-942', title: 'CORS trusts null origin with credentials', affected: 'Access-Control-Allow-Origin header',
    detail: 'The server reflects Origin: null with Access-Control-Allow-Credentials: true. Sandboxed iframes can send credentialed cross-origin requests and read the response.',
    recommendation: 'Never trust the null origin. Validate against an explicit allowlist of real origins.',
    fixes: { express: "const origin = req.headers.origin;\nif (ALLOWED.includes(origin)) res.set('Access-Control-Allow-Origin', origin);" },
    verify: ['Send Origin: null and confirm the response does not echo it back with credentials allowed.'],
  },
  'smuggling-hints': {
    category: 'injection', severity: 'high', ref: 'CWE-444', title: 'HTTP request smuggling surface detected', affected: 'HTTP front-end / proxy',
    detail: 'The server returned a distinctive error for a CL.TE probe (conflicting Content-Length and Transfer-Encoding headers). This is a potential request smuggling surface; successful exploitation can bypass front-end controls and poison caches.',
    recommendation: 'Configure both the front-end and back-end to use the same framing method. Set Transfer-Encoding: chunked on the back-end and normalize at the front-end.',
    fixes: { nginx: 'proxy_http_version 1.1;\nproxy_set_header Connection "";' },
    verify: ['Use Burp Suite\'s HTTP Request Smuggler extension to confirm and characterise the vulnerability.'],
  },

  // ── Industry tools (tools_runner.js) ──────────────────────────
  'katana-interesting-paths': {
    category: 'exposure', severity: 'medium', ref: 'CWE-200', title: 'Sensitive paths found by web crawler', affected: 'Site URL structure',
    detail: 'Katana crawled the site and found paths that commonly expose admin panels, backups, debug endpoints or configuration files.',
    recommendation: 'Block or restrict access to sensitive paths in your web server or application-level middleware.',
    fixes: { nginx: 'location ~* (admin|backup|debug|config|\\.env) { deny all; return 404; }' },
    verify: ['Confirm each path requires authentication or returns 404.'],
  },
  'katana-large-attack-surface': {
    category: 'exposure', severity: 'low', ref: 'CWE-200', title: 'Large number of parameterized URLs discovered', affected: 'URL query parameters',
    detail: 'The crawler found many URLs with query parameters, each a potential injection entry point.',
    recommendation: 'Validate and sanitize all query parameters server-side. Reduce unnecessary URL parameters.',
    fixes: {},
    verify: ['Run injection tests against the top parameter URLs.'],
  },
  'katana-insecure-form': {
    category: 'tls', severity: 'medium', ref: 'CWE-319', title: 'Form submitted over plain HTTP', affected: 'HTML form',
    detail: 'A form action points to or is hosted on an HTTP page, so credentials or personal data may be transmitted in plain text.',
    recommendation: 'Migrate all forms to HTTPS and enforce HTTP→HTTPS redirects.',
    fixes: {},
    verify: ['Confirm all form action URLs start with https://.'],
  },
  'nuclei-finding': {
    category: 'exposure', severity: 'medium', ref: 'CWE-693', title: 'Issue found by Nuclei template scanner', affected: 'Various',
    detail: 'The Nuclei template scanner matched a known vulnerability or misconfiguration pattern on this target.',
    recommendation: 'Review the specific Nuclei template finding and apply the recommended fix.',
    fixes: {},
    verify: ['Confirm the finding manually and apply the template\'s remediation guidance.'],
  },
  'httpx-server-errors': {
    category: 'exposure', severity: 'low', ref: 'CWE-209', title: 'Multiple endpoints returning server errors', affected: 'API endpoints',
    detail: 'httpx probing found several endpoints returning HTTP 5xx responses, which may indicate error message disclosure or partial functionality.',
    recommendation: 'Fix the failing endpoints and ensure error responses do not reveal stack traces or internal details.',
    fixes: {},
    verify: ['Check each 5xx endpoint for information disclosure in the response body.'],
  },
  'ffuf-paths-found': {
    category: 'exposure', severity: 'medium', ref: 'CWE-538', title: 'Sensitive paths discovered by directory fuzzing', affected: 'Web server paths',
    detail: 'ffuf found accessible paths that are commonly used for admin panels, backup files or configuration endpoints.',
    recommendation: 'Remove or restrict access to unnecessary paths. Apply authentication to all admin endpoints.',
    fixes: {},
    verify: ['Verify each discovered path requires appropriate authentication.'],
  },
  'nikto-finding': {
    category: 'exposure', severity: 'medium', ref: 'CWE-693', title: 'Nikto web scanner finding', affected: 'Web server configuration',
    detail: 'The Nikto scanner identified a known web server misconfiguration or vulnerability pattern.',
    recommendation: 'Follow Nikto\'s recommendation for the specific finding, typically updating software or disabling default features.',
    fixes: {},
    verify: ['Verify manually and check the referenced OSVDB/CVE advisory.'],
  },

  // ── Headless browser tests (browser_checks.js) ───────────────
  'dom-xss': {
    category: 'injection', severity: 'critical', ref: 'CWE-79', title: 'DOM-based cross-site scripting (XSS)', affected: 'URL hash / query parameter',
    detail: 'The page reads an attacker-controlled URL parameter and writes it to the DOM without sanitisation. Any JavaScript can execute in the victim\'s browser session.',
    recommendation: 'Never write untrusted values directly to innerHTML or document.write. Use textContent or a sanitizer like DOMPurify.',
    fixes: { express: 'const DOMPurify = require(\'isomorphic-dompurify\');\nel.textContent = DOMPurify.sanitize(userInput);' },
    verify: ['Try ?q=<script>alert(1)</script> in the browser and confirm it does not execute.'],
  },
  'clickjacking-browser': {
    category: 'headers', severity: 'medium', ref: 'CWE-1021', title: 'Page can be loaded in an iframe (clickjacking)', affected: 'Full page',
    detail: 'A Puppeteer session loaded the page inside an iframe hosted on another origin, confirming clickjacking is possible.',
    recommendation: 'Add X-Frame-Options: DENY or a CSP with frame-ancestors \'none\'.',
    fixes: { express: 'res.set(\'X-Frame-Options\', \'DENY\');' },
    verify: ['Confirm the page cannot be loaded in an iframe from a different origin.'],
  },
  'browser-console-errors': {
    category: 'exposure', severity: 'low', ref: 'CWE-209', title: 'Page generates many console errors on load', affected: 'Browser console',
    detail: 'The page generates a high number of JavaScript errors during normal load, suggesting broken dependencies or partial API failures that may reveal internal paths.',
    recommendation: 'Fix broken resource references and suppress internal error details from client-visible logs.',
    fixes: {},
    verify: ['Open the browser DevTools console on page load and confirm no errors appear.'],
  },
  'browser-js-errors': {
    category: 'exposure', severity: 'low', ref: 'CWE-209', title: 'Uncaught JavaScript exceptions on page load', affected: 'Browser JavaScript',
    detail: 'The page throws unhandled JavaScript exceptions during load, which may reveal file paths, function names or internal logic.',
    recommendation: 'Add global error handlers and avoid exposing stack traces to the browser.',
    fixes: {},
    verify: ['Open the browser DevTools console and confirm no uncaught errors appear.'],
  },
  'cookie-flags-browser': {
    category: 'headers', severity: 'medium', ref: 'CWE-614', title: 'Cookies missing security flags (browser-verified)', affected: 'Set-Cookie',
    detail: 'After a full browser page load, session cookies are still missing HttpOnly, Secure or SameSite flags that prevent theft and CSRF.',
    recommendation: 'Set HttpOnly, Secure and SameSite=Lax on all session cookies.',
    fixes: { express: 'res.cookie(\'session\', value, { httpOnly: true, secure: true, sameSite: \'lax\' });' },
    verify: ['Check Application → Cookies in DevTools and confirm all session cookies have all three flags.'],
  },
  'storage-sensitive-data': {
    category: 'exposure', severity: 'high', ref: 'CWE-312', title: 'Credentials or tokens stored in browser storage', affected: 'localStorage / sessionStorage',
    detail: 'The page stores items whose names suggest credentials, tokens or API keys in localStorage or sessionStorage. Any injected script on the page can read this data.',
    recommendation: 'Store session tokens in HttpOnly cookies, not in Web Storage. Never store raw passwords client-side.',
    fixes: {},
    verify: ['Open DevTools → Application → Storage and confirm no sensitive tokens are stored client-side.'],
  },
  'mixed-content-browser': {
    category: 'tls', severity: 'medium', ref: 'CWE-319', title: 'Mixed content blocked by browser', affected: 'HTTPS page resources',
    detail: 'The browser blocked requests to HTTP URLs while loading the HTTPS page. Users see broken content and the blocked requests may carry session context.',
    recommendation: 'Replace all HTTP resource URLs with HTTPS or protocol-relative URLs.',
    fixes: {},
    verify: ['Check the browser console for \'Mixed Content\' warnings after the fix.'],
  },
  'form-autocomplete': {
    category: 'exposure', severity: 'low', ref: 'CWE-522', title: 'Password field allows browser autocomplete', affected: 'HTML form',
    detail: 'Password inputs do not set autocomplete="new-password" or "current-password". On shared machines this risks exposing stored passwords.',
    recommendation: 'Add autocomplete="current-password" on login forms and autocomplete="new-password" on registration forms.',
    fixes: {},
    verify: ['Inspect the input element and confirm the autocomplete attribute is set appropriately.'],
  },
  'postmessage-no-origin': {
    category: 'injection', severity: 'high', ref: 'CWE-20', title: 'postMessage handler does not validate origin', affected: 'JavaScript message listener',
    detail: 'The page registers a window.addEventListener("message") handler without checking event.origin. Any website can send crafted messages to trigger actions.',
    recommendation: 'Always check event.origin === "https://trusted-domain.com" at the top of every message handler.',
    fixes: { express: 'window.addEventListener("message", (e) => {\n  if (e.origin !== "https://yourapp.com") return;\n  // handle\n});' },
    verify: ['Confirm all postMessage handlers validate event.origin before acting on the message.'],
  },

  // ── Node.js / Express checks (nodejs_checks.js) ──────────────
  'nodejs-xpoweredby': {
    category: 'exposure', severity: 'low', ref: 'CWE-200', title: 'X-Powered-By header reveals Express.js', affected: 'HTTP response header',
    detail: 'The X-Powered-By header advertises that the server runs Express.js, allowing attackers to target framework-specific vulnerabilities.',
    recommendation: "Disable it with app.disable('x-powered-by') or use Helmet which removes it automatically.",
    fixes: { express: "app.disable('x-powered-by');\n// or\napp.use(require('helmet')());" },
    verify: ['Check that X-Powered-By is absent in the response headers.'],
  },
  'nodejs-server-header': {
    category: 'exposure', severity: 'low', ref: 'CWE-200', title: 'Server header exposes Node.js runtime', affected: 'HTTP response header',
    detail: 'The Server header reveals the runtime version, which can narrow exploit selection for attackers.',
    recommendation: "Override with a generic value: res.set('Server', 'webserver') or use Helmet.",
    fixes: { express: "app.use((req, res, next) => { res.set('Server', 'webserver'); next(); });" },
    verify: ['Confirm the Server header does not contain Node.js or version information.'],
  },
  'nodejs-no-helmet': {
    category: 'headers', severity: 'medium', ref: 'CWE-693', title: 'Helmet.js security headers are absent', affected: 'HTTP response headers',
    detail: 'Several security headers that Helmet.js sets by default are missing, suggesting Helmet is not configured. This leaves the app exposed to clickjacking, MIME-sniffing and other browser-based attacks.',
    recommendation: 'Install Helmet and mount it early: npm install helmet && app.use(require(\'helmet\')());',
    fixes: { express: "const helmet = require('helmet');\napp.use(helmet());" },
    verify: ['Check the response headers include X-Content-Type-Options, X-Frame-Options and Strict-Transport-Security.'],
  },
  'nodejs-template-injection': {
    category: 'injection', severity: 'critical', ref: 'CWE-94', title: 'Server-side template injection in Node.js template engine', affected: 'Query parameter',
    detail: 'User input is passed directly into a template engine (EJS, Pug, Nunjucks) and evaluated. This results in remote code execution on the server.',
    recommendation: 'Never pass user input directly to template render functions. Pass only validated, structured data.',
    fixes: { express: "// BAD: res.render(req.query.template);\n// GOOD: res.render('hardcoded-template', { name: sanitize(req.query.name) });" },
    verify: ['Confirm the endpoint returns 400 or ignores template syntax in parameters.'],
  },
  'nodejs-qs-pollution': {
    category: 'injection', severity: 'high', ref: 'CWE-1321', title: 'Prototype pollution via query string (qs library)', affected: 'URL query string',
    detail: 'The qs library parses ?__proto__[x]=y, polluting Object.prototype. This can override built-in properties used by other parts of the application.',
    recommendation: 'Upgrade qs to ≥ 6.10.0 and configure allowPrototypes: false.',
    fixes: { express: "const qs = require('qs');\napp.set('query parser', (str) => qs.parse(str, { allowPrototypes: false }));" },
    verify: ['Confirm GET /?__proto__[admin]=true does not return admin:true in the response.'],
  },
  'nodejs-path-bypass': {
    category: 'auth', severity: 'high', ref: 'CWE-863', title: 'Access control bypass via path normalisation', affected: 'Route middleware',
    detail: 'URL encoding, double slashes or uppercase letters bypass route-level authentication middleware in Express.',
    recommendation: 'Normalize paths before middleware matching. Use a strict path parser and lowercase comparison.',
    fixes: { express: "app.use((req, _, next) => { req.url = decodeURIComponent(req.url).toLowerCase(); next(); });" },
    verify: ['Confirm /API/admin and //api/admin return 401 or 404, the same as /api/admin.'],
  },
  'nodejs-process-info': {
    category: 'exposure', severity: 'medium', ref: 'CWE-497', title: 'Node.js process information exposed publicly', affected: 'Debug/metrics endpoint',
    detail: 'An endpoint exposes Node.js process details (version, PID, memory, heap) without authentication. Attackers can fingerprint the runtime and infer exploitable conditions.',
    recommendation: 'Restrict metrics and debug endpoints to localhost or authenticated staff only.',
    fixes: { nginx: 'location ~ ^/(debug|metrics|heap|cluster|pm2) { allow 127.0.0.1; deny all; }' },
    verify: ['Confirm the endpoint returns 401 or 404 from an external IP.'],
  },
  'nodejs-metrics-exposed': {
    category: 'exposure', severity: 'low', ref: 'CWE-497', title: 'Public metrics endpoint reveals operational data', affected: 'Health/metrics endpoint',
    detail: 'Uptime, PID, CPU and memory stats are visible without authentication, which can assist in timing-based attacks and capacity planning for an adversary.',
    recommendation: 'Add authentication to all metrics endpoints.',
    fixes: {},
    verify: ['Confirm the metrics endpoint returns 401 without a valid auth token.'],
  },
  'nodejs-devserver-exposed': {
    category: 'exposure', severity: 'high', ref: 'CWE-540', title: 'Development server or HMR endpoint exposed in production', affected: 'Webpack HMR / Vite / Next.js',
    detail: 'Hot Module Replacement or dev-server endpoints are reachable in production, leaking source code structure and potentially allowing source injection.',
    recommendation: 'Build with NODE_ENV=production. Configure your bundler to disable HMR in production builds.',
    fixes: {},
    verify: ['Confirm /__webpack_hmr and similar paths return 404 in production.'],
  },
  'sourcemap-production': {
    category: 'exposure', severity: 'high', ref: 'CWE-540', title: 'JavaScript source maps publicly accessible', affected: 'Production JS bundle',
    detail: 'The .map file for a production JavaScript bundle is publicly accessible and contains the original source code (sourcesContent). Attackers can read unminified application logic.',
    recommendation: 'Remove source maps from production builds or serve them only to authenticated staff.',
    fixes: {},
    verify: ['Confirm the .map file returns 404 or requires authentication in production.'],
  },
  'nodejs-body-limit': {
    category: 'exposure', severity: 'medium', ref: 'CWE-400', title: 'No request body size limit (potential DoS)', affected: 'Express body-parser',
    detail: 'The API accepts payloads larger than 1 MB without returning HTTP 413. Missing body size limits allow memory exhaustion on the server.',
    recommendation: "Set a body size limit in Express: app.use(express.json({ limit: '100kb' }));",
    fixes: { express: "app.use(express.json({ limit: '100kb' }));\napp.use(express.urlencoded({ extended: false, limit: '100kb' }));" },
    verify: ['Send a 1.1 MB POST body and confirm the server returns 413 Payload Too Large.'],
  },
  'cors-open': {
    category: 'headers', severity: 'high', ref: 'CWE-942', title: 'CORS allows arbitrary origins with credentials', affected: 'API endpoint',
    detail: 'The API reflects any Origin header back and allows credentials. Cross-origin requests from any website can read authenticated API responses.',
    recommendation: 'Only allow specific, trusted origins. Never combine a wildcard or reflected origin with credentials.',
    fixes: { express: "app.use(cors({ origin: 'https://yourdomain.com', credentials: true }));" },
    verify: ['Confirm the CORS headers no longer reflect arbitrary origins.'],
  },
  'nodejs-jwt-version': {
    category: 'auth', severity: 'high', ref: 'CWE-347', title: 'Potentially vulnerable jsonwebtoken version detected', affected: 'JWT library',
    detail: 'Response headers or error messages hint at an older version of the jsonwebtoken library that has known CVEs.',
    recommendation: 'Upgrade jsonwebtoken to the latest version: npm update jsonwebtoken.',
    fixes: { express: 'npm update jsonwebtoken' },
    verify: ['Run npm audit and confirm no high/critical vulnerabilities remain.'],
  },
  'nodejs-jwt-error-leak': {
    category: 'exposure', severity: 'low', ref: 'CWE-209', title: 'JWT library error message exposed to client', affected: 'Authentication endpoint',
    detail: 'The API returns the raw jsonwebtoken error message in the response body, confirming the JWT library in use and its error handling behaviour.',
    recommendation: 'Return a generic 401 Unauthorized without library-specific error details.',
    fixes: { express: "try { jwt.verify(token, secret); } catch { return res.status(401).json({ error: 'Unauthorized' }); }" },
    verify: ['Send a malformed JWT and confirm the response body does not contain jsonwebtoken error strings.'],
  },
  'nodejs-packagejson-exposed': {
    category: 'exposure', severity: 'medium', ref: 'CWE-200', title: 'package.json exposed publicly', affected: '/package.json',
    detail: 'The dependency manifest is publicly accessible. Attackers can identify every library version installed and cross-reference with public CVE databases.',
    recommendation: 'Restrict access to package.json and other Node.js config files at the web server level.',
    fixes: { nginx: 'location ~* (package\\.json|package-lock\\.json|\\.npmrc) { deny all; return 404; }' },
    verify: ['Confirm /package.json returns 404 from a browser.'],
  },
  'nodejs-npm-token': {
    category: 'exposure', severity: 'critical', ref: 'CWE-522', title: 'npm authentication token exposed', affected: '/.npmrc',
    detail: 'The .npmrc file containing an npm auth token is publicly accessible. An attacker can publish or un-publish packages under the associated npm account.',
    recommendation: 'Remove .npmrc from the public web root immediately and rotate the npm token.',
    fixes: {},
    verify: ['Rotate the exposed npm token at npmjs.com and confirm /.npmrc returns 404.'],
  },
  'nodejs-modules-exposed': {
    category: 'exposure', severity: 'high', ref: 'CWE-538', title: 'node_modules directory accessible via HTTP', affected: '/node_modules',
    detail: 'The node_modules directory is served over HTTP, exposing all installed library source code, READMEs and potentially internal credentials bundled in dependencies.',
    recommendation: 'Block access to node_modules at the web server level.',
    fixes: { nginx: 'location /node_modules { deny all; return 404; }' },
    verify: ['Confirm /node_modules/ returns 404 from a browser.'],
  },
  'nodejs-eval-injection': {
    category: 'injection', severity: 'critical', ref: 'CWE-95', title: 'eval() injection — remote code execution', affected: 'Query parameter',
    detail: 'A query parameter is passed to eval() or a similar function and evaluated as JavaScript on the server. This is full remote code execution.',
    recommendation: 'Never use eval() with user input. Replace with a safe evaluation library or static code.',
    fixes: { express: '// Remove all eval(), new Function(), vm.runInNewContext() calls that accept user input.' },
    verify: ['Confirm GET /?code=process.version does not return a Node.js version string.'],
  },
  'ratelimit-bypass': {
    category: 'auth', severity: 'high', ref: 'CWE-307', title: 'Rate limit bypassed via spoofed IP header', affected: 'Login / auth endpoint',
    detail: 'The rate-limiting middleware trusts X-Forwarded-For or a similar header to identify clients. An attacker can spoof this header to bypass brute-force protection.',
    recommendation: "Configure express-rate-limit with trustProxy: false or use a fixed IP from req.socket.remoteAddress.",
    fixes: { express: "const rateLimit = require('express-rate-limit');\napp.use(rateLimit({ windowMs: 15*60*1000, max: 100, skipFailedRequests: false, trustProxy: false }));" },
    verify: ['Confirm that sending X-Forwarded-For: 127.0.0.1 does not reset the rate-limit counter.'],
  },
};

export const CATEGORIES = {
  tls: 'Encryption', headers: 'Browser protection', dns: 'Email & DNS', software: 'Software', exposure: 'Exposure',
  injection: 'Injection', auth: 'Authentication & Authorization', tools: 'Tool Findings', browser: 'Browser Tests', nodejs: 'Node.js / Express',
};
const ORDER = ['critical', 'high', 'medium', 'low', 'info'];

/** Turns { rule, evidence, key?, …overrides } into the finding stored and shown. */
export function buildFinding({ rule, key, evidence, module, inside, ...override }) {
  const { category, severity, ref, title, affected, detail, recommendation, fixes, verify, vulnerabilities } = { ...RULES[rule], ...override };
  return {
    id: key ? `${rule}:${key}` : rule,
    module, category: CATEGORIES[category], severity, reference: ref, title: inside ? `${title} (inner pages)` : title, affected, detail, evidence, recommendation, fixes,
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
  A01: ['api-no-auth', 'api-open-writes', 'cookie-cached', 'exp-key', 'exp-tool', 'internal-address', 'exp-env', 'exp-git', 'exp-backup', 'exp-config', 'exp-log', 'exp-listing', 'page-listing', 'sourcemap-public', 'idor-sequential', 'directory-listing', 'cors-wildcard', 'cors-null-origin', 'graphql-introspection', 'graphql-batching', 'verbose-errors', 'nodejs-packagejson-exposed', 'nodejs-npm-token', 'nodejs-modules-exposed', 'katana-interesting-paths', 'ffuf-paths-found', 'nodejs-process-info', 'nodejs-metrics-exposed', 'nodejs-devserver-exposed', 'sourcemap-production', 'storage-sensitive-data'],
  A03: ['known-vuln', 'nuclei-finding', 'nikto-finding'],
  A04: ['tls-none', 'tls-expired', 'tls-expiring', 'tls-untrusted', 'tls-weak-key', 'tls-legacy', 'tls-name', 'tls-old-signature', 'tls-no-forward-secrecy', 'tls-no-13', 'hsts-subdomains', 'password-in-url', 'http-no-redirect', 'hsts-missing', 'hsts-short', 'mixed-content', 'form-insecure', 'mta-sts-missing', 'mixed-content-browser', 'katana-insecure-form'],
  A05: ['sqli-reflected', 'xss-reflected', 'path-traversal', 'open-redirect', 'integer-overflow', 'nosql-injection', 'ssti', 'xxe', 'command-injection', 'crlf-injection', 'host-header-injection', 'ssrf', 'parameter-pollution', 'business-logic-value', 'prototype-pollution', 'smuggling-hints', 'dom-xss', 'nodejs-template-injection', 'nodejs-qs-pollution', 'nodejs-eval-injection', 'postmessage-no-origin'],
  A07: ['secret-exposed', 'key-unrestricted', 'jwt-alg-none', 'jwt-weak-alg', 'jwt-alg-confusion', 'jwt-expiry-ignored', 'jwks-exposed', 'default-credentials', 'username-enumeration', 'mass-assignment', 'admin-panel-exposed', 'broken-function-auth', 'method-override', 'api-version-bypass', 'insecure-deserialization', 'spf-missing', 'spf-weak', 'spf-lookups', 'dmarc-missing', 'dmarc-none', 'dmarc-partial', 'dmarc-subdomains', 'spf-multiple', 'spf-ptr', 'nodejs-path-bypass', 'ratelimit-bypass', 'cors-open', 'nodejs-jwt-version', 'nodejs-jwt-error-leak'],
  A08: ['sri-missing'],
  A09: ['httpx-server-errors', 'browser-console-errors', 'browser-js-errors'],
  A10: ['page-errors', 'page-server-error', 'api-errors', 'api-server-error', 'nodejs-xpoweredby', 'nodejs-server-header', 'nodejs-no-helmet', 'nodejs-body-limit', 'cookie-flags-browser', 'form-autocomplete', 'katana-large-attack-surface', 'clickjacking-browser'],
};
const owaspOf = (rule) => Object.keys(OWASP_RULES).find((id) => OWASP_RULES[id].includes(rule)) ?? 'A02';

/**
 * What this scan says about each OWASP category. An outside scan cannot judge
 * every category; those are reported as "manual" instead of being passed.
 */
export function owaspCoverage(findings, categories, steps = []) {
  const tested = new Set(categories.map((c) => c.name));
  return Object.entries(OWASP).map(([id, name]) => {
    const count = findings.filter((f) => owaspOf(f.id.split(':')[0]) === id).length;
    // Encryption counts as checked only if the certificate and protocol were really tested.
    // Error handling is only visible after reading the pages of the site.
    const checked = id === 'A04' ? tested.has(CATEGORIES.tls)
      : id === 'A10' ? steps.some((s) => s.id === 'pages' && s.status === 'done')
      : Object.entries(RULES).some(([rule, r]) => owaspOf(rule) === id && tested.has(CATEGORIES[r.category]));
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
