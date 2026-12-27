import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../errors.js';
import { body } from '../middleware/index.js';
import { MODULES } from '../scanner/modules.js';
import { compareScans, createShare, deleteScans, details, findScan, listScans, FINDING_STATUSES, startScan, stopScan, triageFinding, watchScan } from '../services/scans.js';
import { gate, toCsv, writePdf } from '../services/report.js';
import { planOf } from '../services/plans.js';

const newScan = z.object({
  target: z.string().trim().min(1, 'Enter a target domain or URL').max(300),
  modules: z.array(z.enum(MODULES.map((m) => m.id))).min(1, 'Select at least one module'),
  programId: z.uuid().nullish(),
  // Address or path of the site's OpenAPI document, for the API endpoints module.
  apiSpec: z.string().trim().max(500).refine((v) => /^(https?:\/\/|\/)/.test(v) && URL.canParse(v, 'https://example.com'), 'Enter an address such as /openapi.json').nullish(),
  authorized: z.literal(true, 'You must confirm that you are authorized to assess this target.'),
});

export function scansRouter() {
  const router = Router();

  router.get('/', (req, res) => res.json({ scans: listScans(req.user.id) }));
  router.post('/', body(newScan), (req, res) => res.status(202).json({ scan: startScan(req.user.id, req.body) }));
  router.delete('/', async (req, res) => res.json({ deleted: await deleteScans(req.user.id) }));

  router.get('/compare', (req, res) => {
    const { base, latest } = req.query;
    if (typeof base !== 'string' || typeof latest !== 'string') throw new AppError(422, 'validation', 'Choose two assessments.');
    res.json(compareScans(req.user.id, base, latest));
  });

  router.get('/:id', (req, res) => res.json({ scan: details(findScan(req.user.id, req.params.id)) }));

  /** Live progress as server-sent events: "progress" messages, then one "end". */
  router.get('/:id/events', (req, res) => {
    const row = findScan(req.user.id, req.params.id);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 15_000);
    const stop = watchScan(row, (state) => send('progress', state), () => { send('end', {}); res.end(); });
    res.on('close', () => { clearInterval(heartbeat); stop(); });
  });

  router.post('/:id/stop', async (req, res) => {
    await stopScan(req.user.id, req.params.id);
    res.json({ scan: details(findScan(req.user.id, req.params.id)) });
  });

  router.patch('/:id/findings/:finding', body(z.object({
    reviewed: z.boolean(), status: z.enum(FINDING_STATUSES), note: z.string().trim().max(4000),
  }).partial()), (req, res) => {
    const { reviewed, status = reviewed === undefined ? undefined : reviewed ? 'accepted' : 'new', note } = req.body;
    triageFinding(req.user.id, req.params.id, req.params.finding, { status, note });
    res.status(204).end();
  });

  router.get('/:id/report.pdf', (req, res) => {
    const scan = details(findScan(req.user.id, req.params.id));
    if (scan.status !== 'complete') throw new AppError(422, 'not_complete', 'This assessment has no report.');
    res.type('application/pdf').attachment(`${scan.number}-${scan.host.replace(/[^a-z0-9.-]/g, '-')}.pdf`);
    // Business customers can put their own name on the report.
    const brand = (planOf(req.user.id).whiteLabel && req.user.organization) || 'ReconX';
    writePdf(scan, res, { brand });
  });

  router.get('/:id/findings.csv', (req, res) => {
    const scan = details(findScan(req.user.id, req.params.id));
    res.type('text/csv').attachment(`${scan.number}.csv`).send(toCsv(scan));
  });

  /** For build pipelines: may this version go live? */
  router.get('/:id/gate', (req, res) => {
    const rules = z.object({
      fail_on: z.enum(['critical', 'high', 'medium', 'low']).default('high'), min_score: z.coerce.number().int().min(0).max(100).default(0),
    }).safeParse(req.query);
    if (!rules.success) throw new AppError(422, 'validation', 'fail_on must be critical, high, medium or low, and min_score 0 to 100.');
    res.json(gate(details(findScan(req.user.id, req.params.id)), rules.data));
  });

  router.post('/:id/share', (req, res) => res.status(201).json(createShare(req.user.id, req.params.id)));
  router.delete('/:id', async (req, res) => {
    await deleteScans(req.user.id, req.params.id);
    res.status(204).end();
  });
  return router;
}
