import { Router } from 'express';
import { catalogue } from '../scanner/catalogue.js';
import { z } from 'zod';
import { sql } from '../db.js';
import { body, peopleOnly } from '../middleware/index.js';
import { createKey, deleteKey, listKeys } from '../services/api-keys.js';
import { listNotifications, markAllRead } from '../services/notifications.js';
import { planOverview } from '../services/plans.js';
import { dashboard } from '../services/scans.js';
import { addTarget, deleteTarget, listTargets, setMonitor, verifyTarget } from '../services/targets.js';
import { addWebhook, deleteWebhook, listWebhooks, testWebhook } from '../services/webhooks.js';

/** Dashboard, targets, notifications, activity log, plan, API keys and webhooks. */
export function workspaceRouter() {
  const router = Router();
  router.get('/checks', (_req, res) => res.json(catalogue()));
  router.get('/dashboard', (req, res) => res.json(dashboard(req.user.id)));

  router.get('/targets', (req, res) => res.json({ targets: listTargets(req.user.id) }));
  router.post('/targets', body(z.object({ host: z.string().trim().min(1, 'Enter a domain').max(300) })), (req, res) =>
    res.status(201).json({ target: addTarget(req.user.id, req.body.host) }));
  router.post('/targets/:id/verify', async (req, res) => res.json({ target: await verifyTarget(req.user.id, req.params.id) }));
  router.patch('/targets/:id', body(z.object({ monitor: z.enum(['off', 'daily', 'weekly']) })), (req, res) =>
    res.json({ target: setMonitor(req.user.id, req.params.id, req.body.monitor) }));
  router.delete('/targets/:id', (req, res) => {
    deleteTarget(req.user.id, req.params.id);
    res.status(204).end();
  });

  router.get('/notifications', (req, res) => res.json({ notifications: listNotifications(req.user.id) }));
  router.post('/notifications/read', (req, res) => {
    markAllRead(req.user.id);
    res.status(204).end();
  });

  router.get('/activity', (req, res) => res.json({
    activity: sql('SELECT action, detail, created_at AS createdAt FROM audit_log WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(req.user.id),
  }));

  router.get('/plan', (req, res) => res.json(planOverview(req.user)));

  // Keys and webhooks are managed by the signed-in owner, never with an API key.
  router.use(['/keys', '/webhooks'], peopleOnly);
  router.get('/keys', (req, res) => res.json({ keys: listKeys(req.user.id) }));
  router.post('/keys', body(z.object({ name: z.string().trim().min(1, 'Enter a name').max(60), scope: z.enum(['read', 'scan']) })), (req, res) =>
    res.status(201).json(createKey(req.user.id, req.body)));
  router.delete('/keys/:id', (req, res) => {
    deleteKey(req.user.id, req.params.id);
    res.status(204).end();
  });

  router.get('/webhooks', (req, res) => res.json({ webhooks: listWebhooks(req.user.id) }));
  router.post('/webhooks', body(z.object({ url: z.string().trim().min(1, 'Enter an address').max(500) })), async (req, res) =>
    res.status(201).json({ webhook: await addWebhook(req.user.id, req.body.url) }));
  router.post('/webhooks/:id/test', async (req, res) => res.json({ webhook: await testWebhook(req.user.id, req.params.id) }));
  router.delete('/webhooks/:id', (req, res) => {
    deleteWebhook(req.user.id, req.params.id);
    res.status(204).end();
  });
  return router;
}
