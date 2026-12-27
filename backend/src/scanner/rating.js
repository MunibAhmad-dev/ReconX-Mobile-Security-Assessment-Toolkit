/**
 * How a finding is usually rated by bug bounty programs. Names and priorities
 * follow the public Bugcrowd Vulnerability Rating Taxonomy (release 2026-07-08).
 * P1 is the most urgent; P5 is informational and normally not rewarded.
 */
const HEADERS = 'Server Security Misconfiguration > Lack of Security Headers';
const MAIL = 'Server Security Misconfiguration > Mail Server Misconfiguration';
const TLS = 'Server Security Misconfiguration > Insecure SSL';
const SECRETS = 'Sensitive Data Exposure > Disclosure of Secrets';
const RATINGS = {
  'secret-exposed': [`${SECRETS} > For Publicly Accessible Asset`, 1],
  'exp-env': [`${SECRETS} > For Publicly Accessible Asset`, 1],
  'exp-config': [`${SECRETS} > For Publicly Accessible Asset`, 1],
  'key-unrestricted': [`${SECRETS} > Intentionally Public, Sample or Invalid`, 5],
  'subdomain-takeover': ['Server Security Misconfiguration > Misconfigured DNS > Subdomain Takeover', 3],
  'cors-open': ['Server Security Misconfiguration > Unsafe Cross-Origin Resource Sharing', null],
  'cookie-flags': ['Server Security Misconfiguration > Missing Secure or HTTPOnly Cookie Flag > Session Token', 4],
  'known-vuln': ['Using Components with Known Vulnerabilities > Outdated Software Version', 5],
  'version-leak': ['Server Security Misconfiguration > Fingerprinting/Banner Disclosure', 5],
  'exp-phpinfo': ['Sensitive Data Exposure > Visible Detailed Error/Debug Page > Detailed Server Configuration', 4],
  'exp-status': ['Sensitive Data Exposure > Visible Detailed Error/Debug Page > Detailed Server Configuration', 4],
  'exp-listing': ['Server Security Misconfiguration > Directory Listing Enabled > Non-Sensitive Data Exposure', 5],
  'page-listing': ['Server Security Misconfiguration > Directory Listing Enabled > Non-Sensitive Data Exposure', 5],
  'api-errors': ['Sensitive Data Exposure > Visible Detailed Error/Debug Page > Descriptive Stack Trace', 5],
  'page-errors': ['Sensitive Data Exposure > Visible Detailed Error/Debug Page > Descriptive Stack Trace', 5],
  'dmarc-missing': [`${MAIL} > Email Spoofing to Inbox due to Missing or Misconfigured DMARC on Email Domain`, 4],
  'dmarc-none': [`${MAIL} > Email Spoofing to Inbox due to Missing or Misconfigured DMARC on Email Domain`, 4],
  'spf-missing': [`${MAIL} > Missing or Misconfigured SPF and/or DKIM`, 5],
  'spf-weak': [`${MAIL} > Missing or Misconfigured SPF and/or DKIM`, 5],
  'spf-lookups': [`${MAIL} > Missing or Misconfigured SPF and/or DKIM`, 5],
  'caa-missing': ['Server Security Misconfiguration > Misconfigured DNS > Missing Certification Authority Authorization (CAA) Record', 5],
  'csp-missing': [`${HEADERS} > Content-Security-Policy`, 5],
  'csp-weak': ['Server Security Misconfiguration > Misconfigured Security Headers > Insecure Content-Security-Policy', 5],
  'hsts-missing': [`${HEADERS} > Strict-Transport-Security`, 5],
  'hsts-short': [`${HEADERS} > Strict-Transport-Security`, 5],
  'nosniff-missing': [`${HEADERS} > X-Content-Type-Options`, 5],
  'frame-missing': [`${HEADERS} > X-Frame-Options`, 5],
  'mixed-content': ['Sensitive Data Exposure > Mixed Content (HTTPS Sourcing HTTP)', 5],
  'sri-missing': ['Server Security Misconfiguration > Missing Subresource Integrity', 5],
  'tls-expired': [`${TLS} > Certificate Error`, 5],
  'tls-expiring': [`${TLS} > Certificate Error`, 5],
  'tls-name': [`${TLS} > Certificate Error`, 5],
  'tls-untrusted': [`${TLS} > Certificate Error`, 5],
  'tls-legacy': [`${TLS} > Insecure Cipher Suite`, 5],
};

/** { name, priority } or null when the taxonomy has no matching entry. */
export function ratingOf(findingId) {
  const found = RATINGS[findingId.split(':')[0]];
  return found ? { name: found[0], priority: found[1] } : null;
}
