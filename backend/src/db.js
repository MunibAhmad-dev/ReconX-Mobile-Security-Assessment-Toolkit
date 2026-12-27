import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

if (config.databaseFile !== ':memory:') mkdirSync(dirname(config.databaseFile), { recursive: true });

export const db = new DatabaseSync(config.databaseFile);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    organization TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    scan_counter INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS refresh_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    family TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS refresh_family ON refresh_tokens(family);

  CREATE TABLE IF NOT EXISTS targets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    host TEXT NOT NULL,
    token TEXT NOT NULL,
    verified_at TEXT,
    verified_by TEXT,
    monitor TEXT NOT NULL DEFAULT 'off',
    next_run_at TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, host)
  );

  CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    host TEXT NOT NULL,
    modules TEXT NOT NULL,
    status TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    error TEXT,
    score INTEGER,
    grade TEXT,
    result TEXT,
    created_at TEXT NOT NULL,
    finished_at TEXT
  );
  CREATE INDEX IF NOT EXISTS scans_user ON scans(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS findings (
    scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    id TEXT NOT NULL,
    position INTEGER NOT NULL,
    severity TEXT NOT NULL,
    data TEXT NOT NULL,
    reviewed_at TEXT,
    PRIMARY KEY (scan_id, id)
  );

  CREATE TABLE IF NOT EXISTS shares (
    token_hash TEXT PRIMARY KEY,
    scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    scan_id TEXT REFERENCES scans(id) ON DELETE CASCADE,
    level TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    detail TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

/**
 * Changes made after the first release. Each entry runs once, in order, and the
 * number of finished entries is kept in the database file itself.
 */
const MIGRATIONS = [
  `
  ALTER TABLE users ADD COLUMN email_verified_at TEXT;
  ALTER TABLE users ADD COLUMN email_alerts INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE users ADD COLUMN totp_secret TEXT;
  ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE users ADD COLUMN totp_last_step INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT 'free';
  ALTER TABLE users ADD COLUMN plan_expires_at TEXT;

  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
  );
  INSERT INTO sessions (id, user_id, device, created_at, last_seen_at)
    SELECT family, user_id, 'Earlier sign-in', MIN(expires_at), MIN(expires_at) FROM refresh_tokens GROUP BY family;
  UPDATE sessions SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), last_seen_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');

  CREATE TABLE email_codes (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    PRIMARY KEY (user_id, purpose)
  );

  CREATE TABLE recovery_codes (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    PRIMARY KEY (user_id, code_hash)
  );

  CREATE TABLE api_keys (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    hint TEXT NOT NULL,
    scope TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    last_used_at TEXT
  );

  CREATE TABLE webhooks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    secret TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    failures INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE webhook_deliveries (
    id TEXT PRIMARY KEY,
    webhook_id TEXT NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
    event TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    response TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_try_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX deliveries_due ON webhook_deliveries(status, next_try_at);

  CREATE TABLE feed_cache (
    key TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  );
  `,

  // 2: bug bounty programs, triage and report drafts
  `
  ALTER TABLE users ADD COLUMN purpose TEXT;
  ALTER TABLE users ADD COLUMN rules_accepted_at TEXT;

  CREATE TABLE programs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    platform TEXT NOT NULL,
    policy_url TEXT NOT NULL,
    in_scope TEXT NOT NULL,
    out_of_scope TEXT NOT NULL,
    automation TEXT NOT NULL,
    max_rps INTEGER NOT NULL,
    header_name TEXT,
    header_value TEXT,
    confirmed_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX programs_user ON programs(user_id);

  ALTER TABLE scans ADD COLUMN program_id TEXT REFERENCES programs(id) ON DELETE SET NULL;
  ALTER TABLE findings ADD COLUMN status TEXT NOT NULL DEFAULT 'new';
  ALTER TABLE findings ADD COLUMN note TEXT NOT NULL DEFAULT '';
  UPDATE findings SET status = 'accepted' WHERE reviewed_at IS NOT NULL;

  CREATE TABLE submissions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    program_id TEXT REFERENCES programs(id) ON DELETE SET NULL,
    scan_id TEXT REFERENCES scans(id) ON DELETE SET NULL,
    finding_id TEXT,
    host TEXT NOT NULL,
    title TEXT NOT NULL,
    severity TEXT NOT NULL,
    vrt TEXT,
    priority INTEGER,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    reference TEXT NOT NULL DEFAULT '',
    reward INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX submissions_user ON submissions(user_id, updated_at DESC);
  `,
];
const { user_version: applied } = db.prepare('PRAGMA user_version').get();
const inUse = db.prepare('SELECT 1 FROM users LIMIT 1').get();
if (applied < MIGRATIONS.length && inUse && config.databaseFile !== ':memory:') {
  // Keep a copy from before the upgrade, so it can always be undone.
  const copy = `${config.databaseFile}.before-v${MIGRATIONS.length}`;
  if (!existsSync(copy)) db.prepare('VACUUM INTO ?').run(copy);
}
for (let v = applied; v < MIGRATIONS.length; v++) {
  db.exec(`BEGIN; ${MIGRATIONS[v]}; PRAGMA user_version = ${v + 1}; COMMIT;`);
}

const cache = new Map();
/** Prepared statement, compiled once. Values are always bound, never concatenated. */
export function sql(text) {
  let stmt = cache.get(text);
  if (!stmt) cache.set(text, (stmt = db.prepare(text)));
  return stmt;
}

export function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export const now = () => new Date().toISOString();

export function audit(userId, action, detail = '') {
  sql('INSERT INTO audit_log (user_id, action, detail, created_at) VALUES (?, ?, ?, ?)').run(
    userId, action, detail, now(),
  );
}
