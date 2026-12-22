import { config } from '../config.js';
import { ScanHttp } from './http.js';
import { MODULES } from './modules.js';
import { buildFinding, bySeverity, scoreFindings } from './rules.js';
import { resolvePublic } from './target.js';

/** Order: requested, then allowed. Active modules need proof of ownership. */
export const selectModules = (ids, verified) =>
  MODULES.filter((m) => ids.includes(m.id) && (!m.active || verified));

/**
 * Runs one scan. `onChange` receives live state after every step, and `lookup`
 * (optional) finds the published vulnerabilities of a software version.
 * A module that fails is reported as failed and the others still run.
 */
export async function runScan({ target, modules, signal, onChange = () => {}, lookup }) {
  const http = new ScanHttp(target, { budget: config.requestBudget, signal });
  const state = {
    progress: 0,
    steps: modules.map((m) => ({ id: m.id, title: m.title, status: 'queued', ms: null, note: null })),
    log: [],
  };
  const log = (message, level = 'info') => {
    state.log.push({ at: new Date().toISOString(), message: message.slice(0, 200), level });
    onChange(state);
  };

  log(`Checking ${target.label}`);
  await resolvePublic(target.host, target); // stop early if the target is not allowed or does not exist

  const sections = {};
  const raw = [];
  const tested = new Set();
  let completed = 0;
  for (const [i, module] of modules.entries()) {
    signal?.throwIfAborted();
    const step = state.steps[i];
    step.status = 'running';
    onChange(state);
    const started = performance.now();
    try {
      const { data, findings, untested } = await module.run({ target, http, signal, log, lookup });
      sections[module.id] = data;
      raw.push(...findings.map((f) => ({ ...f, module: module.id })));
      if (module.category && !untested) tested.add(module.category);
      step.status = 'done';
      completed++;
    } catch (e) {
      signal?.throwIfAborted();
      step.status = 'failed';
      step.note = friendly(e);
      log(`${module.title}: ${step.note}`, 'error');
    }
    step.ms = Math.round(performance.now() - started);
    state.progress = (i + 1) / modules.length;
    onChange(state);
  }
  // Never report a perfect score for a site that could not be tested.
  if (!completed || !tested.size) {
    throw new Error(state.steps.find((s) => s.note)?.note ?? 'No check could be completed.');
  }

  const findings = raw.map(buildFinding).sort(bySeverity);
  const scoring = scoreFindings(findings, tested);
  log(`Finished: score ${scoring.score}, ${findings.length} ${findings.length === 1 ? 'finding' : 'findings'}, ${http.sent} requests sent`);
  return { ...scoring, findings, sections, steps: state.steps, log: state.log, requests: http.sent };
}

function friendly(e) {
  const known = {
    ECONNREFUSED: 'The server refused the connection.', ECONNRESET: 'The server closed the connection.',
    ETIMEDOUT: 'The server took too long to answer.', EHOSTUNREACH: 'The server could not be reached.',
    ENETUNREACH: 'The server could not be reached.', ENOTFOUND: 'The host was not found.',
  };
  if (known[e.code]) return known[e.code];
  if (e.code) return `Connection failed (${e.code}).`;
  return e.message;
}
