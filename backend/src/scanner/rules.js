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
};

export const CATEGORIES = {
  tls: 'Encryption', headers: 'Browser protection', dns: 'Email & DNS', software: 'Software', exposure: 'Exposure',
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
  A01: ['api-no-auth', 'api-open-writes', 'cookie-cached', 'exp-key', 'exp-tool', 'internal-address', 'exp-env', 'exp-git', 'exp-backup', 'exp-config', 'exp-log', 'exp-listing', 'page-listing', 'sourcemap-public'],
  A03: ['known-vuln'],
  A04: ['tls-none', 'tls-expired', 'tls-expiring', 'tls-untrusted', 'tls-weak-key', 'tls-legacy', 'tls-name', 'tls-old-signature', 'tls-no-forward-secrecy', 'tls-no-13', 'hsts-subdomains', 'password-in-url', 'http-no-redirect', 'hsts-missing', 'hsts-short', 'mixed-content', 'form-insecure', 'mta-sts-missing'],
  A07: ['secret-exposed', 'key-unrestricted', 'spf-missing', 'spf-weak', 'spf-lookups', 'dmarc-missing', 'dmarc-none', 'dmarc-partial', 'dmarc-subdomains', 'spf-multiple', 'spf-ptr'],
  A08: ['sri-missing'],
  A10: ['page-errors', 'page-server-error', 'api-errors', 'api-server-error'],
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
