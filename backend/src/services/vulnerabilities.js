import { config } from '../config.js';
import { now, sql } from '../db.js';

/**
 * Published vulnerabilities for a software version, from public sources:
 *
 *   OSV.dev           JavaScript libraries
 *   NVD               servers, languages and CMSs
 *   CISA KEV          which ones are known to be used in real attacks
 *   FIRST EPSS        how likely each one is to be used in the next 30 days
 *   endoflife.date    whether the version still receives fixes
 *
 * Only the product name and version are sent, never the target. Answers are kept
 * for a day; if a source is down, the last known answer is used.
 */
const DAY = 864e5;
const OSV = { jQuery: 'jquery', Bootstrap: 'bootstrap', AngularJS: 'angular', Lodash: 'lodash', 'Vue.js': 'vue', React: 'react', 'Next.js': 'next' };
const NVD = { 'Apache HTTP Server': 'apache:http_server', nginx: 'f5:nginx', PHP: 'php:php', WordPress: 'wordpress:wordpress' };
const LIFECYCLE = { PHP: 'php', nginx: 'nginx', Drupal: 'drupal', Bootstrap: 'bootstrap', 'Next.js': 'nextjs' };
const LEVEL = { critical: 'critical', high: 'high', moderate: 'medium', medium: 'medium', low: 'low' };

async function request(url, options = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000), ...options });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.json();
}

const loading = new Map();
/** Keeps a day-old answer, shares one request between scans, and survives an outage. */
async function cached(key, load) {
  const row = sql('SELECT * FROM feed_cache WHERE key = ?').get(key);
  if (row && Date.now() - Date.parse(row.fetched_at) < DAY) return JSON.parse(row.data);
  if (!loading.has(key)) {
    loading.set(key, (async () => {
      try {
        const data = await load();
        sql('INSERT OR REPLACE INTO feed_cache (key, data, fetched_at) VALUES (?, ?, ?)').run(key, JSON.stringify(data), now());
        return data;
      } catch (e) {
        if (row) return JSON.parse(row.data);
        throw e;
      } finally {
        loading.delete(key);
      }
    })());
  }
  return loading.get(key);
}

