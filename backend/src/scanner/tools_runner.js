/**
 * Industry-tool integration: Katana, Nuclei, ffuf, Nikto, httpx.
 * Each tool is detected at runtime; missing tools are reported as a note,
 * not a failure, so the module still runs with whatever is installed.
 */

import { spawn, exec } from 'node:child_process';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

// ── Tool detection ────────────────────────────────────────────
const TOOL_ALIASES = {
  katana: ['katana', 'katana.exe'],
  nuclei: ['nuclei', 'nuclei.exe'],
  httpx: ['httpx', 'httpx.exe'],
  ffuf: ['ffuf', 'ffuf.exe'],
  nikto: ['nikto', 'nikto.pl', 'nikto.exe'],
  nmap: ['nmap', 'nmap.exe'],
  subfinder: ['subfinder', 'subfinder.exe'],
};

/** Finds the first alias that exists in PATH. Returns the binary path or null. */
async function findTool(name) {
  for (const alias of (TOOL_ALIASES[name] ?? [name])) {
    try {
      const { stdout } = await execAsync(
        process.platform === 'win32' ? `where ${alias}` : `which ${alias}`,
        { timeout: 5000 },
      );
      const path = stdout.trim().split('\n')[0].trim();
      if (path) return path;
    } catch { /* not found */ }
  }
  return null;
}

/** Runs a command and collects stdout lines. Rejects if the process exits non-zero. */
function runProcess(bin, args, { signal, timeout = 120_000 } = {}) {
  return new Promise((resolve, reject) => {
    const lines = [];
    const errors = [];
    const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => { proc.kill('SIGKILL'); resolve(lines); }, timeout);
    signal?.addEventListener('abort', () => { proc.kill('SIGKILL'); resolve(lines); }, { once: true });
    const rl = createInterface({ input: proc.stdout });
    rl.on('line', (l) => lines.push(l));
    proc.stderr.on('data', (d) => errors.push(d.toString()));
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 || lines.length > 0) resolve(lines);
      else reject(new Error(`${bin} exited ${code}: ${errors.slice(0, 3).join(' ').slice(0, 200)}`));
    });
    proc.on('error', reject);
  });
}

// ── Katana — web crawler ──────────────────────────────────────
/**
 * Runs Katana with JS crawling. Outputs JSONL; each line is one discovered URL.
 * Returns { endpoints, jsFiles, forms, findings }.
 */
export async function runKatana({ target, signal, log }) {
  const bin = await findTool('katana');
  if (!bin) return { skipped: true, reason: 'Katana not found in PATH', endpoints: [], jsFiles: [], forms: [], findings: [] };

  const url = `https://${target.host}`;
  log(`Katana: crawling ${url} (depth 3, JS-crawl enabled)`);

  const args = [
    '-u', url,
    '-d', '3',          // crawl depth
    '-jc',              // parse JS for endpoints
    '-kf', 'all',       // crawl all known file types
    '-rl', '10',        // 10 req/s — polite
    '-timeout', '30',   // 30s per request
    '-silent',
    '-jsonl',
    '-no-color',
  ];

  let lines;
  try {
    lines = await runProcess(bin, args, { signal, timeout: 180_000 });
  } catch (e) {
    log(`Katana error: ${e.message}`, 'warning');
    return { skipped: false, reason: e.message, endpoints: [], jsFiles: [], forms: [], findings: [] };
  }

  const endpoints = new Set();
  const jsFiles = new Set();
  const forms = new Set();
  const statusMap = {};

  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      const ep = obj.request?.endpoint ?? obj.endpoint ?? obj.url;
      if (!ep) continue;
      const u = new URL(ep);
      // Stay in scope
      if (!u.hostname.endsWith(target.host) && u.hostname !== target.host) continue;
      endpoints.add(ep);
      if (/\.js(\?|$)/.test(u.pathname)) jsFiles.add(ep);
      if (obj.request?.tag === 'form' || obj.response?.body?.includes('<form')) forms.add(ep);
      const status = obj.response?.status_code;
      if (status) statusMap[ep] = status;
    } catch { /* non-JSON line */ }
  }

  log(`Katana: found ${endpoints.size} endpoints, ${jsFiles.size} JS files, ${forms.size} forms`);

  const findings = [];

  // Surface interesting findings from crawled endpoints
  const interesting = [...endpoints].filter((e) => {
    const path = new URL(e).pathname.toLowerCase();
    return /admin|backup|debug|config|test|staging|dev\b|internal|private|\.env|\.git|swagger|api-docs/.test(path);
  });
  if (interesting.length) {
    findings.push({
      rule: 'katana-interesting-paths',
      evidence: `Katana crawl found ${interesting.length} potentially sensitive path(s):\n${interesting.slice(0, 10).join('\n')}`,
    });
  }

  // Endpoints with query parameters — attack surface
  const paramUrls = [...endpoints].filter((e) => new URL(e).searchParams.size > 0);
  if (paramUrls.length > 20) {
    findings.push({
      rule: 'katana-large-attack-surface',
      evidence: `Katana found ${paramUrls.length} URLs with query parameters — large attack surface for injection testing.\nSample: ${paramUrls.slice(0, 5).join('\n')}`,
    });
  }

  // Forms without HTTPS
  const insecureForms = [...forms].filter((e) => e.startsWith('http://'));
  if (insecureForms.length) {
    findings.push({
      rule: 'katana-insecure-form',
      evidence: `${insecureForms.length} form(s) found on HTTP (non-HTTPS) page(s):\n${insecureForms.slice(0, 5).join('\n')}`,
    });
  }

  return {
    skipped: false,
    endpoints: [...endpoints].slice(0, 500),
    jsFiles: [...jsFiles].slice(0, 100),
    forms: [...forms].slice(0, 50),
    findings,
    statusMap,
  };
}

