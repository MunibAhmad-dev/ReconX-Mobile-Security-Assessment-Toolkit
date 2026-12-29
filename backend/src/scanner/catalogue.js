import { EXPOSURE, MODULES } from './modules.js';
import { SECRETS } from './page-code.js';
import { RULES } from './rules.js';

/** Which rules each module can report. A test makes sure that none is missing. */
const BY_MODULE = {
  recon: ['spf-missing', 'spf-weak', 'spf-lookups', 'spf-multiple', 'spf-ptr', 'dmarc-missing', 'dmarc-none', 'dmarc-partial', 'dmarc-subdomains', 'dmarc-no-reports', 'mta-sts-missing', 'tlsrpt-missing', 'caa-missing', 'ns-single', 'securitytxt-missing', 'securitytxt-expired'],
  tls: ['tls-none', 'tls-expired', 'tls-expiring', 'tls-untrusted', 'tls-name', 'tls-weak-key', 'tls-old-signature', 'tls-legacy', 'tls-no-13', 'tls-no-forward-secrecy', 'http-no-redirect'],
  headers: ['hsts-missing', 'hsts-short', 'hsts-subdomains', 'csp-missing', 'csp-weak', 'csp-base', 'nosniff-missing', 'frame-missing', 'referrer-missing', 'referrer-unsafe', 'permissions-missing', 'coop-missing', 'xss-filter-old', 'debug-header', 'cookie-cached', 'cors-open', 'mixed-content', 'sri-missing'],
  fingerprint: ['version-leak'],
  subdomains: ['subdomain-takeover', 'subdomain-nonprod'],
  content: ['key-unrestricted', 'sourcemap-public', 'form-insecure', 'password-in-url', 'internal-address'],
  pages: ['page-server-error', 'page-listing'],
  exposure: [],
  apis: ['api-no-auth', 'api-open-writes', 'api-errors', 'api-server-error'],
  rate: [],
  attacks: ['sqli-reflected', 'xss-reflected', 'path-traversal', 'open-redirect', 'jwt-alg-none', 'jwt-weak-alg', 'integer-overflow', 'http-trace', 'http-methods-exposed', 'idor-sequential'],
  'attacks-advanced': ['nosql-injection', 'ssti', 'xxe', 'command-injection', 'crlf-injection', 'host-header-injection', 'ssrf', 'method-override', 'admin-panel-exposed', 'broken-function-auth', 'mass-assignment', 'username-enumeration', 'default-credentials', 'jwks-exposed', 'jwt-alg-confusion', 'graphql-introspection', 'graphql-batching', 'parameter-pollution', 'business-logic-value', 'insecure-deserialization', 'verbose-errors', 'api-version-bypass', 'prototype-pollution', 'jwt-expiry-ignored', 'directory-listing', 'cors-open', 'cors-wildcard', 'cors-null-origin', 'smuggling-hints'],
  tools: ['katana-interesting-paths', 'katana-large-attack-surface', 'katana-insecure-form', 'nuclei-finding', 'httpx-server-errors', 'ffuf-paths-found', 'nikto-finding'],
  browser: ['dom-xss', 'clickjacking-browser', 'browser-console-errors', 'browser-js-errors', 'cookie-flags-browser', 'storage-sensitive-data', 'mixed-content-browser', 'form-autocomplete', 'postmessage-no-origin'],
  nodejs: ['nodejs-xpoweredby', 'nodejs-server-header', 'nodejs-no-helmet', 'nodejs-template-injection', 'nodejs-qs-pollution', 'nodejs-path-bypass', 'nodejs-process-info', 'nodejs-metrics-exposed', 'nodejs-devserver-exposed', 'sourcemap-production', 'nodejs-body-limit', 'cors-open', 'nodejs-jwt-version', 'nodejs-jwt-error-leak', 'nodejs-packagejson-exposed', 'nodejs-npm-token', 'nodejs-modules-exposed', 'nodejs-eval-injection', 'ratelimit-bypass'],
};
// One rule that stands for several separate checks is listed check by check.
const DETAILS = {
  headers: ['Secure', 'HttpOnly', 'SameSite'].map((flag) => ({ title: `Cookies without the ${flag} flag`, severity: RULES['cookie-flags'].severity })),
  fingerprint: [
    { title: 'Software with published vulnerabilities (CVE)', severity: 'high' },
    { title: 'Software with vulnerabilities used in real attacks', severity: 'critical' },
    { title: 'Software that no longer receives security fixes', severity: 'high' },
  ],
  content: SECRETS.map(([, name, , severity]) => ({ title: `${name} in public code`, severity })),
  pages: [
    ...['PHP', 'Database', 'Python', 'ASP.NET', 'Java', 'Node.js'].map((name) => ({ title: `${name} error details shown to visitors`, severity: RULES['page-errors'].severity })),
    ...['Django', 'Laravel', 'Symfony'].map((name) => ({ title: `${name} debug mode is on`, severity: RULES['debug-mode'].severity })),
  ],
  exposure: EXPOSURE.map((e) => ({ title: `Public file: ${e.path}`, severity: RULES[e.rule].severity })),
  rate: [{ title: 'Repeated requests are not limited', severity: 'info' }],
};
export const COVERED_BY_DETAILS = ['cookie-flags', 'known-vuln', 'secret-exposed', 'page-errors', 'debug-mode', ...new Set(EXPOSURE.map((e) => e.rule))];
export const LISTED = Object.values(BY_MODULE).flat();

/** Every check the scanner can report, grouped by module. Built from the rules themselves. */
export function catalogue() {
  const modules = MODULES.map((m) => ({
    id: m.id, title: m.title, ownerOnly: !!m.active,
    checks: [...BY_MODULE[m.id].map((id) => ({ title: RULES[id].title, severity: RULES[id].severity })), ...(DETAILS[m.id] ?? [])],
  }));
  return { total: modules.reduce((n, m) => n + m.checks.length, 0), modules };
}
