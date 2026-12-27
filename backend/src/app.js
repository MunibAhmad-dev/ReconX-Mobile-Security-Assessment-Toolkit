import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { config } from './config.js';
import { AppError, notFound } from './errors.js';
import { errorHandler, requireAuth } from './middleware/index.js';
import { authRouter } from './routes/auth.js';
import { programsRouter, submissionsRouter } from './routes/programs.js';
import { scansRouter } from './routes/scans.js';
import { workspaceRouter } from './routes/workspace.js';
import { sharedPage } from './services/report.js';
import { findShared } from './services/scans.js';
import { sql } from './db.js';

const { version } = createRequire(import.meta.url)('../package.json');

const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.use((req, res, next) => {
    req.id = randomUUID(); // appears in the response and in error logs, so support can find a problem
    res.set('X-Request-Id', req.id);
    next();
  });
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], styleSrc: ["'unsafe-inline'"], frameAncestors: ["'none'"] }, useDefaults: false } }));
  app.use(cors({
    origin: (origin, done) => done(null, !origin || config.corsOrigins.includes(origin) || (!config.production && LOCAL.test(origin))),
    exposedHeaders: ['Content-Disposition', 'X-Request-Id'],
  }));
  app.use(express.json({ limit: '32kb' }));
  app.use('/api', rateLimit({
    windowMs: 60_000, limit: 300,
    handler: (_q, _s, next) => next(new AppError(429, 'too_many_requests', 'Too many requests. Wait a moment and try again.')),
  }));

  app.get('/api/health', (_req, res) => {
    sql('SELECT 1').get(); // fails if the database is not available
    res.json({ status: 'ok', version });
  });
  app.use('/api/auth', authRouter());
  app.use('/api/scans', requireAuth, scansRouter());
  app.use('/api/programs', requireAuth, programsRouter());
  app.use('/api/submissions', requireAuth, submissionsRouter());
  app.use('/api', requireAuth, workspaceRouter());

  app.get('/r/:token', (req, res) => {
    const scan = findShared(req.params.token);
    if (!scan) return res.status(404).type('text').send('This report link has expired or does not exist.');
    res.set('Cache-Control', 'private, no-store').send(sharedPage(scan));
  });

  app.use((_req, _res, next) => next(notFound('This page')));
  app.use(errorHandler);
  return app;
}
