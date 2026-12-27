import { inspectPageCode } from './page-code.js';

/**
 * Reads the whole site, not only its start page. It follows ordinary links and
 * the sitemap like a search engine does: only GET requests, robots.txt is
 * respected, and it slows down or stops when the server asks for it.
 */
const FILES = /\.(?:jpe?g|png|gif|webp|avif|svg|ico|css|js|mjs|map|json|xml|txt|pdf|zip|gz|rar|7z|tar|exe|dmg|apk|docx?|xlsx?|pptx?|csv|mp[34]|webm|mov|wav|ogg|woff2?|ttf|eot)$/i;
// Following these could change something, for example end a session or empty a cart.
const ACTIONS = /(?:log|sign)-?_?(?:out|off)|delete|remove|unsubscribe|add-to-cart|cart\/add|[?&](?:action|do)=/i;
const MAX_FOUND = 5000;
const MAX_SCRIPTS = 30;
const WORKERS = 4;
const TIME_LIMIT = 150_000;

/** The rules of robots.txt that apply to ReconX (or to everyone). */
export function parseRobots(text) {
  const groups = new Map();
  const sitemaps = [];
  let agents = [];
  let open = false; // consecutive User-agent lines share one group
  for (const line of text.split(/\r?\n/)) {
    const [, field, value] = line.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i) ?? [];
    const name = field?.toLowerCase();
    if (name === 'sitemap') sitemaps.push(value);
    else if (name === 'user-agent') {
      if (!open) agents = [];
      agents.push(value.toLowerCase());
      if (!groups.has(value.toLowerCase())) groups.set(value.toLowerCase(), { rules: [], delay: 0 });
      open = true;
    } else if (name) {
      open = false;
      for (const agent of agents) {
        const group = groups.get(agent);
        if (name === 'crawl-delay') group.delay = Number(value) || 0;
        else if ((name === 'allow' || name === 'disallow') && value) group.rules.push({ allow: name === 'allow', path: value });
      }
    }
  }
  const { rules, delay } = groups.get('reconx') ?? groups.get('*') ?? { rules: [], delay: 0 };
  const matches = (rule, path) => {
    const parts = rule.replace(/\$$/, '').split('*');
    let at = 0;
    for (const [i, part] of parts.entries()) {
      const found = i === 0 ? (path.startsWith(part) ? 0 : -1) : path.indexOf(part, at);
      if (found < 0) return false;
      at = found + part.length;
    }
    return !rule.endsWith('$') || at === path.length || (parts.length > 1 && path.endsWith(parts.at(-1)));
  };
  return {
    sitemaps, delay,
    // The longest matching rule decides; "allow" wins a tie.
    allows: (path) => rules.filter((r) => matches(r.path, path)).sort((a, b) => b.path.length - a.path.length || b.allow - a.allow)[0]?.allow ?? true,
  };
}

/** Debug pages of web frameworks. They appear with any status code. */
export function findDebugPage(body) {
  if (/You.re seeing this error because you have <code>DEBUG = True<\/code>/i.test(body)) return 'Django';
  if (/<title>[^<]*<\/title>[\s\S]*(?:window\.ignite\(|laravel-exceptions-renderer)/i.test(body)) return 'Laravel';
  if (/id="sfwdt[0-9a-z]+"/i.test(body)) return 'Symfony';
  return null;
}

/** Error text that was written for developers. Code samples in articles do not count. */
export function findErrorText(body, status) {
  const text = body.replace(/<(pre|code|textarea)\b[\s\S]*?<\/\1>/gi, '');
  if (/<b>(?:Fatal error|Parse error|Warning|Notice|Deprecated)<\/b>:.{1,400}? on line <b>\d+<\/b>/is.test(text)) return 'a PHP error with a file path';
  if (/You have an error in your SQL syntax; check the manual/i.test(text)) return 'a database error';
  if (status < 500) return null;
  if (/Traceback \(most recent call last\)/.test(body)) return 'a Python stack trace';
  if (/Server Error in '[^']*' Application/.test(body)) return 'an ASP.NET error page';
  if (/^\s*at [\w.$<>]+\([\w$]+\.java:\d+\)/m.test(body)) return 'a Java stack trace';
  if (/\bat (?:[\w.<>]+ )?\(?(?:\/|[A-Z]:\\|file:\/\/)[^\s)]+:\d+:\d+\)?/.test(body)) return 'a Node.js stack trace';
  return null;
}

