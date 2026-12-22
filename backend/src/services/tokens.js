import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { now, sql } from '../db.js';
import { AppError, notFound } from '../errors.js';
import { randomToken, sha256 } from './crypto.js';

const signed = (claims, options) => jwt.sign(claims, config.jwtSecret, { algorithm: 'HS256', issuer: 'reconx', ...options });
function read(token, audience) {
  try {
    return jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'], issuer: 'reconx', audience });
  } catch {
    return null;
  }
}

/** Returns { userId, sessionId } if the token is valid and its session was not ended. */
export function readAccessToken(token) {
  const claims = read(token, 'api');
  const open = claims && sql('SELECT 1 FROM sessions WHERE id = ? AND user_id = ?').get(claims.sid, claims.sub);
  return open ? { userId: claims.sub, sessionId: claims.sid } : null;
}

/** Proves that the password was correct while the second factor is still missing. */
export const issueChallenge = (userId) => signed({}, { subject: userId, audience: '2fa', expiresIn: '5m' });
export const readChallenge = (token) => read(token, '2fa')?.sub ?? null;

/** Short-lived access token + long-lived refresh token (only its hash is stored). */
function issueTokens(userId, sessionId) {
  const refreshToken = randomToken();
  const expires = new Date(Date.now() + config.refreshTokenDays * 864e5).toISOString();
  sql('INSERT INTO refresh_tokens (token_hash, user_id, family, expires_at) VALUES (?, ?, ?, ?)')
    .run(sha256(refreshToken), userId, sessionId, expires);
  return { accessToken: signed({ sid: sessionId }, { subject: userId, audience: 'api', expiresIn: `${config.accessTokenMinutes}m` }), refreshToken };
}

export function startSession(userId, device) {
  sql('DELETE FROM refresh_tokens WHERE expires_at < ?').run(now());
  sql('DELETE FROM sessions WHERE id NOT IN (SELECT family FROM refresh_tokens)').run();
  const id = randomUUID();
  sql('INSERT INTO sessions (id, user_id, device, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)').run(id, userId, device, now(), now());
  return issueTokens(userId, id);
}

function end(sessionId) {
  sql('DELETE FROM refresh_tokens WHERE family = ?').run(sessionId);
  sql('DELETE FROM sessions WHERE id = ?').run(sessionId);
}

/** Each refresh token works once. Seeing it twice means it was stolen: end that session. */
export function rotateRefreshToken(refreshToken) {
  const row = sql('SELECT * FROM refresh_tokens WHERE token_hash = ?').get(sha256(refreshToken));
  const expired = new AppError(401, 'session_expired', 'Your session has expired. Please sign in again.');
  if (!row || row.expires_at < now()) throw expired;
  if (row.used) {
    end(row.family);
    throw expired;
  }
  sql('UPDATE refresh_tokens SET used = 1 WHERE token_hash = ?').run(row.token_hash);
  sql('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(now(), row.family);
  return { userId: row.user_id, ...issueTokens(row.user_id, row.family) };
}

export function revokeByToken(refreshToken) {
  const row = sql('SELECT family FROM refresh_tokens WHERE token_hash = ?').get(sha256(refreshToken));
  if (row) end(row.family);
}

export const listSessions = (userId, current) =>
  sql('SELECT * FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC').all(userId).map((s) => ({
    id: s.id, device: s.device, createdAt: s.created_at, lastSeenAt: s.last_seen_at, current: s.id === current,
  }));

export function endSession(userId, id) {
  if (!sql('SELECT 1 FROM sessions WHERE id = ? AND user_id = ?').get(id, userId)) throw notFound('This session');
  end(id);
}

/** Ends every session of the account, except `keep` when given. */
export function endOtherSessions(userId, keep = null) {
  const others = sql('SELECT id FROM sessions WHERE user_id = ?').all(userId).filter((s) => s.id !== keep);
  others.forEach((s) => end(s.id));
  return others.length;
}
