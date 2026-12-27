import { Router } from 'express';
import { z } from 'zod';
import { body, peopleOnly } from '../middleware/index.js';
import { addProgram, checkAddress, deleteProgram, getProgram, listPrograms, PLATFORMS, updateProgram } from '../services/programs.js';
import { createSubmission, deleteSubmission, getSubmission, listSubmissions, SUBMISSION_STATUSES, updateSubmission } from '../services/submissions.js';

const lines = z.array(z.string().max(300)).max(200, 'A program can have up to 200 entries.');
const program = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(80),
  platform: z.enum(Object.keys(PLATFORMS)),
  policyUrl: z.string().trim().min(1, 'Enter the address of the program rules').max(500),
  inScope: lines, outOfScope: lines.default([]),
  automation: z.boolean(),
  maxRps: z.number().int().min(1).max(10).default(3),
  // Some programs ask researchers to identify their traffic, e.g. X-Bug-Bounty: name
  headerName: z.string().trim().regex(/^(X-[A-Za-z0-9-]{1,40})?$/i, 'The header name must start with X-').default(''),
  headerValue: z.string().trim().max(100).regex(/^[\x20-\x7E]*$/, 'Use plain letters and digits').default(''),
  confirmed: z.literal(true, 'Confirm that you have read and follow the program rules.'),
}).refine((p) => !p.headerName === !p.headerValue, { path: ['headerValue'], message: 'Enter both the header name and its value.' });

export function programsRouter() {
  const router = Router();
  // A leaked API key must not be able to widen what may be scanned.
  router.use((req, res, next) => (req.method === 'GET' || req.path.endsWith('/check') ? next() : peopleOnly(req, res, next)));
  router.get('/', (req, res) => res.json({ programs: listPrograms(req.user.id) }));
  router.post('/', body(program), (req, res) => res.status(201).json({ program: addProgram(req.user, req.body) }));
  router.get('/:id', (req, res) => res.json({ program: getProgram(req.user.id, req.params.id) }));
  router.put('/:id', body(program), (req, res) => res.json({ program: updateProgram(req.user.id, req.params.id, req.body) }));
  router.delete('/:id', (req, res) => { deleteProgram(req.user.id, req.params.id); res.status(204).end(); });
  router.post('/:id/check', body(z.object({ address: z.string().trim().min(1, 'Enter an address').max(500) })), (req, res) =>
    res.json(checkAddress(req.user.id, req.params.id, req.body.address)));
  return router;
}

export function submissionsRouter() {
  const router = Router();
  router.get('/', (req, res) => res.json(listSubmissions(req.user.id)));
  router.post('/', body(z.object({ scanId: z.string().max(60), findingId: z.string().max(120) })), (req, res) =>
    res.status(201).json({ submission: createSubmission(req.user.id, req.body) }));
  router.get('/:id', (req, res) => res.json({ submission: getSubmission(req.user.id, req.params.id) }));
  router.patch('/:id', body(z.object({
    title: z.string().trim().min(1, 'Enter a title').max(200), body: z.string().trim().min(1, 'The report is empty').max(20_000),
    status: z.enum(SUBMISSION_STATUSES), reference: z.string().trim().max(120), reward: z.number().int().min(0).max(10_000_000),
  }).partial()), (req, res) => res.json({ submission: updateSubmission(req.user.id, req.params.id, req.body) }));
  router.delete('/:id', (req, res) => { deleteSubmission(req.user.id, req.params.id); res.status(204).end(); });
  return router;
}
