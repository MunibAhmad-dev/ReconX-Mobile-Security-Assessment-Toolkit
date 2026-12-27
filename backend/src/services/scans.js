import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { config } from '../config.js';
import { audit, now, sql, transaction } from '../db.js';
import { AppError, notFound } from '../errors.js';
import { mayRun, runScan, selectModules } from '../scanner/engine.js';
import { MODULES } from '../scanner/modules.js';
import { ratingOf } from '../scanner/rating.js';
import { owaspCoverage } from '../scanner/rules.js';
import { parseTarget } from '../scanner/target.js';
import { notify } from './notifications.js';
import { planOf, requireRoom } from './plans.js';
import { applyProgram } from './programs.js';
import { isVerified } from './targets.js';
import { lookupVulnerabilities } from './vulnerabilities.js';
import { randomToken, sha256 } from './crypto.js';
import { publish } from './webhooks.js';

/** Scans running right now: id → { controller, emitter, state, userId }. */
const active = new Map();

const displayId = (n) => `RX-${String(n).padStart(4, '0')}`;
const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];

function countFindings(scanId) {
  const rows = sql('SELECT severity, COUNT(*) AS n FROM findings WHERE scan_id = ? GROUP BY severity').all(scanId);
  return Object.fromEntries(SEVERITIES.map((s) => [s, rows.find((r) => r.severity === s)?.n ?? 0]));
}

export const summary = (row) => ({
  id: row.id, number: displayId(row.number), host: row.host, status: row.status, source: row.source, error: row.error,
  score: row.score, grade: row.grade, counts: countFindings(row.id), modules: JSON.parse(row.modules),
  createdAt: row.created_at, finishedAt: row.finished_at, programId: row.program_id,
});

export function findScan(userId, id) {
  const row = sql('SELECT * FROM scans WHERE id = ? AND user_id = ?').get(id, userId);
  if (!row) throw notFound('This assessment');
  return row;
}

const readFindings = (scanId) =>
  sql('SELECT data, reviewed_at, status, note FROM findings WHERE scan_id = ? ORDER BY position').all(scanId)
    .map((f) => ({ ...JSON.parse(f.data), reviewed: !!f.reviewed_at, status: f.status, note: f.note, rating: ratingOf(JSON.parse(f.data).id) }));

/** Full scan: summary + findings + module results. `live` is set while it runs. */
export function details(row) {
  const result = row.result ? JSON.parse(row.result) : {};
  const findings = readFindings(row.id);
  return {
    ...summary(row), ...result, findings, owasp: owaspCoverage(findings, result.categories ?? [], result.steps),
    live: active.get(row.id)?.state ?? null,
  };
}

export const listScans = (userId) =>
  sql('SELECT * FROM scans WHERE user_id = ? ORDER BY created_at DESC, number DESC LIMIT 200').all(userId).map(summary);

/** The API description used last time, so monitoring finds it again. */
function knownSpec(userId, host) {
  const row = sql("SELECT json_extract(result, '$.sections.apis.spec') AS spec FROM scans WHERE user_id = ? AND host = ? AND json_extract(result, '$.sections.apis.spec') IS NOT NULL ORDER BY created_at DESC LIMIT 1").get(userId, host);
  return row?.spec ?? null;
}

