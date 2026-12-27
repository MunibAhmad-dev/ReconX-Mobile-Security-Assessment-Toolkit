/** Recognises software from headers, cookies and HTML, and flags known-bad versions. */
const V = '(\\d+(?:\\.\\d+)+)';
const SIGNATURES = [
  // name, group, where to look, pattern (group 1 = version), confidence %
  ['nginx', 'Web server', 'server', new RegExp(`nginx(?:/${V})?`, 'i'), 95],
  ['Apache HTTP Server', 'Web server', 'server', new RegExp(`apache(?:/${V})?`, 'i'), 95],
  ['Microsoft IIS', 'Web server', 'server', new RegExp(`microsoft-iis(?:/${V})?`, 'i'), 95],
  ['LiteSpeed', 'Web server', 'server', /litespeed/i, 95],
  ['Caddy', 'Web server', 'server', /caddy/i, 95],
  ['Cloudflare', 'CDN', 'server', /cloudflare/i, 95],
  ['Cloudflare', 'CDN', 'cf-ray', /./, 95],
  ['Fastly', 'CDN', 'x-served-by', /cache-/i, 80],
  ['Amazon CloudFront', 'CDN', 'x-amz-cf-id', /./, 95],
  ['Akamai', 'CDN', 'server', /akamai/i, 95],
  ['Vercel', 'Hosting', 'x-vercel-id', /./, 95],
  ['Netlify', 'Hosting', 'x-nf-request-id', /./, 95],
  ['GitHub Pages', 'Hosting', 'server', /github\.com/i, 95],
  ['PHP', 'Language', 'x-powered-by', new RegExp(`php(?:/${V})?`, 'i'), 95],
  ['PHP', 'Language', 'cookie', /^PHPSESSID$/m, 80],
  ['Express', 'Framework', 'x-powered-by', /express/i, 90],
  ['ASP.NET', 'Framework', 'x-powered-by', /asp\.net/i, 95],
  ['Next.js', 'Framework', 'x-powered-by', /next\.js/i, 95],
  ['Next.js', 'Framework', 'html', /\/_next\/static\//, 90],
  ['Nuxt', 'Framework', 'html', /\/_nuxt\//, 90],
  ['Laravel', 'Framework', 'cookie', /^laravel_session$/m, 90],
  ['Django', 'Framework', 'cookie', /^csrftoken$/m, 60],
  ['Java', 'Language', 'cookie', /^JSESSIONID$/m, 75],
  ['WordPress', 'CMS', 'html', new RegExp(`<meta name="generator" content="WordPress ?${V}?`, 'i'), 98],
  ['WordPress', 'CMS', 'html', /\/wp-(?:content|includes)\//, 90],
  ['Drupal', 'CMS', 'x-generator', /drupal (\d+)/i, 95],
  ['Joomla', 'CMS', 'html', /<meta name="generator" content="Joomla/i, 95],
  ['Shopify', 'CMS', 'html', /cdn\.shopify\.com/, 85],
  ['Wix', 'CMS', 'html', /static\.wixstatic\.com/, 85],
  ['Moodle', 'CMS', 'cookie', /^MoodleSession/m, 90],
  ['jQuery', 'JavaScript library', 'html', new RegExp(`jquery(?:[-./@]|/)${V}(?:/jquery)?(?:\\.slim)?(?:\\.min)?(?:\\.js|/)`, 'i'), 90],
  ['Bootstrap', 'UI library', 'html', new RegExp(`bootstrap[-./@]${V}`, 'i'), 90],
  ['AngularJS', 'JavaScript library', 'html', new RegExp(`angular(?:js|\\.js)?[-./@](1(?:\\.\\d+)+)`, 'i'), 90],
  ['Lodash', 'JavaScript library', 'html', new RegExp(`lodash(?:\\.js)?[-./@]${V}`, 'i'), 90],
  ['React', 'JavaScript library', 'html', /data-reactroot|react-dom(?:[.@/-])/i, 75],
  ['Vue.js', 'JavaScript library', 'html', /data-v-[0-9a-f]{8}|\bvue(?:\.runtime)?(?:\.global)?(?:\.prod|\.min)\.js/i, 75],
  // The same libraries, recognised by the comment at the top of a script file.
  ['jQuery', 'JavaScript library', 'script', new RegExp(`jQuery (?:JavaScript Library )?v${V}`), 97],
  ['Bootstrap', 'UI library', 'script', new RegExp(`\\* Bootstrap v${V}`), 97],
  ['AngularJS', 'JavaScript library', 'script', /AngularJS v(1(?:\.\d+)+)/, 97],
  ['Vue.js', 'JavaScript library', 'script', new RegExp(`Vue\\.js v${V}`), 97],
  ['Sucuri', 'Firewall', 'x-sucuri-id', /./, 95],
  ['Imperva', 'Firewall', 'x-iinfo', /./, 90],
  ['AWS WAF', 'Firewall', 'x-amzn-waf-action', /./, 95],
  ['Google Analytics', 'Analytics', 'html', /googletagmanager\.com|google-analytics\.com/, 95],
];

export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}
const between = (v, from, to) => compareVersions(v, from) >= 0 && compareVersions(v, to) < 0;

// Used when the live sources do not answer. Each entry is affected when from <= version < fixed.
const KNOWN = [
  ['jQuery', '1.2', '3.5.0', 'medium', 'CVE-2020-11022', 'Cross-site scripting when HTML from users is passed to jQuery methods.'],
  ['Bootstrap', '3.0', '3.4.1', 'medium', 'CVE-2019-8331', 'Cross-site scripting through tooltip and popover options.'],
  ['Bootstrap', '4.0', '4.3.1', 'medium', 'CVE-2019-8331', 'Cross-site scripting through tooltip and popover options.'],
  ['Lodash', '0', '4.17.21', 'high', 'CVE-2021-23337', 'Command injection through the template function.'],
  ['AngularJS', '1.0', '2.0', 'medium', 'End of life', 'AngularJS stopped receiving security fixes in January 2022.'],
  ['Apache HTTP Server', '2.4.49', '2.4.51', 'critical', 'CVE-2021-41773', 'Path traversal that can expose files and run commands.'],
  ['PHP', '4.0', '8.2', 'high', 'End of life', 'This PHP branch no longer receives security fixes.'],
];

export function detectTechnology({ headers, body, scripts = [] }) {
  const sources = {
    html: body,
    script: scripts.map((f) => f.body).join('\n'),
    cookie: (headers['set-cookie'] ?? []).map((c) => c.split('=')[0].trim()).join('\n'),
  };
  const origin = { html: 'Page source', script: 'Script file', cookie: 'Cookie name' };
  const found = new Map();
  for (const [name, group, where, pattern, confidence] of SIGNATURES) {
    const text = sources[where] ?? headers[where];
    const m = text && String(text).match(pattern);
    if (!m) continue;
    const old = found.get(name);
    found.set(name, {
      name, group, version: old?.version ?? m[1] ?? null,
      confidence: Math.max(confidence, old?.confidence ?? 0),
      evidence: old?.evidence ?? origin[where] ?? `${where} header`,
    });
  }
  const leaks = ['server', 'x-powered-by', 'x-aspnet-version'].filter((h) => /\d+\.\d+/.test(headers[h] ?? ''));
  return {
    data: { technologies: [...found.values()] },
    findings: leaks.length ? [{ rule: 'version-leak', evidence: leaks.map((h) => `${h}: ${headers[h]}`).join('\n') }] : [],
  };
}

function builtIn(name, version) {
  const hit = KNOWN.find(([n, from, fixed]) => n === name && between(version, from, fixed));
  if (!hit) return null;
  const [, , fixed, severity, ref, summary] = hit;
  const ended = ref === 'End of life';
  return {
    source: 'built-in list', endOfLife: ended ? 'ended' : null, total: ended ? 0 : 1,
    items: ended ? [] : [{ id: ref, severity, score: null, summary, fixed, exploited: false, epss: null }],
  };
}

const RAISE = { low: 'medium', medium: 'high', high: 'critical', critical: 'critical' };
const LEVELS = ['critical', 'high', 'medium', 'low'];

/**
 * One finding per outdated product. Severity is that of the worst known problem,
 * one level higher if attackers are known to use it. A version read from a server
 * header is not proof (distributions patch without changing it), so it is only
 * called critical for a critical problem that is used in real attacks.
 */
export async function softwareFindings(technologies, host, lookup) {
  const findings = [];
  await Promise.all(technologies.filter((t) => t.version).map(async (tech) => {
    const { name, version, group } = tech;
    const known = (await lookup?.(name, version)) ?? builtIn(name, version);
    if (!known) return;
    tech.vulnerabilities = known.total;
    tech.endOfLife = known.endOfLife;
    if (!known.total && !known.endOfLife) return;

    const { items } = known;
    const attacked = items.filter((i) => i.exploited);
    const worst = LEVELS.find((l) => items.some((i) => i.severity === l)) ?? 'medium';
    const fromBanner = !/library/i.test(group);
    let severity = attacked.length ? RAISE[LEVELS.find((l) => attacked.some((i) => i.severity === l))] : worst;
    if (LEVELS.indexOf(worst) < LEVELS.indexOf(severity)) severity = worst;
    if (fromBanner && severity === 'critical' && !attacked.some((i) => i.severity === 'critical')) severity = 'high';
    if (known.endOfLife && severity !== 'critical') severity = 'high';

    const fixes = items.map((i) => i.fixed).filter(Boolean).sort(compareVersions);
    const count = `${known.total} known ${known.total === 1 ? 'vulnerability' : 'vulnerabilities'}`;
    findings.push({
      rule: 'known-vuln', key: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), severity,
      ref: items[0]?.id ?? 'End of life', affected: `${name} ${version}`, vulnerabilities: items.slice(0, 5),
      title: known.total ? `${name} ${version} has ${count}` : `${name} ${version} is no longer supported`,
      detail: [
        attacked.length && `Attackers are known to use ${attacked.map((i) => i.id).slice(0, 3).join(', ')}.`,
        items[0] && (/[.!?…]$/.test(items[0].summary) ? items[0].summary : `${items[0].summary}.`),
        known.endOfLife && (known.endOfLife === 'ended' ? 'This version no longer receives security fixes.' : `This version stopped receiving security fixes on ${known.endOfLife}.`),
        fromBanner && 'The version comes from a server header. Some Linux distributions fix problems without changing it, so confirm with your package manager.',
      ].filter(Boolean).join(' '),
      evidence: `Version ${version} was detected on ${host}. Source: ${known.source}.`,
      recommendation: known.endOfLife || known.total > items.length || !items.every((i) => i.fixed) ? `Move to the latest supported release of ${name}.` : `Update ${name} to ${fixes.at(-1)} or later.`,
    });
  }));
  return findings;
}
