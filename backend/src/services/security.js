import { randomBytes, randomInt } from 'node:crypto';
import { audit, now, sql, transaction } from '../db.js';
import { AppError } from '../errors.js';
import { base32, codeHash, matchTotp, open, same, seal } from './crypto.js';
import { sendMail } from './mailer.js';
import { endOtherSessions } from './tokens.js';
import { findByEmail, findUser, hashPassword, passwordMatches } from './users.js';

/** Email verification, password recovery and two-factor authentication. */
const CODE_MINUTES = 15;
const MAX_ATTEMPTS = 5;
const badCode = () => new AppError(422, 'bad_code', 'The code is wrong or has expired.', { code: 'Check the code' });
const setPassword = (id, hash) => sql('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, id);

export async function requirePassword(user, password) {
  if (!(await passwordMatches(user, password))) throw new AppError(403, 'wrong_password', 'The password is incorrect.', { current: 'Incorrect password' });
}

// ── Codes sent by email ──────────────────────────────────────
/** Creates a new code. Returns null if one was sent less than a minute ago. */
function createCode(userId, purpose) {
  const last = sql('SELECT sent_at FROM email_codes WHERE user_id = ? AND purpose = ?').get(userId, purpose);
  if (last && Date.now() - Date.parse(last.sent_at) < 60_000) return null;
  const code = String(randomInt(1e8)).padStart(8, '0');
  sql('INSERT OR REPLACE INTO email_codes (user_id, purpose, code_hash, sent_at, expires_at) VALUES (?, ?, ?, ?, ?)')
    .run(userId, purpose, codeHash(`${userId}:${purpose}:${code}`), now(), new Date(Date.now() + CODE_MINUTES * 60_000).toISOString());
  return code;
}

/** A code works once and stops working after five wrong guesses. */
function useCode(userId, purpose, code) {
  const row = sql('UPDATE email_codes SET attempts = attempts + 1 WHERE user_id = ? AND purpose = ? RETURNING *').get(userId, purpose);
  if (!row || row.expires_at < now() || row.attempts > MAX_ATTEMPTS || !same(row.code_hash, codeHash(`${userId}:${purpose}:${code}`))) throw badCode();
  sql('DELETE FROM email_codes WHERE user_id = ? AND purpose = ?').run(userId, purpose);
}

export function sendVerification(user) {
  if (user.email_verified_at) return;
  const code = createCode(user.id, 'verify');
  if (!code) throw new AppError(429, 'too_many_attempts', 'A code was just sent. Wait a minute before asking for another.');
  sendMail(user.email, `${code} is your ReconX code`, [`Your verification code is ${code}.`, `It works for ${CODE_MINUTES} minutes. If you did not create a ReconX account, ignore this email.`]);
}

export function verifyEmail(user, code) {
  if (!user.email_verified_at) {
    useCode(user.id, 'verify', code);
    sql('UPDATE users SET email_verified_at = ? WHERE id = ?').run(now(), user.id);
    audit(user.id, 'account.email_verified');
  }
  return findUser(user.id);
}

/** Says nothing about whether the account exists. */
export function requestPasswordReset(email) {
  const user = findByEmail(email);
  const code = user && createCode(user.id, 'reset');
  if (code) sendMail(user.email, `${code} is your ReconX password code`, [`Use the code ${code} to choose a new password.`, `It works for ${CODE_MINUTES} minutes. If you did not ask for this, ignore this email; your password stays the same.`]);
}

export async function resetPassword({ email, code, password }) {
  const hash = await hashPassword(password); // first, so the time does not reveal whether the account exists
  const user = findByEmail(email);
  if (!user) throw badCode();
  useCode(user.id, 'reset', code);
  transaction(() => {
    setPassword(user.id, hash);
    // Receiving the code also proves that the address belongs to this person.
    sql('UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?').run(now(), user.id);
    endOtherSessions(user.id);
    audit(user.id, 'account.password_reset');
  });
  passwordChanged(user);
}

export async function changePassword(user, sessionId, { current, password }) {
  await requirePassword(user, current);
  setPassword(user.id, await hashPassword(password));
  endOtherSessions(user.id, sessionId);
  audit(user.id, 'account.password_changed');
  passwordChanged(user);
}

const passwordChanged = (user) => sendMail(user.email, 'Your ReconX password was changed', ['Your password was changed and other devices were signed out.', 'If this was not you, choose "Forgot password" in the app now.']);

// ── Two-factor authentication ────────────────────────────────
export function setupTwoFactor(user) {
  if (user.totp_enabled) throw new AppError(409, 'already_enabled', 'Two-factor authentication is already on.');
  const secret = base32(randomBytes(20));
  sql('UPDATE users SET totp_secret = ?, totp_last_step = 0 WHERE id = ?').run(seal(secret), user.id);
  return { secret, url: `otpauth://totp/ReconX:${encodeURIComponent(user.email)}?secret=${secret}&issuer=ReconX` };
}

/** Accepts each code once, so a code seen by someone else cannot be used again. */
function useTotp(user, code) {
  if (!user.totp_secret) return false;
  const step = matchTotp(open(user.totp_secret), code, user.totp_last_step);
  return step !== null && sql('UPDATE users SET totp_last_step = ? WHERE id = ? AND totp_last_step < ?').run(step, user.id, step).changes === 1;
}

export function enableTwoFactor(user, code) {
  if (user.totp_enabled) throw new AppError(409, 'already_enabled', 'Two-factor authentication is already on.');
  if (!useTotp(user, code)) throw badCode();
  const codes = Array.from({ length: 8 }, () => randomBytes(5).toString('hex').replace(/(.{5})/, '$1-'));
  transaction(() => {
    sql('UPDATE users SET totp_enabled = 1 WHERE id = ?').run(user.id);
    sql('DELETE FROM recovery_codes WHERE user_id = ?').run(user.id);
    codes.forEach((c) => sql('INSERT INTO recovery_codes (user_id, code_hash) VALUES (?, ?)').run(user.id, codeHash(c)));
    audit(user.id, 'account.2fa_on');
  });
  return codes;
}

/** The second login step: a code from the authenticator app, or one recovery code. */
export function checkSecondFactor(user, input) {
  const code = input.trim().toLowerCase();
  if (/^\d{6}$/.test(code) && useTotp(user, code)) return;
  if (sql('DELETE FROM recovery_codes WHERE user_id = ? AND code_hash = ?').run(user.id, codeHash(code)).changes) {
    audit(user.id, 'account.recovery_code_used');
    return;
  }
  throw new AppError(401, 'bad_code', 'The code is wrong or was already used.', { code: 'Check the code' });
}

export async function disableTwoFactor(user, password) {
  await requirePassword(user, password);
  sql('UPDATE users SET totp_enabled = 0, totp_secret = NULL WHERE id = ?').run(user.id);
  sql('DELETE FROM recovery_codes WHERE user_id = ?').run(user.id);
  audit(user.id, 'account.2fa_off');
  sendMail(user.email, 'Two-factor authentication was turned off', ['Two-factor authentication was turned off for your ReconX account.', 'If this was not you, change your password now.']);
}
