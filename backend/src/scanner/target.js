import dns from 'node:dns/promises';
import net from 'node:net';
import { parse } from 'tldts';
import { config } from '../config.js';
import { AppError } from '../errors.js';

/**
 * Network guard.
 *
 * The server fetches addresses chosen by users, so without this check a user
 * could point it at internal systems (server-side request forgery). Only public
 * addresses are allowed, and every request later connects to the exact address
 * checked here, so a DNS answer that changes between the two cannot slip through.
 */
const blocked = new net.BlockList();
for (const [ip, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(ip, bits, 'ipv4');
for (const [ip, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) {
  blocked.addSubnet(ip, bits, 'ipv6');
}
const globalV6 = new net.BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

export function isPublicAddress(ip) {
  const family = net.isIP(ip);
  if (family === 4) return !blocked.check(ip, 'ipv4');
  // IPv6: only the global range, which also excludes IPv4-mapped, loopback and local ranges.
  return family === 6 && globalV6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6');
}

// Treat shared hosts such as github.io as suffixes, so each customer is a separate scope.
export const SUFFIXES = { allowPrivateDomains: true };
const HOSTNAME = /^(?=.{1,253}$)([a-z0-9_]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const invalid = (m) => new AppError(422, 'invalid_target', m, { target: m });

/** "https://Example.com/path" → { host, port, lab, domain, label }. Throws a readable error. */
export function parseTarget(input) {
  const raw = String(input ?? '').trim().toLowerCase();
  let url;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(raw) ? raw : `http://${raw}`);
  } catch {
    throw invalid('Enter a valid domain, e.g. example.com');
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw invalid('Only http and https targets are supported.');
  if (url.username || url.password) throw invalid('Remove the user name and password from the target.');

  const host = url.hostname.replace(/\.$/, '');
  const port = url.port ? Number(url.port) : null;

  if (host === 'localhost' || host === '127.0.0.1') {
    if (port && config.labPorts.includes(port)) {
      return { host: 'localhost', port, lab: true, domain: null, label: `localhost:${port}` };
    }
    throw invalid('Local addresses cannot be scanned. Use a public domain.');
  }
  if (port && port !== 80 && port !== 443) throw invalid('Only the standard web ports 80 and 443 can be scanned.');
  if (net.isIPv4(host)) {
    if (!isPublicAddress(host)) throw invalid('Private and reserved addresses cannot be scanned.');
    return { host, port: null, lab: false, domain: null, label: host };
  }
  const info = parse(host, SUFFIXES);
  if (!HOSTNAME.test(host) || !info.domain || info.isIp || !(info.isIcann || info.isPrivate)) throw invalid('Enter a valid domain, e.g. example.com');
  return { host, port: null, lab: false, domain: info.domain, label: host };
}

/** Resolves a host and returns an address that is safe to connect to. */
export async function resolvePublic(host, { lab = false } = {}) {
  if (lab) return { address: '127.0.0.1', family: 4, all: ['127.0.0.1'] };
  let found;
  try {
    found = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new AppError(422, 'unresolvable', `${host} could not be found. Check the spelling.`);
  }
  if (!found.length || found.some((a) => !isPublicAddress(a.address))) {
    throw new AppError(422, 'private_address', `${host} points to a private address, so it cannot be scanned.`);
  }
  return { ...(found.find((a) => a.family === 4) ?? found[0]), all: found.map((a) => a.address) };
}