/** Ends at a full sentence if possible, otherwise at a whole word. */
function shorten(text, max = 240) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const sentence = cut.match(/^.{80,}[.!?](?= )/)?.[0];
  return sentence ?? `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

export function readOsv({ vulns = [] }, name, version, compare) {
  return vulns.filter((v) => !v.withdrawn).map((v) => {
    const events = v.affected.filter((a) => a.package?.name === name && a.package.ecosystem === 'npm').flatMap((a) => a.ranges ?? []).flatMap((r) => r.events);
    const fixes = events.map((e) => e.fixed).filter((f) => /^\d+(\.\d+)*$/.test(f ?? '') && compare(f, version) > 0).sort(compare);
    return {
      id: v.aliases?.find((a) => a.startsWith('CVE-')) ?? v.id,
      severity: LEVEL[v.database_specific?.severity?.toLowerCase()] ?? 'medium', score: null,
      summary: shorten(v.summary ?? v.details ?? ''), fixed: fixes[0] ?? null,
    };
  });
}

/**
 * `product` is "vendor:name". Entries that name no version at all are skipped: they
 * match every release for ever, so even a fully updated server would be reported.
 */
export function readNvd({ vulnerabilities = [] }, product, version) {
  const ranges = (c) => (c.configurations ?? []).flatMap((x) => x.nodes).flatMap((n) => n.cpeMatch)
    .filter((m) => m.vulnerable && m.criteria.startsWith(`cpe:2.3:a:${product}:`))
    .filter((m) => m.versionEndExcluding || m.versionEndIncluding || !['*', '-'].includes(m.criteria.split(':')[5]));
  return vulnerabilities.map((v) => v.cve).filter((c) => c.vulnStatus !== 'Rejected' && !c.cveTags?.some((t) => t.tags.includes('disputed')) && ranges(c).length).map((c) => {
    const fixes = ranges(c).map((m) => m.versionEndExcluding).filter((f) => /^\d+(\.\d+)*$/.test(f ?? '') && compare(f, version) > 0).sort(compare);
    const m = c.metrics ?? {};
    const metric = [m.cvssMetricV40, m.cvssMetricV31, m.cvssMetricV30, m.cvssMetricV2].find((x) => x?.length);
    const best = metric?.find((x) => x.type === 'Primary') ?? metric?.[0];
    return {
      id: c.id, severity: LEVEL[(best?.cvssData.baseSeverity ?? best?.baseSeverity ?? 'medium').toLowerCase()] ?? 'low', score: best?.cvssData.baseScore ?? null,
      summary: shorten(c.descriptions.find((d) => d.lang === 'en')?.value ?? ''), fixed: fixes[0] ?? null,
    };
  });
}

const ORDER = ['critical', 'high', 'medium', 'low'];

/** Most urgent first: used in attacks, then severity, then likelihood. */
const byUrgency = (a, b) => b.exploited - a.exploited || ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity) || (b.epss ?? 0) - (a.epss ?? 0);

async function enrich(items) {
  const ids = items.map((i) => i.id).filter((id) => id.startsWith('CVE-'));
  if (!ids.length) return items.map((i) => ({ ...i, exploited: false, epss: null }));
  const [kev, epss] = await Promise.all([
    cached('kev', async () => (await request('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json')).vulnerabilities.map((v) => v.cveID)).catch(() => []),
    cached(`epss:${ids.join(',')}`, async () => Object.fromEntries((await request(`https://api.first.org/data/v1/epss?cve=${ids.slice(0, 100).join(',')}`)).data.map((d) => [d.cve, Number(d.epss)]))).catch(() => ({})),
  ]);
  const attacked = new Set(kev);
  return items.map((i) => ({ ...i, exploited: attacked.has(i.id), epss: epss[i.id] ?? null }));
}

const compare = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

/** The date support ended ('ended' if the date is unknown), or null while it is supported or unknown. */
async function endOfLife(name, version) {
  if (!LIFECYCLE[name]) return null;
  const cycles = await cached(`eol:${name}`, () => request(`https://endoflife.date/api/${LIFECYCLE[name]}.json`));
  const cycle = cycles.find((c) => version === String(c.cycle) || version.startsWith(`${c.cycle}.`));
  if (!cycle || cycle.eol === false) return null;
  return cycle.eol === true ? 'ended' : cycle.eol <= now().slice(0, 10) ? cycle.eol : null;
}

/**
 * Returns { source, total, items, endOfLife } or null when no source covers the
 * software or none of them answered. The scanner then uses its built-in list.
 */
export async function lookupVulnerabilities(name, version) {
  if (!config.vulnFeeds || !/^\d+(\.\d+)*$/.test(version ?? '')) return null;
  const load = OSV[name]
    ? async () => readOsv(await request('https://api.osv.dev/v1/query', {
      method: 'POST', body: JSON.stringify({ package: { name: OSV[name], ecosystem: 'npm' }, version }),
    }), OSV[name], version, compare)
    : NVD[name]
      ? async () => readNvd(await request(
        `https://services.nvd.nist.gov/rest/json/cves/2.0?cpeName=cpe:2.3:a:${NVD[name]}:${version}:*:*:*:*:*:*:*&isVulnerable`,
        { headers: config.nvdApiKey ? { apiKey: config.nvdApiKey } : {} }), NVD[name], version)
      : null;
  const [found, ended] = await Promise.all([
    load ? cached(`cve:${name}:${version}`, load).then(enrich).then((l) => l.sort(byUrgency)).catch(() => null) : null,
    endOfLife(name, version).catch(() => null),
  ]);
  if (!found && !ended) return null;
  return { source: found ? (OSV[name] ? 'OSV.dev' : 'NVD') : 'endoflife.date', total: found?.length ?? 0, items: (found ?? []).slice(0, 10), endOfLife: ended };
}
