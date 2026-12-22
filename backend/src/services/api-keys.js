import { randomUUID } from 'node:crypto';
import { audit, now, sql } from '../db.js';
import { notFound } from '../errors.js';
import { randomToken, sha256 } from './crypto.js';
import { requireRoom } from './plans.js';

/** Keys for scripts and CI. The full key is shown once; only its hash is stored. */
export const KEY_PREFIX = 'rxk_';
const present = (k) => ({ id: k.id, name: k.name, hint: k.hint, scope: k.scope, createdAt: k.created_at, lastUsedAt: k.last_used_at });

export const listKeys = (userId) => sql('SELECT * FROM api_keys WHERE user_id = ? ORDER BY created_at DESC').all(userId).map(present);

export function createKey(userId, { name, scope }) {
  requireRoom(userId, 'apiKeys');
  const key = KEY_PREFIX + randomToken();
  const id = randomUUID();
  sql('INSERT INTO api_keys (id, user_id, name, hint, scope, key_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, userId, name, `${key.slice(0, 8)}…${key.slice(-4)}`, scope, sha256(key), now());
  audit(userId, 'key.created', name);
  return { key, ...present(sql('SELECT * FROM api_keys WHERE id = ?').get(id)) };
}

export function deleteKey(userId, id) {
  const row = sql('DELETE FROM api_keys WHERE id = ? AND user_id = ? RETURNING name').get(id, userId);
  if (!row) throw notFound('This API key');
  audit(userId, 'key.deleted', row.name);
}

export function readKey(key) {
  return sql('UPDATE api_keys SET last_used_at = ? WHERE key_hash = ? RETURNING *').get(now(), sha256(key)) ?? null;
}
