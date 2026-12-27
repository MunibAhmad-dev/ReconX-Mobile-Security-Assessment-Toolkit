import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const production = env.NODE_ENV === 'production';
const flag = (v, fallback) => (v ? /^(1|true|on|yes)$/i.test(v) : fallback);
const list = (v) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/**
 * Production must supply JWT_SECRET. In development a random secret is created
 * once and kept in the git-ignored data folder, so no secret is ever in source.
 */
function jwtSecret() {
  if (env.JWT_SECRET) {
    if (env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');
    return env.JWT_SECRET;
  }
  if (production) throw new Error('JWT_SECRET is required in production.');
  const file = join(root, 'data', 'dev-secret');
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, randomBytes(48).toString('hex'), { mode: 0o600 });
  }
  return readFileSync(file, 'utf8').trim();
}

if (production && !env.SMTP_URL) throw new Error('SMTP_URL is required in production: password recovery depends on email.');

export const config = {
  production,
  port: Number(env.PORT ?? 4000),
  host: env.HOST || '127.0.0.1',
  publicUrl: (env.PUBLIC_URL || `http://localhost:${env.PORT ?? 4000}`).replace(/\/$/, ''),
  jwtSecret: jwtSecret(),
  dataKey: env.DATA_KEY || jwtSecret(), // encrypts 2FA and webhook secrets in the database
  databaseFile:
    env.DATABASE_FILE === ':memory:' ? ':memory:' : resolve(root, env.DATABASE_FILE || 'data/reconx.db'),
  corsOrigins: list(env.CORS_ORIGINS),
  trustProxy: Number(env.TRUST_PROXY ?? 0),

  accessTokenMinutes: 15,
  refreshTokenDays: 30,

  // Loopback may only be scanned on these ports, and never in production.
  labPorts: production ? [] : list(env.LAB_PORTS ?? '4100,4101').map(Number),
  maxScansPerDay: Number(env.MAX_SCANS_PER_DAY ?? 50),
  requestBudget: 45, // hard cap of HTTP requests one scan may send, besides reading the pages of the site

  // Without SMTP_URL, development emails are written to data/outbox instead.
  smtpUrl: env.SMTP_URL || null,
  mailFrom: env.MAIL_FROM || 'ReconX <no-reply@localhost>',
  requireVerifiedEmail: flag(env.REQUIRE_VERIFIED_EMAIL, production),

  // OWNER_CHECK=off is for demonstrations: the user's confirmation is then enough
  // to run the owner modules. It never applies in production.
  ownerCheck: production || flag(env.OWNER_CHECK, true),

  vulnFeeds: flag(env.VULN_FEEDS, true),
  nvdApiKey: env.NVD_API_KEY || null,
  // Webhooks to this computer are useful while developing and dangerous on a server.
  localWebhooks: !production,
  // Shown in the app, e.g. "pro=$9 / month,business=$29 / month".
  planPrices: Object.fromEntries(list(env.PLAN_PRICES).map((p) => p.split('=').map((s) => s.trim()))),
};
