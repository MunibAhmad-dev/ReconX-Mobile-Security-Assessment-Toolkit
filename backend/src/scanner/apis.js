import { findErrorText } from './pages.js';

/**
 * Checks the API that the owner describes in an OpenAPI (Swagger) document.
 * Only documented GET addresses are called, exactly as documented and without
 * signing in. Everything else could change data, so it is listed, never called.
 */
const USUAL_PLACES = ['/openapi.json', '/swagger.json', '/api/openapi.json', '/api-docs', '/v3/api-docs', '/swagger/v1/swagger.json'];
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const TIME_LIMIT = 90_000;

function parseSpec(text) {
  try {
    const spec = JSON.parse(text);
    return (spec.openapi || spec.swagger) && spec.paths && typeof spec.paths === 'object' ? spec : null;
  } catch { return null; }
}

/** Every documented operation. `url` is null when a needed value has no example. */
export function readOperations(spec, specUrl) {
  const local = (o) => (typeof o?.$ref === 'string' && o.$ref.startsWith('#/')
    ? o.$ref.slice(2).split('/').reduce((at, k) => at?.[k.replaceAll('~1', '/').replaceAll('~0', '~')], spec) : o) ?? {};
  const server = spec.swagger
    ? `${spec.host ? `${spec.schemes?.includes('https') || !spec.schemes ? 'https' : spec.schemes[0]}://${spec.host}` : ''}${spec.basePath ?? '/'}`
    : spec.servers?.[0]?.url ?? '/';
  const base = URL.canParse(server, specUrl) && !server.includes('{') ? new URL(server, specUrl) : null;

  return Object.entries(spec.paths).flatMap(([path, item]) => METHODS.filter((m) => item?.[m]).map((method) => {
    const op = item[method];
    const security = op.security ?? spec.security ?? [];
    // An empty requirement ({}) means that signing in is optional.
    const signIn = security.length > 0 && security.every((s) => Object.keys(s).length > 0);
    let missing = false;
    let filled = path;
    const query = new URLSearchParams();
    for (const p of [...(item.parameters ?? []), ...(op.parameters ?? [])].map(local)) {
      const schema = local(p.schema);
      const value = p.example ?? local(Object.values(p.examples ?? {})[0]).value ?? schema.example ?? schema.default ?? p.default ?? schema.enum?.[0] ?? p.enum?.[0];
      if (p.in === 'path') {
        if (value === undefined) missing = true;
        else filled = filled.replaceAll(`{${p.name}}`, encodeURIComponent(value));
      } else if (p.required && p.in === 'query') {
        if (value === undefined) missing = true;
        else query.set(p.name, value);
      }
    }
    if (/[{}]/.test(filled)) missing = true;
    let url = null;
    if (base && !missing) {
      url = new URL(base);
      url.pathname = base.pathname.replace(/\/$/, '') + filled;
      url.search = query.toString();
    }
    return { method: method.toUpperCase(), path, signIn, url };
  }));
}