const attributes = (html, tag, name) =>
  [...html.matchAll(new RegExp(`<${tag}\\b[^>]*?\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'gi'))].map((m) => (m[1] ?? m[2] ?? m[3]).replaceAll('&amp;', '&').trim());

export async function readPages({ target, http, signal, log, limit, selected, onProgress, inspectHeaders }) {
  const home = await http.home();
  if (home.offsite) throw new Error(`The site redirects to ${home.offsite}, which is out of scope.`);
  const origin = new URL(home.url).origin;
  const known = new Set((await http.scripts()).map((s) => s.url));

  // This module has its own allowance, so the other modules keep theirs.
  const reserved = http.budget - http.sent;
  http.budget = http.sent + limit + MAX_SCRIPTS + 8;
  try {
    return await crawl();
  } finally {
    http.budget = http.sent + reserved;
  }

  async function crawl() {
    const quiet = async (url) => {
      try { return await http.get(url); } catch { signal?.throwIfAborted(); return null; }
    };
    const robotsUrl = new URL('/robots.txt', origin);
    const robotsFile = http.inScope(robotsUrl) ? await quiet(robotsUrl.href) : null;
    const robots = parseRobots(robotsFile?.status === 200 && !/^\s*</.test(robotsFile.body) ? robotsFile.body : '');

    const found = new Map(); // path → first address seen; "?…" variants count as one page
    const queue = [];
    const skipped = { robots: 0, scope: 0 };
    const add = (href, base) => {
      if (!href || found.size >= MAX_FOUND || !URL.canParse(href, base)) return;
      const url = new URL(href, base);
      url.hash = '';
      const path = url.pathname;
      if (url.origin !== origin || found.has(path) || path.length > 300 || FILES.test(path) || ACTIONS.test(path + url.search)) return;
      found.set(path, url.href);
      if (!http.inScope(url)) skipped.scope++;
      else if (!robots.allows(path + url.search)) skipped.robots++;
      else queue.push(url.href);
    };

    const scripts = new Set();
    const issues = new Map();
    const pages = [];
    const note = (path, { rule, key, ...f }) => {
      const id = `${rule}:${key ?? ''}`;
      if (!issues.has(id)) issues.set(id, { rule, key, ...f, paths: [] });
      issues.get(id).paths.push(path);
    };
    // What the start page already told the other modules is not reported twice.
    const idOf = (f) => `${f.rule}:${f.key ?? ''}`;
    const already = new Set([
      ...(selected.includes('headers') ? inspectHeaders({ ...home, lab: target.lab }).findings : []),
      ...(selected.includes('content') ? inspectPageCode(home, await http.scripts()).findings : []),
    ].map(idOf));

    const inspect = (res) => {
      const path = new URL(res.url).pathname;
      const html = /html/i.test(res.headers['content-type'] ?? '') || /^\s*<(!doctype|html)/i.test(res.body);
      const problems = [];
      const debug = findDebugPage(res.body);
      if (debug) problems.push({ rule: 'debug-mode', seen: `${debug} debug page` });
      const errorText = debug ? null : findErrorText(res.body, res.status);
      if (errorText) problems.push({ rule: 'page-errors', seen: errorText });
      else if (res.status >= 500) problems.push({ rule: 'page-server-error' });
      if (html && res.status === 200) {
        if (/<title>\s*(?:Index of \/|Directory listing for )/i.test(res.body)) problems.push({ rule: 'page-listing' });
        problems.push(...inspectHeaders({ ...res, lab: target.lab }).findings, ...inspectPageCode(res, []).findings);
        for (const src of attributes(res.body, 'script', 'src')) {
          if (URL.canParse(src, res.url)) scripts.add(new URL(src, res.url).href);
        }
        for (const href of attributes(res.body, 'a', 'href')) add(href, res.url);
      }
      const news = problems.filter((f) => !already.has(idOf(f)));
      news.forEach((f) => note(path, f));
      pages.push({ path, status: res.status, issues: news.length });
    };

    found.set(new URL(home.url).pathname, home.url);
    inspect(home);
    const sitemaps = (robots.sitemaps.length ? robots.sitemaps : ['/sitemap.xml']).slice(0, 5);
    for (let i = 0; i < sitemaps.length && i < 5; i++) {
      const url = URL.canParse(sitemaps[i], origin) ? new URL(sitemaps[i], origin) : null;
      if (!url || !http.inScope(url) || /\.gz$/i.test(url.pathname)) continue;
      const file = await quiet(url.href);
      if (file?.status !== 200) continue;
      const entries = [...file.body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/gi)].map((m) => m[1].replaceAll('&amp;', '&'));
      if (/<sitemapindex/i.test(file.body)) sitemaps.push(...entries);
      else entries.forEach((e) => add(e, origin));
    }
    log(`Found ${found.size} pages so far · reading up to ${limit}`);

    // One shared timetable: at most five requests per second, fewer if asked.
    let gap = Math.max(target.lab ? 0 : 200, Math.min(robots.delay, 10) * 1000);
    let next = 0;
    let failures = 0;
    let pauses = 0;
    let stopped = null;
    let running = 0;
    const until = performance.now() + TIME_LIMIT;
    const turn = async () => {
      const at = Math.max(performance.now(), next);
      next = at + gap;
      if (at > until) { stopped ??= 'time'; return; }
      const wait = at - performance.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      signal?.throwIfAborted();
    };
    const worker = async () => {
      while (!stopped && pages.length + running < limit) {
        const url = queue.shift();
        if (!url) {
          if (!running) return;
          await new Promise((r) => setTimeout(r, 50)); // another worker may still find links
          signal?.throwIfAborted();
          continue;
        }
        running++;
        try {
          await turn();
          if (stopped) return;
          const res = await quiet(url);
          const slowDown = res?.status === 429 || (res?.status === 503 && res.headers['retry-after']);
          if (slowDown) {
            queue.unshift(url);
            if (++pauses > 3) { stopped = 'busy'; return; }
            const seconds = Math.min(Math.max(Number(res.headers['retry-after']) || 5, 1), 30);
            log(`The server asked for a break: waiting ${seconds} s`, 'warning');
            gap = Math.max(gap * 2, 250);
            next = Math.max(next, performance.now() + seconds * 1000);
            continue;
          }
          failures = !res || res.status >= 500 ? failures + 1 : 0;
          if (failures >= 5) stopped = 'errors'; // do not add load to a site in trouble
          if (!res) continue;
          if (res.status >= 300 && res.status < 400) add(res.headers.location, res.url);
          else inspect(res);
          if (pages.length % 25 === 0) log(`${pages.length} pages read`);
          onProgress(pages.length / Math.min(limit, pages.length + queue.length + 1));
        } finally {
          running--;
        }
      }
    };
    await Promise.all(Array.from({ length: WORKERS }, worker));

    // Scripts that only appear on inner pages.
    let read = 0;
    for (const href of scripts) {
      const url = new URL(href);
      if (stopped || read >= MAX_SCRIPTS) break;
      if (known.has(href) || !http.inScope(url) || !robots.allows(url.pathname)) continue;
      await turn();
      if (stopped) break;
      const res = await quiet(href);
      read++;
      if (res?.status !== 200 || /^\s*</.test(res.body)) continue;
      const code = inspectPageCode({ url: home.url, body: '' }, [{ url: href, path: url.pathname, body: res.body }]);
      code.findings.filter((f) => !already.has(idOf(f))).forEach((f) => note(url.pathname, f));
    }

    const plural = (n) => `${n} ${n === 1 ? 'page' : 'pages'}`;
    const own = (rule) => rule.startsWith('page-') || rule === 'debug-mode';
    const findings = [...issues.values()].map(({ rule, key, title, severity, seen, paths, evidence }) => ({
      rule, key: own(rule) ? undefined : `${key ? `${key}-` : ''}pages`, ...(severity && { severity }), ...(title && { title }),
      inside: !own(rule),
      affected: paths.length === 1 ? paths[0] : `${paths[0]} and ${paths.length - 1} more`,
      evidence: [
        `Seen on ${plural(paths.length)} of ${pages.length}${seen ? `: ${seen}` : ''}.`,
        ...paths.slice(0, 10), ...(paths.length > 10 ? [`… and ${paths.length - 10} more`] : []),
        ...(paths.length === 1 && evidence && !evidence.includes(paths[0]) ? [evidence] : []),
      ].join('\n'),
    }));
    const left = queue.length;
    const reason = {
      time: 'The time limit was reached.', busy: 'The server asked us to slow down several times, so we stopped.', errors: 'The server failed several times in a row, so we stopped.',
    }[stopped] ?? (left ? `The limit of ${limit} pages was reached.` : null);
    const thin = pages.length <= 2 && !left && scripts.size > 0;
    log(`${plural(pages.length)} read · ${left ? `${left} not read` : 'nothing left out'}`);
    return {
      findings,
      incomplete: !!stopped,
      data: {
        checked: pages.length, found: found.size, notChecked: left, limit, skippedByRobots: skipped.robots, outOfScope: skipped.scope,
        broken: pages.filter((p) => p.status === 404 || p.status === 410).length, scripts: read,
        note: reason ?? (thin ? 'This site builds its pages with JavaScript, so only a few links are visible from outside.' : null),
        pages: pages.sort((a, b) => b.issues - a.issues || a.path.localeCompare(b.path)),
      },
    };
  }
}