export function startScan(userId, { target: input, modules: ids, source = 'manual', programId = null, apiSpec = null }) {
  const parsed = parseTarget(input);
  const target = { ...(programId ? applyProgram(userId, programId, parsed) : parsed), apiSpec: apiSpec || (ids.includes('apis') ? knownSpec(userId, parsed.label) : null) };
  const demo = !config.ownerCheck && source === 'manual' && !programId; // see config.js
  const verified = isVerified(userId, target) || demo;
  const modules = selectModules(ids, verified, !!programId);
  const refused = MODULES.filter((m) => ids.includes(m.id) && !mayRun(m, verified, !!programId));
  if (refused.length) {
    throw new AppError(403, 'not_verified', `Verify that you own ${target.label} before running: ${refused.map((m) => m.title).join(', ')}.`);
  }
  if ([...active.values()].some((a) => a.userId === userId)) {
    throw new AppError(409, 'scan_running', 'Another assessment is still running. Wait for it to finish or stop it.');
  }
  if (!target.lab) {
    const user = sql('SELECT email_verified_at FROM users WHERE id = ?').get(userId);
    if ((config.requireVerifiedEmail || programId) && !user.email_verified_at) throw new AppError(403, 'email_unverified', 'Verify your email address before you assess a public website.');
    requireRoom(userId, 'scans');
  }
  // A safety limit on top of the plan.
  const dayAgo = new Date(Date.now() - 864e5).toISOString();
  const { n } = sql("SELECT COUNT(*) AS n FROM audit_log WHERE user_id = ? AND action = 'scan.started' AND created_at > ?").get(userId, dayAgo);
  if (n >= config.maxScansPerDay) throw new AppError(429, 'daily_limit', `You have reached the limit of ${config.maxScansPerDay} assessments per day.`);

  const id = randomUUID();
  const row = transaction(() => {
    const { scan_counter: number } = sql('UPDATE users SET scan_counter = scan_counter + 1 WHERE id = ? RETURNING scan_counter').get(userId);
    sql('INSERT INTO scans (id, user_id, number, host, modules, status, source, program_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, userId, number, target.label, JSON.stringify(modules.map((m) => m.id)), 'running', source, programId, now());
    audit(userId, 'scan.started', `${target.label} (${source})`);
    return findScan(userId, id);
  });

  const entry = {
    userId, controller: new AbortController(), emitter: new EventEmitter().setMaxListeners(0),
    state: { progress: 0, steps: [], log: [] },
  };
  active.set(id, entry);
  // Runs in the background; the request that started it returns immediately.
  entry.done = execute(row, target, modules, entry);
  return summary(row);
}

async function execute(row, target, modules, entry) {
  let status = 'complete';
  let error = null;
  let result = null;
  try {
    result = await runScan({
      target, modules, lookup: lookupVulnerabilities, pageLimit: planOf(row.user_id).pagesPerScan, signal: AbortSignal.any([entry.controller.signal, AbortSignal.timeout(900_000)]),
      onChange: (state) => { entry.state = state; entry.emitter.emit('change'); },
    });
  } catch (e) {
    const stopped = entry.controller.signal.aborted;
    status = stopped ? 'stopped' : 'failed';
    error = stopped ? 'Stopped by the user.' : e.name === 'TimeoutError' ? 'The assessment took too long.' : e.message;
  }
  try {
    // The account or scan may have been deleted while this was running.
    if (sql('SELECT 1 FROM scans WHERE id = ?').get(row.id)) {
      save(row, status, error, result);
      publish(row.user_id, `scan.${status}`, { scan: summary(findScan(row.user_id, row.id)) });
    }
  } catch (e) {
    console.error('Saving scan failed', e);
  } finally {
    active.delete(row.id);
    entry.emitter.emit('change');
  }
}

function save(row, status, error, result) {
  transaction(() => {
    const { findings = [], score = null, grade = null, ...rest } = result ?? {};
    sql('UPDATE scans SET status = ?, error = ?, score = ?, grade = ?, result = ?, finished_at = ? WHERE id = ?')
      .run(status, error, score, grade, result ? JSON.stringify(rest) : null, now(), row.id);
    findings.forEach((f, i) => sql('INSERT OR IGNORE INTO findings (scan_id, id, position, severity, data) VALUES (?, ?, ?, ?, ?)')
      .run(row.id, f.id, i, f.severity, JSON.stringify(f)));
    keepDecisions(row);
    audit(row.user_id, `scan.${status}`, row.host);
    if (row.source === 'monitor') reportMonitorResult(row, status, error);
  });
}

/**
 * Decisions carry over to the next scan of the same host, so nobody has to judge
 * the same finding twice. A problem that got worse, or came back after it was
 * marked as fixed, starts again as new.
 */
function keepDecisions(row) {
  const previous = sql("SELECT id FROM scans WHERE user_id = ? AND host = ? AND status = 'complete' AND id <> ? ORDER BY created_at DESC, number DESC LIMIT 1")
    .get(row.user_id, row.host, row.id);
  if (!previous) return;
  for (const old of sql("SELECT id, severity, status, note, reviewed_at FROM findings WHERE scan_id = ? AND (status <> 'new' OR note <> '')").all(previous.id)) {
    const current = sql('SELECT severity FROM findings WHERE scan_id = ? AND id = ?').get(row.id, old.id);
    if (!current) continue;
    const again = old.status === 'fixed' || SEVERITIES.indexOf(current.severity) < SEVERITIES.indexOf(old.severity);
    sql('UPDATE findings SET status = ?, note = ?, reviewed_at = ? WHERE scan_id = ? AND id = ?')
      .run(again ? 'new' : old.status, old.note, again ? null : old.reviewed_at, row.id, old.id);
  }
}

/** Tells the owner what changed since the previous scan of the same host. */
function reportMonitorResult(row, status, error) {
  if (status !== 'complete') {
    return notify(row.user_id, row.id, 'warning', `${row.host} could not be checked`, error ?? 'The scheduled check failed.');
  }
  const current = findScan(row.user_id, row.id);
  const previous = sql("SELECT * FROM scans WHERE user_id = ? AND host = ? AND status = 'complete' AND id <> ? ORDER BY created_at DESC LIMIT 1")
    .get(row.user_id, row.host, row.id);
  if (!previous) return notify(row.user_id, row.id, 'info', `Monitoring started for ${row.host}`, `First score: ${current.score}.`);
  const { introduced, resolved, scoreChange } = diff(previous, current);
  if (!introduced.length && !resolved.length) return;
  const parts = [`Score ${previous.score} → ${current.score}.`];
  if (introduced.length) parts.push(`New: ${introduced.map((f) => f.title).join(', ')}.`);
  if (resolved.length) parts.push(`Fixed: ${resolved.map((f) => f.title).join(', ')}.`);
  publish(row.user_id, 'monitor.changed', {
    scan: summary(current), previousScore: previous.score,
    introduced: introduced.map((f) => ({ id: f.id, title: f.title, severity: f.severity })), resolved: resolved.map((f) => ({ id: f.id, title: f.title })),
  });
  const worse = introduced.length > 0 || scoreChange < 0;
  notify(row.user_id, row.id, worse ? 'warning' : 'success', worse ? `${row.host} needs attention` : `${row.host} improved`, parts.join(' '));
}

/**
 * Findings are matched by rule id. A finding that disappeared is only "resolved"
 * if the newer scan finished the same module; otherwise it was "not checked".
 */
function diff(base, latest) {
  const before = readFindings(base.id);
  const after = readFindings(latest.id);
  const ids = (list) => new Set(list.map((f) => f.id));
  const [b, a] = [ids(before), ids(after)];
  const checked = new Set(JSON.parse(latest.result).steps.filter((s) => s.status === 'done' && !s.partial).map((s) => s.id));
  const gone = before.filter((f) => !a.has(f.id));
  return {
    scoreChange: latest.score - base.score,
    introduced: after.filter((f) => !b.has(f.id)),
    resolved: gone.filter((f) => checked.has(f.module)),
    notChecked: gone.filter((f) => !checked.has(f.module)),
    unchanged: after.filter((f) => b.has(f.id)),
  };
}

export function compareScans(userId, baseId, latestId) {
  const [base, latest] = [findScan(userId, baseId), findScan(userId, latestId)];
  if (base.status !== 'complete' || latest.status !== 'complete') {
    throw new AppError(422, 'not_complete', 'Only finished assessments can be compared.');
  }
  return { base: summary(base), latest: summary(latest), ...diff(base, latest) };
}

export function stopScan(userId, id) {
  findScan(userId, id);
  active.get(id)?.controller.abort();
  return active.get(id)?.done;
}

/** Calls `onState` now and after every change until the scan ends. Returns an unsubscribe function. */
export function watchScan(row, onState, onEnd) {
  const entry = active.get(row.id);
  if (!entry) { onEnd(); return () => {}; }
  const listener = () => (active.has(row.id) ? onState(entry.state) : onEnd());
  entry.emitter.on('change', listener);
  onState(entry.state);
  return () => entry.emitter.off('change', listener);
}

/** new and confirmed are open; every other status needs no more work. */
export const FINDING_STATUSES = ['new', 'confirmed', 'reported', 'fixed', 'accepted', 'false_positive'];
const OPEN = ['new', 'confirmed'];

export function triageFinding(userId, scanId, findingId, { status, note }) {
  findScan(userId, scanId);
  const row = sql('SELECT status, note, reviewed_at FROM findings WHERE scan_id = ? AND id = ?').get(scanId, findingId);
  if (!row) throw notFound('This finding');
  const next = status ?? row.status;
  sql('UPDATE findings SET status = ?, note = ?, reviewed_at = ? WHERE scan_id = ? AND id = ?')
    .run(next, note ?? row.note, OPEN.includes(next) ? null : row.reviewed_at ?? now(), scanId, findingId);
}

export async function deleteScans(userId, id) {
  if (id) findScan(userId, id);
  const running = [...active].filter(([key, a]) => a.userId === userId && (!id || key === id)).map(([, a]) => a);
  running.forEach((a) => a.controller.abort());
  await Promise.all(running.map((a) => a.done));
  const { changes } = id
    ? sql('DELETE FROM scans WHERE user_id = ? AND id = ?').run(userId, id)
    : sql('DELETE FROM scans WHERE user_id = ?').run(userId);
  audit(userId, 'scan.deleted', `${changes} removed`);
  return Number(changes);
}

export function createShare(userId, scanId, days = 7) {
  const row = findScan(userId, scanId);
  if (row.status !== 'complete') throw new AppError(422, 'not_complete', 'Only finished assessments can be shared.');
  const token = randomToken();
  const expiresAt = new Date(Date.now() + days * 864e5).toISOString();
  sql('INSERT INTO shares (token_hash, scan_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), scanId, expiresAt);
  audit(userId, 'report.shared', `${displayId(row.number)} ${row.host}`);
  return { url: `${config.publicUrl}/r/${token}`, expiresAt };
}

export function findShared(token) {
  const row = sql('SELECT s.* FROM shares x JOIN scans s ON s.id = x.scan_id WHERE x.token_hash = ? AND x.expires_at > ?').get(sha256(token), now());
  return row && details(row);
}

export function dashboard(userId) {
  const done = sql("SELECT * FROM scans WHERE user_id = ? AND status = 'complete' ORDER BY created_at DESC, number DESC").all(userId);
  // Only the newest scan of each host describes the current situation.
  const latest = [...new Map(done.toReversed().map((r) => [r.host, r])).values()];
  const open = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  for (const r of latest) {
    for (const f of sql('SELECT severity FROM findings WHERE scan_id = ? AND reviewed_at IS NULL').all(r.id)) open[f.severity]++;
  }
  return {
    scans: done.length, targets: latest.length, open,
    averageScore: latest.length ? Math.round(latest.reduce((s, r) => s + r.score, 0) / latest.length) : null,
    trend: done.slice(0, 12).reverse().map((r) => ({ host: r.host, score: r.score, at: r.created_at })),
    unread: sql('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0').get(userId).n,
  };
}

/** Scans that were running when the server stopped can never finish. */
export function recoverInterrupted() {
  sql("UPDATE scans SET status = 'failed', error = 'The server restarted during this assessment.', finished_at = ? WHERE status = 'running'").run(now());
}

export async function stopAll() {
  const all = [...active.values()];
  all.forEach((a) => a.controller.abort());
  await Promise.all(all.map((a) => a.done));
}
