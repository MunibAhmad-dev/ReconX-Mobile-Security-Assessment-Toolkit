import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { audit } from '../db.js';
import { config } from '../config.js';
import { AppError } from '../errors.js';
import { body, peopleOnly, requireAuth } from '../middleware/index.js';
import { deleteScans } from '../services/scans.js';
import {
  changePassword, checkSecondFactor, disableTwoFactor, enableTwoFactor, requestPasswordReset, requirePassword,
  resetPassword, sendVerification, setupTwoFactor, verifyEmail,
} from '../services/security.js';
import { endOtherSessions, endSession, issueChallenge, listSessions, readChallenge, revokeByToken, rotateRefreshToken, startSession } from '../services/tokens.js';
import { checkLogin, createUser, deleteUser, findUser, publicUser, updateUser } from '../services/users.js';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));
const password = z.string().min(8, 'Password must be at least 8 characters').max(128, 'Password is too long');
const oldPassword = z.string().min(1, 'Password is required').max(128);
const name = z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name is too long');
const organization = z.string().trim().max(120, 'Organization is too long');
const refresh = z.object({ refreshToken: z.string().min(20).max(100) });
const code = z.string().trim().min(6, 'Enter the code').max(20);

const limited = (_req, _res, next) => next(new AppError(429, 'too_many_attempts', 'Too many attempts. Try again in a few minutes.'));

/** A short description for the list of signed-in devices. Shown to the account owner only. */
function device(req) {
  const own = req.get('x-reconx-client');
  if (own && /^[\w .-]{1,40}$/.test(own)) return own;
  const agent = req.get('user-agent') ?? '';
  const system = ['Android', 'iPhone', 'iPad', 'Windows', 'Mac OS', 'Linux'].find((s) => agent.includes(s));
  return system ?? 'Unknown device';
}

export function authRouter() {
  const router = Router();
  const auth = [requireAuth, peopleOnly];
  // Only failed attempts count, so normal use is never blocked.
  // Signed-in users are counted one by one, so people who share a connection do not block each other.
  const guessLimit = () => rateLimit({
    windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true, handler: limited,
    keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip),
  });
  const loginLimit = guessLimit();
  const resetLimit = guessLimit();
  const accountLimit = guessLimit();
  const signUpLimit = rateLimit({ windowMs: 60 * 60_000, limit: 20, handler: limited });
  const mailLimit = rateLimit({ windowMs: 15 * 60_000, limit: 10, handler: limited });
  // Counted per account, so guessing from many addresses does not help.
  const secondFactorLimit = rateLimit({
    windowMs: 15 * 60_000, limit: 5, skipSuccessfulRequests: true, handler: limited,
    keyGenerator: (req) => readChallenge(req.body.challenge) ?? ipKeyGenerator(req.ip),
  });
  const session = (req, user) => ({ user: publicUser(user), ...startSession(user.id, device(req)) });

  router.post('/register', signUpLimit, body(z.object({ name, email, password, organization: organization.optional() })), async (req, res) => {
    const user = await createUser(req.body);
    audit(user.id, 'account.created');
    sendVerification(user);
    res.status(201).json(session(req, user));
  });

  router.post('/login', loginLimit, body(z.object({ email, password: oldPassword })), async (req, res) => {
    const user = await checkLogin(req.body.email, req.body.password);
    if (user.totp_enabled) return res.json({ twoFactorRequired: true, challenge: issueChallenge(user.id) });
    audit(user.id, 'account.login', device(req));
    res.json(session(req, user));
  });

  router.post('/login/2fa', body(z.object({ challenge: z.string().max(1000), code })), secondFactorLimit, (req, res) => {
    const user = findUser(readChallenge(req.body.challenge) ?? '');
    if (!user?.totp_enabled) throw new AppError(401, 'challenge_expired', 'This sign-in took too long. Enter your password again.');
    checkSecondFactor(user, req.body.code);
    audit(user.id, 'account.login', device(req));
    res.json(session(req, user));
  });

  router.post('/refresh', body(refresh), (req, res) => {
    const { userId, ...tokens } = rotateRefreshToken(req.body.refreshToken);
    res.json({ user: publicUser(findUser(userId)), ...tokens });
  });

  router.post('/logout', body(refresh), (req, res) => {
    revokeByToken(req.body.refreshToken);
    res.status(204).end();
  });

  // ── Forgotten password ─────────────────────────────────────
  const delivery = config.smtpUrl ? 'email' : 'outbox'; // lets the app explain where to look during development
  router.post('/forgot', mailLimit, body(z.object({ email })), (req, res) => {
    requestPasswordReset(req.body.email);
    res.status(202).json({ delivery });
  });
  router.post('/reset', resetLimit, body(z.object({ email, code, password })), async (req, res) => {
    await resetPassword(req.body);
    res.status(204).end();
  });

  // ── Signed-in account ──────────────────────────────────────
  router.get('/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

  router.patch('/me', auth, body(z.object({ name, email, organization, emailAlerts: z.boolean(), purpose: z.enum(['owner', 'hunter', 'learner']), rulesAccepted: z.literal(true) }).partial()), (req, res) => {
    const user = updateUser(req.user, req.body);
    audit(user.id, 'account.updated');
    res.json({ user: publicUser(user) });
  });

  router.post('/verify-email/send', auth, mailLimit, (req, res) => {
    sendVerification(req.user);
    res.status(202).json({ delivery });
  });
  router.post('/verify-email', auth, accountLimit, body(z.object({ code })), (req, res) =>
    res.json({ user: publicUser(verifyEmail(req.user, req.body.code)) }));

  router.post('/password', auth, accountLimit, body(z.object({ current: oldPassword, password })), async (req, res) => {
    await changePassword(req.user, req.sessionId, req.body);
    res.status(204).end();
  });

  router.post('/2fa/setup', auth, (req, res) => res.json(setupTwoFactor(req.user)));
  router.post('/2fa/enable', auth, accountLimit, body(z.object({ code })), (req, res) =>
    res.json({ recoveryCodes: enableTwoFactor(req.user, req.body.code) }));
  router.post('/2fa/disable', auth, accountLimit, body(z.object({ password: oldPassword })), async (req, res) => {
    await disableTwoFactor(req.user, req.body.password);
    res.status(204).end();
  });

  router.get('/sessions', auth, (req, res) => res.json({ sessions: listSessions(req.user.id, req.sessionId) }));
  router.delete('/sessions', auth, (req, res) => res.json({ ended: endOtherSessions(req.user.id, req.sessionId) }));
  router.delete('/sessions/:id', auth, (req, res) => {
    endSession(req.user.id, req.params.id);
    res.status(204).end();
  });

  // Asks for the password again, because this cannot be undone.
  router.delete('/me', auth, accountLimit, body(z.object({ password: z.string().max(128) })), async (req, res) => {
    await requirePassword(req.user, req.body.password);
    await deleteScans(req.user.id);
    deleteUser(req.user.id);
    res.status(204).end();
  });
  return router;
}
