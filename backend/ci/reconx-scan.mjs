#!/usr/bin/env node
/**
 * Scans a site from a build pipeline and fails the build when problems are found.
 *
 *   RECONX_URL=https://api.example.com RECONX_API_KEY=rxk_… \
 *     node reconx-scan.mjs example.com --fail-on high --min-score 80
 *
 * Exit codes: 0 passed · 1 problems found · 2 the scan could not run.
 * No dependencies; needs Node 20 or newer.
 */
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { 'fail-on': { type: 'string', default: 'high' }, 'min-score': { type: 'string', default: '0' }, modules: { type: 'string', default: 'recon,tls,headers,fingerprint,content' } },
});
const [target] = positionals;
const { RECONX_URL: url, RECONX_API_KEY: key } = process.env;

async function call(method, path, body) {
  const res = await fetch(`${url.replace(/\/$/, '')}/api/scans${path}`, {
    method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30_000),
    headers: { authorization: `Bearer ${key}`, ...(body && { 'content-type': 'application/json' }) },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error?.message ?? `HTTP ${res.status}`);
  return json;
}

try {
  if (!target || !url || !key) throw new Error('Usage: RECONX_URL=… RECONX_API_KEY=… node reconx-scan.mjs <target> [--fail-on high] [--min-score 80]');
  // Running this command is the confirmation that the target may be assessed.
  const { scan } = await call('POST', '', { target, modules: values.modules.split(','), authorized: true });
  console.log(`${scan.number}: assessing ${scan.host}`);

  let result;
  const query = new URLSearchParams({ fail_on: values['fail-on'], min_score: values['min-score'] });
  for (let i = 0; i < 160; i++) {
    result = await call('GET', `/${scan.id}/gate?${query}`);
    if (result.status !== 'running') break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  if (result.status !== 'complete') throw new Error(`The assessment ended with status "${result.status}".`);
  console.log(`Score ${result.score}. ${result.passed ? 'Passed.' : 'Not passed.'}`);
  for (const f of result.blocking) console.log(`  ${f.severity.toUpperCase().padEnd(9)}${f.title}`);
  process.exitCode = result.passed ? 0 : 1;
} catch (e) {
  console.error(e.message);
  process.exitCode = 2;
}
