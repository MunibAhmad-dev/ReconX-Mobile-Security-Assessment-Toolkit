import { AppError } from '../errors.js';
import { findUser } from '../services/users.js';
import { KEY_PREFIX, readKey } from '../services/api-keys.js';
import { planError, currentPlan } from '../services/plans.js';
import { readAccessToken } from '../services/tokens.js';

/** Validates req.body with a zod schema and replaces it with the clean value. */
export const body = (schema) => (req, _res, next) => {
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const fields = {};
    for (const issue of parsed.error.issues) fields[issue.path.join('.') || 'body'] ??= issue.message;
    return next(new AppError(422, 'validation', Object.values(fields)[0], fields));
  }
  req.body = parsed.data;
  next();
};

export function requireAuth(req, _res, next) {
  const [scheme, token] = (req.get('authorization') ?? '').split(' ');
  const isKey = scheme === 'Bearer' && token?.startsWith(KEY_PREFIX);
  const key = isKey ? readKey(token) : null;
  const session = !isKey && scheme === 'Bearer' && token ? readAccessToken(token) : null;
  const user = findUser(key?.user_id ?? session?.userId ?? '');
  if (!user) return next(new AppError(401, 'unauthorized', isKey ? 'This API key is not valid.' : 'Please sign in again.'));
  if (key && !currentPlan(user).apiKeys) return next(planError('API access is not included in your current plan.'));
  if (key && req.method === 'DELETE') return next(new AppError(403, 'session_required', 'API keys cannot delete anything. Sign in to do this.'));
  if (key?.scope === 'read' && req.method !== 'GET') return next(new AppError(403, 'read_only', 'This API key can only read.'));
  Object.assign(req, { user, apiKey: key, sessionId: session?.sessionId ?? null });
  next();
}

/** For account settings: a leaked API key must not be able to take over the account. */
export const peopleOnly = (req, _res, next) =>
  next(req.apiKey ? new AppError(403, 'session_required', 'This action needs a signed-in user. API keys cannot be used here.') : undefined);

// Express recognises error handlers by their four arguments.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (res.headersSent) return res.end();
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, fields: err.fields } });
  }
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(err.status).json({ error: { code: 'bad_request', message: 'The request body is not valid.' } });
  }
  // Details stay in the server log; the client gets a generic message.
  console.error(`${req.method} ${req.path}`, err);
  res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong on the server.' } });
}