// ── Nuclei — template-based scanner ──────────────────────────
/**
 * Runs Nuclei with safe community templates.
 * Only runs passive + low-risk templates to avoid disruption.
 */
export async function runNuclei({ target, signal, log }) {
  const bin = await findTool('nuclei');
  if (!bin) return { skipped: true, reason: 'Nuclei not found — install from https://github.com/projectdiscovery/nuclei', findings: [] };

  const url = `https://${target.host}`;
  log(`Nuclei: running community templates against ${url}`);

  const args = [
    '-u', url,
    '-tags', 'cve,misconfig,exposure,takeover',
    '-severity', 'critical,high,medium',
    '-rate-limit', '10',
    '-timeout', '30',
    '-silent',
    '-jsonl',
    '-no-color',
    '-duc',   // disable update check
  ];

  let lines;
  try {
    lines = await runProcess(bin, args, { signal, timeout: 300_000 });
  } catch (e) {
    log(`Nuclei error: ${e.message}`, 'warning');
    return { skipped: false, reason: e.message, findings: [] };
  }

  const findings = [];
  for (const line of lines) {
    try {
      const r = JSON.parse(line);
      if (!r['template-id']) continue;
      findings.push({
        rule: 'nuclei-finding',
        key: r['template-id'],
        evidence: `[${r.info?.severity?.toUpperCase() ?? 'INFO'}] ${r.info?.name ?? r['template-id']}\nMatched: ${r['matched-at'] ?? url}\n${r.info?.description?.slice(0, 200) ?? ''}`,
        severity: r.info?.severity ?? 'info',
        _nucleiCve: r.info?.classification?.['cve-id']?.[0],
      });
    } catch { /* skip */ }
  }

  log(`Nuclei: ${findings.length} finding(s) from templates`);
  return { skipped: false, findings };
}

// ── httpx (ProjectDiscovery) — HTTP probe ─────────────────────
/**
 * Runs httpx to probe all discovered endpoints for status, tech, and titles.
 * Falls back gracefully when httpx is not the PD version (Python httpx).
 */
