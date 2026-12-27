import { randomUUID } from 'node:crypto';
import { audit, now, sql } from '../db.js';
import { AppError, notFound } from '../errors.js';
import { domainOf, isLabHost, parseScope, Scope } from '../scanner/scope.js';
import { parseTarget } from '../scanner/target.js';
import { requireRoom } from './plans.js';

/** Platforms whose program pages are accepted as proof that a program exists. */
export const PLATFORMS = {
  bugcrowd: { name: 'Bugcrowd', host: 'bugcrowd.com' },
  hackerone: { name: 'HackerOne', host: 'hackerone.com' },
  intigriti: { name: 'Intigriti', host: 'intigriti.com' },
  yeswehack: { name: 'YesWeHack', host: 'yeswehack.com' },
  own: { name: 'Company program', host: null },
};

const under = (host, domain) => host === domain || host.endsWith(`.${domain}`);
const wrong = (field, message) => new AppError(422, 'validation', message, { [field]: message });

/** The policy must be on the chosen platform, or on a domain that is in scope. */
function checkPolicy(platform, policyUrl, inScope) {
  const url = URL.canParse(policyUrl) ? new URL(policyUrl) : null;
  if (url?.protocol !== 'https:' || url.username) throw wrong('policyUrl', 'Enter the https address of the program rules.');
  const { host, name } = PLATFORMS[platform];
  if (host) {
    if (!under(url.hostname, host) || url.pathname === '/') throw wrong('policyUrl', `Enter the address of the program page on ${name}.`);
    return url.href;
  }
  const domains = inScope.filter((e) => !isLabHost(e)).map((e) => domainOf(e.replace(/^\*\./, '').split('/')[0]));
  if (domains.length && !domains.includes(domainOf(url.hostname))) throw wrong('policyUrl', 'The rules must be published on a domain that is in scope.');
  return url.href;
}

const scopeOf = (row) => new Scope({ inScope: JSON.parse(row.in_scope), outOfScope: JSON.parse(row.out_of_scope) });

const present = (row) => ({
  id: row.id, name: row.name, platform: row.platform, platformName: PLATFORMS[row.platform].name, policyUrl: row.policy_url,
  inScope: JSON.parse(row.in_scope), outOfScope: JSON.parse(row.out_of_scope), automation: row.automation === 'allowed',
  maxRps: row.max_rps, headerName: row.header_name, headerValue: row.header_value, createdAt: row.created_at,
  scans: sql('SELECT COUNT(*) AS n FROM scans WHERE program_id = ?').get(row.id).n,
  reports: sql('SELECT COUNT(*) AS n FROM submissions WHERE program_id = ?').get(row.id).n,
});

export function findProgram(userId, id) {
  const row = sql('SELECT * FROM programs WHERE id = ? AND user_id = ?').get(id, userId);
  if (!row) throw notFound('This program');
  return row;
}

export const listPrograms = (userId) =>
  sql('SELECT * FROM programs WHERE user_id = ? ORDER BY created_at DESC').all(userId).map(present);
export const getProgram = (userId, id) => present(findProgram(userId, id));

function clean(input) {
  const inScope = parseScope(input.inScope);
  if (!inScope.length) throw wrong('inScope', 'Add at least one address that is in scope.');
  const outOfScope = parseScope(input.outOfScope, 'outOfScope');
  return [
    input.name, input.platform, checkPolicy(input.platform, input.policyUrl, inScope), JSON.stringify(inScope), JSON.stringify(outOfScope),
    input.automation ? 'allowed' : 'none', input.maxRps, input.headerName || null, input.headerValue || null, now(),
  ];
}

export function addProgram(user, input) {
  if (!user.email_verified_at) throw new AppError(403, 'email_unverified', 'Verify your email address before you add a program.');
  const values = clean(input);
  requireRoom(user.id, 'programs');
  const id = randomUUID();
  sql(`INSERT INTO programs (name, platform, policy_url, in_scope, out_of_scope, automation, max_rps, header_name, header_value, confirmed_at, id, user_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(...values, id, user.id, now());
  audit(user.id, 'program.added', input.name);
  return getProgram(user.id, id);
}

export function updateProgram(userId, id, input) {
  findProgram(userId, id);
  sql(`UPDATE programs SET name = ?, platform = ?, policy_url = ?, in_scope = ?, out_of_scope = ?, automation = ?, max_rps = ?,
    header_name = ?, header_value = ?, confirmed_at = ? WHERE id = ?`).run(...clean(input), id);
  audit(userId, 'program.changed', input.name);
  return getProgram(userId, id);
}

export function deleteProgram(userId, id) {
  const row = findProgram(userId, id);
  sql('DELETE FROM programs WHERE id = ?').run(id);
  audit(userId, 'program.removed', row.name);
}

/** "May I test this address?" Answers from the saved scope; sends nothing. */
export function checkAddress(userId, id, input) {
  const row = findProgram(userId, id);
  parseTarget(input); // same readable errors as a scan
  const text = input.trim();
  return scopeOf(row).explain(new URL(/^[a-z]+:\/\//i.test(text) ? text : `http://${text}`));
}

/** Narrows a scan target to what the program allows, or refuses it. */
export function applyProgram(userId, id, target) {
  const row = findProgram(userId, id);
  if (row.automation !== 'allowed') {
    throw new AppError(403, 'automation_forbidden', `${row.name} does not allow automated scanning. You can still use its scope check and reports.`);
  }
  const scope = scopeOf(row);
  const startPath = scope.startPath(target.label);
  if (startPath === null) throw new AppError(403, 'out_of_scope', `${target.label} is not in the scope of ${row.name}.`);
  return {
    ...target, scope, startPath, maxRps: row.max_rps,
    headers: row.header_name ? { [row.header_name.toLowerCase()]: row.header_value } : {},
  };
}
