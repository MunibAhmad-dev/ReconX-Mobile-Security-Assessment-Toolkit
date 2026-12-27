import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { now, sql } from '../db.js';
import { AppError } from '../errors.js';
import { currentPlan } from './plans.js';

const scryptAsync = promisify(scrypt);
const PARAMS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64, PARAMS);
  return `${salt.toString('base64')}:${key.toString('base64')}`;
}

async function verifyPassword(password, stored) {
  const [salt, key] = stored.split(':').map((s) => Buffer.from(s, 'base64'));
  return timingSafeEqual(key, await scryptAsync(password, salt, 64, PARAMS));
}

// Compared against when the email is unknown, so both cases take equal time
// and the response does not reveal which emails have accounts.
const dummyHash = hashPassword(randomBytes(16).toString('hex'));

export const findUser = (id) => sql('SELECT * FROM users WHERE id = ?').get(id);
export const findByEmail = (email) => sql('SELECT * FROM users WHERE email = ?').get(email);
export const passwordMatches = (user, password) => verifyPassword(password, user.password_hash);

export const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, organization: u.organization, createdAt: u.created_at,
  emailVerified: !!u.email_verified_at, emailAlerts: !!u.email_alerts, twoFactor: !!u.totp_enabled,
  plan: currentPlan(u).id, purpose: u.purpose, rulesAccepted: !!u.rules_accepted_at,
});

const emailTaken = () =>
  new AppError(409, 'email_taken', 'An account with this email already exists.', { email: 'Email is already registered' });

export async function createUser({ name, email, password, organization = '' }) {
  if (findByEmail(email)) throw emailTaken();
  const id = randomUUID();
  const hash = await hashPassword(password);
  try {
    sql('INSERT INTO users (id, email, name, organization, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, email, name, organization, hash, now());
  } catch (e) {
    if (findByEmail(email)) throw emailTaken(); // two sign-ups at the same moment
    throw e;
  }
  return findUser(id);
}

export async function checkLogin(email, password) {
  const user = findByEmail(email);
  const ok = await verifyPassword(password, user?.password_hash ?? (await dummyHash));
  if (!user || !ok) throw new AppError(401, 'bad_credentials', 'Email or password is incorrect.');
  return user;
}

export function updateUser(user, { name = user.name, email = user.email, organization = user.organization, emailAlerts = !!user.email_alerts, purpose = user.purpose, rulesAccepted }) {
  const other = findByEmail(email);
  if (other && other.id !== user.id) throw emailTaken();
  // A new address has to be verified again.
  const verified = email === user.email ? user.email_verified_at : null;
  sql('UPDATE users SET name = ?, email = ?, organization = ?, email_alerts = ?, email_verified_at = ?, purpose = ?, rules_accepted_at = ? WHERE id = ?')
    .run(name, email, organization, emailAlerts ? 1 : 0, verified, purpose, user.rules_accepted_at ?? (rulesAccepted ? now() : null), user.id);
  return findUser(user.id);
}

export const deleteUser = (id) => sql('DELETE FROM users WHERE id = ?').run(id);
