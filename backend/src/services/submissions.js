import { randomUUID } from 'node:crypto';
import { audit, now, sql, transaction } from '../db.js';
import { AppError, notFound } from '../errors.js';
import { ratingOf } from '../scanner/rating.js';
import { parseTarget } from '../scanner/target.js';
import { checkAddress, findProgram } from './programs.js';
import { details, findScan, triageFinding } from './scans.js';

/** Report drafts. ReconX never sends one: the user submits it on the platform. */
export const SUBMISSION_STATUSES = ['draft', 'submitted', 'accepted', 'resolved', 'duplicate', 'rejected'];

const present = (row) => ({
  id: row.id, programId: row.program_id, scanId: row.scan_id, findingId: row.finding_id, host: row.host, title: row.title,
  severity: row.severity, vrt: row.vrt, priority: row.priority, body: row.body, status: row.status, reference: row.reference,
  reward: row.reward, createdAt: row.created_at, updatedAt: row.updated_at,
  programName: row.program_id ? sql('SELECT name FROM programs WHERE id = ?').get(row.program_id)?.name ?? null : null,
});

function find(userId, id) {
  const row = sql('SELECT * FROM submissions WHERE id = ? AND user_id = ?').get(id, userId);
  if (!row) throw notFound('This report');
  return row;
}

export function listSubmissions(userId) {
  const rows = sql('SELECT * FROM submissions WHERE user_id = ? ORDER BY updated_at DESC').all(userId);
  const count = (...s) => rows.filter((r) => s.includes(r.status)).length;
  const decided = count('accepted', 'resolved', 'duplicate', 'rejected');
  return {
    submissions: rows.map(present),
    stats: {
      open: count('draft', 'submitted'), accepted: count('accepted', 'resolved'), rewards: rows.reduce((n, r) => n + r.reward, 0),
      acceptance: decided ? Math.round((count('accepted', 'resolved') / decided) * 100) : null,
    },
  };
}

/** What to look at before sending, worked out from the saved data. */
function reviewPoints(row) {
  const points = [];
  const add = (ok, text) => points.push({ ok, text });
  if (row.program_id) {
    const { allowed, reason } = checkAddress(row.user_id, row.program_id, row.host);
    add(allowed, reason);
  } else add(false, 'No program is linked to this report.');
  if (row.priority === 5) add(false, 'Usually rated P5 (informational). Many programs do not accept this.');
  else add(true, row.priority ? `Usually rated P${row.priority}.` : 'The rating depends on the impact you can show.');
  const same = sql('SELECT COUNT(*) AS n FROM submissions WHERE user_id = ? AND host = ? AND finding_id = ? AND id <> ?').get(row.user_id, row.host, row.finding_id, row.id).n;
  add(!same, same ? 'You already have another report about this finding.' : 'You have no other report about this finding.');
  const open = row.body.includes(TODO);
  add(!open, open ? 'Some parts still need your own words.' : 'Every part is filled in.');
  return points;
}

export const getSubmission = (userId, id) => {
  const row = find(userId, id);
  return { ...present(row), review: reviewPoints(row) };
};

const TODO = '[Add:';
function write(scan, f, note, rating) {
  return `## Summary
${f.title} on ${scan.host}.

${f.detail}

## Affected address
${scan.host} (${f.affected})

## Classification
${rating ? `${rating.name}${rating.priority ? ` (usually P${rating.priority})` : ''}\n` : ''}${f.reference}

## What was observed
\`\`\`
${f.evidence}
\`\`\`
Seen on ${scan.createdAt.slice(0, 10)} with ReconX ${scan.number}.

## How to confirm
${note || `${TODO} the steps you followed to confirm this yourself]`}

## Impact
${TODO} what this means for this company and its users]

## Suggested fix
${f.recommendation}
`;
}

export function createSubmission(userId, { scanId, findingId }) {
  const row = findScan(userId, scanId);
  const scan = details(row);
  const finding = scan.findings.find((f) => f.id === findingId);
  if (!finding) throw notFound('This finding');
  const old = sql("SELECT id FROM submissions WHERE scan_id = ? AND finding_id = ? AND status = 'draft'").get(scanId, findingId);
  if (old) return getSubmission(userId, old.id);
  const rating = ratingOf(findingId);
  const id = randomUUID();
  sql(`INSERT INTO submissions (id, user_id, program_id, scan_id, finding_id, host, title, severity, vrt, priority, body, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, userId, row.program_id, scanId, findingId, scan.host, `${finding.title} on ${scan.host}`, finding.severity, rating?.name ?? null, rating?.priority ?? null,
      write(scan, finding, finding.note, rating), now(), now());
  audit(userId, 'report.drafted', `${scan.host}: ${finding.title}`.slice(0, 200));
  return getSubmission(userId, id);
}

export function updateSubmission(userId, id, changes) {
  const row = find(userId, id);
  const next = { ...row, ...changes };
  if (row.status === 'draft' && next.status !== 'draft' && next.body.includes(TODO)) {
    throw new AppError(422, 'not_ready', 'Fill in the parts marked "[Add: …]" first.');
  }
  transaction(() => {
    sql('UPDATE submissions SET title = ?, body = ?, status = ?, reference = ?, reward = ?, updated_at = ? WHERE id = ?')
      .run(next.title, next.body, next.status, next.reference, next.reward, now(), id);
    if (row.status === 'draft' && next.status !== 'draft' && row.scan_id) triageFinding(userId, row.scan_id, row.finding_id, { status: 'reported' });
    if (row.status !== next.status) audit(userId, 'report.status', `${row.host}: ${next.status}`);
  });
  return getSubmission(userId, id);
}

export function deleteSubmission(userId, id) {
  find(userId, id);
  sql('DELETE FROM submissions WHERE id = ?').run(id);
}
