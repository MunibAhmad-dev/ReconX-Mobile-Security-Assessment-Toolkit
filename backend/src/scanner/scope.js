import { parse } from 'tldts';
import { config } from '../config.js';
import { AppError } from '../errors.js';
import { parseTarget, SUFFIXES } from './target.js';

/**
 * The scope of a bug bounty program. An entry is a host with an optional path:
 *
 *   example.com            this host only
 *   *.example.com          every host below example.com, but not example.com itself
 *   app.example.com/shop   only this part of the site
 *
 * "Out of scope" always wins. The scanner asks before every single request.
 */
const invalid = (field, line, why) => new AppError(422, 'validation', `"${line.slice(0, 80)}": ${why}`, { [field]: `"${line.slice(0, 80)}": ${why}` });

export function parseScope(lines, field = 'inScope') {
  const entries = new Map();
  for (const line of lines) {
    const text = line.trim().toLowerCase().replace(/^[-•*]\s+/, '').replace(/^[a-z]+:\/\//, '');
    if (!text) continue;
    const wildcard = text.startsWith('*.');
    const [, host, rest = ''] = text.slice(wildcard ? 2 : 0).match(/^([^/?#\s]+)([^?#\s]*)/) ?? [];
    if (!host || host.includes('*')) throw invalid(field, line, 'write a host such as app.example.com or *.example.com.');
    let target;
    try { target = parseTarget(host); } catch (e) { throw invalid(field, line, e.message); }
    if (wildcard && !target.domain) throw invalid(field, line, 'a wildcard needs a domain name.');
    const path = rest.replace(/\*+$/, '').replace(/\/+$/, '');
    if (path.includes('*')) throw invalid(field, line, 'a * is only possible at the start of the host or the end of the path.');
    const entry = `${wildcard ? '*.' : ''}${target.label}${path}`;
    entries.set(entry, entry);
  }
  return [...entries.keys()];
}

const split = (entry) => {
  const i = entry.indexOf('/');
  return i < 0 ? [entry, ''] : [entry.slice(0, i), entry.slice(i)];
};
const hostMatches = (pattern, host) => (pattern.startsWith('*.') ? host.endsWith(pattern.slice(1)) : host === pattern);
const pathMatches = (prefix, path) => !prefix || path === prefix || path.startsWith(`${prefix}/`);

/** An address as the server will see it: "%61dmin" and "admin" must be the same path. */
function cleanPath(url) {
  try { return decodeURIComponent(url.pathname).toLowerCase().replace(/\/{2,}/g, '/'); } catch { return url.pathname.toLowerCase(); }
}

export class Scope {
  constructor({ inScope, outOfScope = [] }) {
    this.inside = inScope.map(split);
    this.outside = outOfScope.map(split);
  }

  /** The entry that allows this address, or the reason why it is not allowed. */
  explain(url) {
    const standard = !url.port || url.port === '80' || url.port === '443';
    const host = standard ? url.hostname : url.host;
    const path = cleanPath(url);
    const hit = (list) => list.find(([h, p]) => hostMatches(h, host) && pathMatches(p, path));
    const no = hit(this.outside);
    if (no) return { allowed: false, rule: no.join(''), reason: `Excluded by the out-of-scope entry ${no.join('')}.` };
    const yes = hit(this.inside);
    if (yes) return { allowed: true, rule: yes.join(''), reason: `Allowed by the scope entry ${yes.join('')}.` };
    return { allowed: false, rule: null, reason: 'No scope entry covers this address.' };
  }

  allows(url) { return this.explain(url).allowed; }

  /** A target can be started if its home page or one of its allowed paths is in scope. */
  startPath(host) {
    const paths = this.inside.filter(([h]) => hostMatches(h, host)).map(([, p]) => p).sort((a, b) => a.length - b.length);
    return paths.find((p) => this.allows(new URL(`http://${host}${p || '/'}`))) ?? null;
  }
}

/** The registrable domain ("app.shop.example.co.uk" → "example.co.uk"). */
export const domainOf = (host) => parse(host, SUFFIXES).domain;
export const isLabHost = (entry) => config.labPorts.some((p) => split(entry)[0] === `localhost:${p}`);