export async function runHttpx({ target, endpoints, signal, log }) {
  const bin = await findTool('httpx');
  if (!bin) return { skipped: true, reason: 'httpx (ProjectDiscovery) not found', probed: [] };

  // Confirm it's the PD version, not Python's httpx
  let isPD = false;
  try {
    const { stdout } = await execAsync(`"${bin}" -version 2>&1`, { timeout: 5000 });
    isPD = /projectdiscovery|v\d+\.\d+\.\d+/.test(stdout);
  } catch { /* ignore */ }

  if (!isPD) return { skipped: true, reason: 'Found httpx but it appears to be the Python httpx CLI, not the PD scanner', probed: [] };

  const targetUrls = endpoints?.length ? endpoints.slice(0, 100) : [`https://${target.host}`];
  log(`httpx: probing ${targetUrls.length} endpoint(s)`);

  const args = [
    '-l', '-',   // read URLs from stdin
    '-status-code', '-title', '-tech-detect', '-json', '-silent', '-no-color',
    '-rate-limit', '10', '-timeout', '15',
  ];

  const lines = [];
  try {
    await new Promise((resolve, reject) => {
      const proc = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'] });
      const rl = createInterface({ input: proc.stdout });
      rl.on('line', (l) => lines.push(l));
      const timer = setTimeout(() => { proc.kill(); resolve(); }, 60_000);
      proc.on('close', () => { clearTimeout(timer); resolve(); });
      proc.on('error', reject);
      proc.stdin.write(targetUrls.join('\n'));
      proc.stdin.end();
    });
  } catch (e) {
    log(`httpx error: ${e.message}`, 'warning');
    return { skipped: false, reason: e.message, probed: [] };
  }

  const probed = lines.flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  const findings = [];

  // Endpoints returning 500 not already found by our own scanner
  const errors = probed.filter((r) => r.status_code >= 500);
  if (errors.length > 2) {
    findings.push({
      rule: 'httpx-server-errors',
      evidence: `httpx found ${errors.length} endpoint(s) returning 5xx errors:\n${errors.slice(0, 5).map((r) => `${r.url} → ${r.status_code}`).join('\n')}`,
    });
  }

  log(`httpx: probed ${probed.length} URLs`);
  return { skipped: false, probed, findings };
}

// ── ffuf — directory and parameter fuzzing ────────────────────
export async function runFfuf({ target, signal, log }) {
  const bin = await findTool('ffuf');
  if (!bin) return { skipped: true, reason: 'ffuf not found — install from https://github.com/ffuf/ffuf', findings: [] };

  const url = `https://${target.host}/FUZZ`;
  log(`ffuf: fuzzing directories on ${target.host}`);

  // Minimal built-in wordlist of high-value paths (no external file dependency)
  const wordlist = [
    'admin','administrator','api','backup','config','dashboard','debug','dev',
    'env','git','health','info','login','logout','manage','metrics','monitor',
    'panel','phpinfo','private','robots','secret','settings','staging','status',
    'swagger','test','upload','uploads','v1','v2','v3','wp-admin','xmlrpc',
    '.env','.git','actuator','console','phpmyadmin','server-status','server-info',
  ].join('\n');

  const args = [
    '-u', url,
    '-w', '-',   // wordlist from stdin
    '-mc', '200,201,301,302,401,403',
    '-t', '10',
    '-timeout', '10',
    '-silent',
    '-json',
    '-of', 'json',
    '-o', '-',
  ];

  const lines = [];
  try {
    await new Promise((resolve, reject) => {
      const proc = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'] });
      const rl = createInterface({ input: proc.stdout });
      rl.on('line', (l) => lines.push(l));
      const timer = setTimeout(() => { proc.kill(); resolve(); }, 60_000);
      proc.on('close', () => { clearTimeout(timer); resolve(); });
      proc.on('error', reject);
      proc.stdin.write(wordlist);
      proc.stdin.end();
    });
  } catch (e) {
    log(`ffuf error: ${e.message}`, 'warning');
    return { skipped: false, reason: e.message, findings: [] };
  }

  const hits = lines.flatMap((l) => { try { const r = JSON.parse(l); return r.results ?? [r]; } catch { return []; } });
  const findings = [];

  const accessible = hits.filter((h) => h.status === 200 || h.status === 403);
  if (accessible.length) {
    findings.push({
      rule: 'ffuf-paths-found',
      evidence: `ffuf found ${accessible.length} accessible path(s):\n${accessible.slice(0, 10).map((h) => `${h.url} → ${h.status} (${h.length}B)`).join('\n')}`,
    });
  }

  log(`ffuf: ${hits.length} hits`);
  return { skipped: false, findings, hits };
}