export async function checkApis({ target, http, signal, log, limit, onProgress }) {
  const home = await http.home();
  if (home.offsite) throw new Error(`The site redirects to ${home.offsite}, which is out of scope.`);
  const reserved = http.budget - http.sent;
  http.budget = http.sent + limit + USUAL_PLACES.length;
  try {
    return await run();
  } finally {
    http.budget = http.sent + reserved;
  }

  async function run() {
    const pause = () => (target.lab ? null : new Promise((r) => setTimeout(r, 200)));
    let spec = null;
    let from = null;
    for (const place of target.apiSpec ? [target.apiSpec] : USUAL_PLACES) {
      const url = new URL(place, home.url);
      if (!http.inScope(url)) continue;
      const res = await http.get(url.href, { maxBody: 5 * 1024 * 1024 }).catch(() => null);
      signal?.throwIfAborted();
      if (res?.status === 200 && (spec = parseSpec(res.body))) { from = url; break; }
      await pause();
    }
    if (!spec) {
      const note = target.apiSpec
        ? `No OpenAPI document in JSON format was found at ${target.apiSpec}.`
        : 'No API description was found. If the site has an API, enter the address of its OpenAPI (Swagger) JSON file.';
      log(note, 'warning');
      return { data: { spec: null, note, endpoints: [] }, findings: [], untested: true };
    }

    const operations = readOperations(spec, from.href);
    log(`API description found: ${operations.length} ${operations.length === 1 ? 'endpoint' : 'endpoints'}`);
    // Ownership was proven for this host, so only this host and those below it count.
    const owned = (url) => http.inScope(url) && (target.lab || url.hostname === target.host || url.hostname.endsWith(`.${target.host}`));
    const until = performance.now() + TIME_LIMIT;
    const open = [];
    const leaks = [];
    const failing = [];
    const trusting = [];
    const endpoints = [];
    let called = 0;
    let stopped = null;
    let failures = 0;
    for (const op of operations) {
      const name = `${op.method} ${op.path}`;
      const row = { method: op.method, path: op.path, signIn: op.signIn, status: null, result: 'not-called', note: null };
      endpoints.push(row);
      if (op.method !== 'GET') { row.note = 'Could change data'; continue; }
      if (!op.url) { row.note = 'Needs a value: add an example to the API description'; continue; }
      if (!owned(op.url)) { row.note = 'On another host'; continue; }
      if (!stopped && performance.now() > until) stopped = 'The time limit was reached.';
      if (!stopped && called >= limit) stopped = `The limit of ${limit} endpoints was reached.`;
      if (stopped) { row.note = 'Not reached'; continue; }

      called++;
      const origin = 'https://reconx-origin-check.example';
      const res = await http.get(op.url.href, { headers: { accept: 'application/json', origin } }).catch(() => null);
      signal?.throwIfAborted();
      failures = !res || res.status >= 500 ? failures + 1 : 0;
      if (failures >= 5) stopped = 'The server failed several times in a row, so we stopped.';
      if (res?.status === 429) stopped = 'The server asked us to slow down, so we stopped.';
      if (!res) { row.note = 'No answer'; row.result = 'error'; continue; }
      row.status = res.status;
      const ok = res.status >= 200 && res.status < 300;
      row.result = ok ? (op.signIn ? 'open' : 'public') : res.status === 401 || res.status === 403 ? 'protected' : res.status >= 500 ? 'error' : 'other';
      // Answers are judged and then dropped: they may contain personal data.
      if (row.result === 'open') open.push(name);
      const text = findErrorText(res.body, res.status);
      if (text) leaks.push(`${name}: ${text}`);
      else if (res.status >= 500) failing.push(name);
      if (res.headers['access-control-allow-origin'] === origin && res.headers['access-control-allow-credentials'] === 'true') trusting.push(name);
      onProgress(endpoints.length / operations.length);
      await pause();
    }

    const list = (items) => [...items.slice(0, 12), ...(items.length > 12 ? [`… and ${items.length - 12} more`] : [])].join('\n');
    const short = (items) => (items.length === 1 ? items[0].split(':')[0] : `${items.length} endpoints`);
    const findings = [];
    if (open.length) findings.push({ rule: 'api-no-auth', affected: short(open), evidence: `The API description asks for sign-in, but these answered without it:\n${list(open)}\nThe answers were not saved.` });
    // Signing in and contact forms are open on purpose.
    const writes = operations.filter((o) => o.method !== 'GET' && !o.signIn && !/log-?in|sign-?(in|up)|regist|auth|token|session|password|contact|subscribe|webhook/i.test(o.path)).map((o) => `${o.method} ${o.path}`);
    if (writes.length) findings.push({ rule: 'api-open-writes', affected: short(writes), evidence: list(writes) });
    if (leaks.length) findings.push({ rule: 'api-errors', affected: short(leaks), evidence: list(leaks) });
    if (failing.length) findings.push({ rule: 'api-server-error', affected: short(failing), evidence: list(failing) });
    if (trusting.length) findings.push({ rule: 'cors-open', key: 'api', title: 'API trusts every website with cookies', affected: short(trusting), evidence: `Any origin was accepted with credentials by:\n${list(trusting)}` });
    log(`${called} of ${operations.length} endpoints called${open.length ? ` · ${open.length} open without sign-in` : ''}`, open.length ? 'warning' : 'info');
    return {
      untested: !called,
      incomplete: !!stopped,
      findings,
      data: { spec: from.href, title: String(spec.info?.title ?? 'API').slice(0, 80), total: operations.length, called, open: open.length, note: stopped, endpoints: endpoints.slice(0, 1000) },
    };
  }
}
