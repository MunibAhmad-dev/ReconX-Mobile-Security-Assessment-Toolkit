import { config } from '../config.js';
import { audit, now, sql } from '../db.js';
import { AppError } from '../errors.js';

/**
 * What each plan includes. Every limit is enforced here on the server; the app
 * only displays them. Practice-site scans never count.
 */
export const PLANS = [
  { id: 'free', name: 'Free', scansPerMonth: 20, pagesPerScan: 100, targets: 2, programs: 1, monitoring: ['weekly'], apiKeys: 0, webhooks: 0, whiteLabel: false },
  { id: 'pro', name: 'Pro', scansPerMonth: 300, pagesPerScan: 300, targets: 20, programs: 15, monitoring: ['daily', 'weekly'], apiKeys: 5, webhooks: 3, whiteLabel: false },
  { id: 'business', name: 'Business', scansPerMonth: 3000, pagesPerScan: 500, targets: 200, programs: 150, monitoring: ['daily', 'weekly'], apiKeys: 20, webhooks: 10, whiteLabel: true },
];

/** The plan in force today. A paid plan that has ended counts as Free. */
export function currentPlan(user) {
  const active = !user.plan_expires_at || user.plan_expires_at > now();
  return PLANS.find((p) => active && p.id === user.plan) ?? PLANS[0];
}

export const planOf = (userId) => currentPlan(sql('SELECT plan, plan_expires_at FROM users WHERE id = ?').get(userId));

export const planError = (message) => new AppError(402, 'plan_limit', message);

function monthStart() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

/** Counted from the audit log, so deleting history does not reset the limit. */
export const scansThisMonth = (userId) =>
  sql("SELECT COUNT(*) AS n FROM audit_log WHERE user_id = ? AND action = 'scan.started' AND created_at >= ? AND detail NOT LIKE 'localhost:%'").get(userId, monthStart()).n;

const count = (table, userId) => sql(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`).get(userId).n;

/** Throws if the account already uses everything its plan includes. */
export function requireRoom(userId, kind) {
  const plan = planOf(userId);
  const [used, limit, noun] = {
    scans: () => [scansThisMonth(userId), plan.scansPerMonth, 'assessments per month'],
    targets: () => [count('targets', userId), plan.targets, 'saved targets'],
    programs: () => [count('programs', userId), plan.programs, 'bug bounty programs'],
    apiKeys: () => [count('api_keys', userId), plan.apiKeys, 'API keys'],
    webhooks: () => [count('webhooks', userId), plan.webhooks, 'webhooks'],
  }[kind]();
  if (used < limit) return;
  throw planError(limit ? `The ${plan.name} plan includes ${limit} ${limit === 1 ? noun.slice(0, -1) : noun}. Upgrade to add more.` : `The ${plan.name} plan does not include ${noun}. Upgrade to use them.`);
}

export function planOverview(user) {
  return {
    current: currentPlan(user).id,
    expiresAt: currentPlan(user).id === 'free' ? null : user.plan_expires_at,
    usage: { scans: scansThisMonth(user.id), targets: count('targets', user.id), programs: count('programs', user.id), apiKeys: count('api_keys', user.id), webhooks: count('webhooks', user.id) },
    plans: PLANS.map((p) => ({ ...p, price: config.planPrices[p.id] ?? null })),
  };
}

/** Used by `npm run plan` and, later, by the payment provider's callback. */
export function setPlan(userId, id, days = null) {
  if (!PLANS.some((p) => p.id === id)) throw new Error(`Unknown plan "${id}". Use ${PLANS.map((p) => p.id).join(', ')}.`);
  const until = days ? new Date(Date.now() + days * 864e5).toISOString() : null;
  sql('UPDATE users SET plan = ?, plan_expires_at = ? WHERE id = ?').run(id, until, userId);
  audit(userId, 'plan.changed', id);
  return until;
}