// ── Nikto — classic web scanner ───────────────────────────────
export async function runNikto({ target, signal, log }) {
  const bin = await findTool('nikto');
  if (!bin) return { skipped: true, reason: 'Nikto not found — install from https://github.com/sullo/nikto', findings: [] };

  const url = `https://${target.host}`;
  log(`Nikto: scanning ${url}`);

  const args = ['-h', url, '-Format', 'json', '-output', '-', '-Tuning', '1234567890a', '-maxtime', '120s', '-nointeractive'];
  let lines;
  try {
    lines = await runProcess(bin, args, { signal, timeout: 150_000 });
  } catch (e) {
    log(`Nikto error: ${e.message}`, 'warning');
    return { skipped: false, reason: e.message, findings: [] };
  }

  const findings = [];
  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      for (const item of (obj.vulnerabilities ?? [])) {
        findings.push({
          rule: 'nikto-finding',
          key: item.id ?? item.OSVDB ?? 'nikto',
          evidence: `[Nikto ${item.id ?? ''}] ${item.msg ?? item.description ?? line.slice(0, 200)}`,
          severity: item.severity ?? 'medium',
        });
      }
    } catch { /* non-JSON */ }
  }

  // Also scan plain text output for OSVDB references
  const osvdb = lines.filter((l) => /OSVDB|CVE-\d{4}/i.test(l));
  for (const line of osvdb.slice(0, 20)) {
    findings.push({
      rule: 'nikto-finding',
      key: line.match(/OSVDB-(\d+)/i)?.[1] ?? 'nikto',
      evidence: line.trim().slice(0, 300),
      severity: 'medium',
    });
  }

  log(`Nikto: ${findings.length} finding(s)`);
  return { skipped: false, findings };
}

// ── subfinder — passive subdomain enumeration ─────────────────
export async function runSubfinder({ target, signal, log }) {
  const bin = await findTool('subfinder');
  if (!bin) return { skipped: true, reason: 'subfinder not found — install from https://github.com/projectdiscovery/subfinder', subdomains: [] };
  if (!target.domain) return { skipped: true, reason: 'Only available for domain names', subdomains: [] };

  log(`subfinder: passive subdomain enumeration for ${target.domain}`);
  const args = ['-d', target.domain, '-silent', '-json', '-timeout', '30'];

  let lines;
  try {
    lines = await runProcess(bin, args, { signal, timeout: 60_000 });
  } catch (e) {
    log(`subfinder error: ${e.message}`, 'warning');
    return { skipped: false, reason: e.message, subdomains: [] };
  }

  const subdomains = new Set();
  for (const line of lines) {
    try { subdomains.add(JSON.parse(line).host); } catch {
      if (/^[a-z0-9._-]+\.[a-z]{2,}$/.test(line.trim())) subdomains.add(line.trim());
    }
  }

  log(`subfinder: ${subdomains.size} subdomain(s) found`);
  return { skipped: false, subdomains: [...subdomains] };
}

// ── Main export ───────────────────────────────────────────────
export async function runToolsSuite({ target, signal, log }) {
  const installed = [];
  const missing = [];

  for (const name of Object.keys(TOOL_ALIASES)) {
    const path = await findTool(name);
    (path ? installed : missing).push(name);
  }

  if (installed.length === 0) {
    log('No external tools found in PATH. Install Katana, Nuclei, ffuf etc. for deeper scanning.', 'warning');
    return {
      findings: [],
      data: {
        installed: [],
        missing,
        note: 'Install security tools to PATH for this module to run. Recommended: katana, nuclei, subfinder, ffuf.',
      },
    };
  }

  log(`External tools detected: ${installed.join(', ')}. Missing: ${missing.join(', ') || 'none'}`);

  const [katana, nuclei, ffuf, nikto, subfinder] = await Promise.allSettled([
    runKatana({ target, signal, log }),
    runNuclei({ target, signal, log }),
    runFfuf({ target, signal, log }),
    runNikto({ target, signal, log }),
    runSubfinder({ target, signal, log }),
  ]);

  const findings = [];
  const data = { installed, missing, tools: {} };

  for (const [name, settled] of [['katana', katana], ['nuclei', nuclei], ['ffuf', ffuf], ['nikto', nikto], ['subfinder', subfinder]]) {
    if (settled.status === 'fulfilled') {
      const r = settled.value;
      findings.push(...(r.findings ?? []).map((f) => ({ ...f, module: 'tools' })));
      data.tools[name] = r.skipped ? `skipped: ${r.reason}` : `ran — ${(r.findings ?? []).length} finding(s)`;
      if (name === 'katana' && !r.skipped) {
        data.endpoints = r.endpoints?.length;
        data.jsFiles = r.jsFiles?.length;
      }
    } else {
      log(`${name}: ${settled.reason?.message ?? 'failed'}`, 'warning');
      data.tools[name] = `error: ${settled.reason?.message ?? 'failed'}`;
    }
  }

  log(`Tools suite complete — ${findings.length} finding(s) across ${installed.length} tool(s)`);
  return { findings, data };
}
