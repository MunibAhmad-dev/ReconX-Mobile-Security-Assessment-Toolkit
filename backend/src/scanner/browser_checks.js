/**
 * Headless browser security tests using Puppeteer.
 * Dynamically imports puppeteer — if not installed, the module reports
 * a helpful message instead of failing the whole scan.
 *
 * Install: npm install puppeteer   (downloads Chromium automatically)
 */

// ── Puppeteer loader ──────────────────────────────────────────
let _puppeteer = null;
async function getPuppeteer() {
  if (_puppeteer) return _puppeteer;
  try {
    _puppeteer = (await import('puppeteer')).default;
    return _puppeteer;
  } catch {
    return null;
  }
}

async function launchBrowser(puppeteer) {
  return puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--ignore-certificate-errors',
      '--disable-features=IsolateOrigins,site-per-process',
    ],
  });
}

// ── 1. DOM XSS via reflected URL fragment ─────────────────────
async function testDomXss(page, baseUrl, log) {
  const findings = [];
  const xssPayload = encodeURIComponent('<img src=x onerror=window.__xss_found=1>');
  let triggered = false;

  page.on('console', (msg) => {
    if (msg.type() === 'error' && /xss|script/i.test(msg.text())) triggered = true;
  });

  // Inject via hash (DOM XSS common vector)
  try {
    await page.goto(`${baseUrl}#${xssPayload}`, { waitUntil: 'networkidle0', timeout: 20_000 });
    triggered = triggered || await page.evaluate(() => !!window.__xss_found);
    if (triggered) {
      findings.push({
        rule: 'dom-xss',
        evidence: `URL fragment payload was executed as script on ${baseUrl}.\nThe page reads location.hash and writes it into the DOM without sanitisation.`,
      });
    }
  } catch { /* page error is fine */ }

  // Also try ?q= and ?search= reflected into innerHTML
  for (const param of ['q', 'search', 'query', 'name']) {
    try {
      const url = `${baseUrl}?${param}=${xssPayload}`;
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15_000 });
      const executed = await page.evaluate(() => !!window.__xss_found);
      if (executed) {
        findings.push({
          rule: 'dom-xss',
          evidence: `Query parameter "${param}" payload was executed as script.\nURL: ${url.slice(0, 200)}`,
        });
        break;
      }
    } catch { /* ignore */ }
  }

  return findings;
}

// ── 2. Clickjacking test ──────────────────────────────────────
async function testClickjacking(page, baseUrl, log) {
  const findings = [];
  try {
    // Load the target page inside an iframe on a data URI
    const html = `<html><body><iframe src="${baseUrl}" id="f" style="width:800px;height:600px"></iframe></body></html>`;
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 20_000 });
    const framed = await page.evaluate(() => {
      const f = document.getElementById('f');
      try { return f.contentDocument !== null; } catch { return false; }
    });
    if (framed) {
      findings.push({
        rule: 'clickjacking-browser',
        evidence: `The page loaded inside an iframe in a Puppeteer browser session.\nFrame-busting and X-Frame-Options / CSP frame-ancestors are not preventing framing.`,
      });
    }
  } catch { /* CSP blocked the iframe — that's correct behaviour */ }
  return findings;
}

// ── 3. Console error collection ───────────────────────────────
async function testConsoleErrors(page, baseUrl) {
  const errors = [];
  const jsErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 200));
  });
  page.on('pageerror', (err) => jsErrors.push(err.message.slice(0, 200)));
  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 25_000 });
  } catch { /* ignore navigation error */ }

  const findings = [];
  const realErrors = errors.filter((e) => !/favicon|robots|analytics|googletagmanager/i.test(e));
  if (realErrors.length > 3) {
    findings.push({
      rule: 'browser-console-errors',
      evidence: `The page generates ${realErrors.length} console error(s) on load:\n${realErrors.slice(0, 5).join('\n')}\nConsole errors can reveal API failures, broken dependencies or partial information leaks.`,
    });
  }
  if (jsErrors.length) {
    findings.push({
      rule: 'browser-js-errors',
      evidence: `Uncaught JS exception(s) on page load:\n${jsErrors.slice(0, 3).join('\n')}`,
    });
  }
  return findings;
}

// ── 4. Cookie security after JS load ─────────────────────────
async function testCookieSecurity(page, baseUrl) {
  const findings = [];
  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 20_000 });
    const cookies = await page.cookies();
    const insecure = cookies.filter((c) => !c.httpOnly || !c.secure || !c.sameSite || c.sameSite === 'None');
    if (insecure.length) {
      findings.push({
        rule: 'cookie-flags-browser',
        evidence: `After browser load, ${insecure.length} cookie(s) have missing security flags:\n${insecure.slice(0, 5).map((c) => `${c.name}: httpOnly=${c.httpOnly} secure=${c.secure} sameSite=${c.sameSite ?? 'unset'}`).join('\n')}`,
      });
    }
  } catch { /* ignore */ }
  return findings;
}

// ── 5. LocalStorage / SessionStorage for sensitive data ───────
const SENSITIVE_KEYS = /token|jwt|password|secret|api.?key|auth|session|credential/i;

async function testStorageSensitiveData(page, baseUrl) {
  const findings = [];
  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 20_000 });
    const { local, session } = await page.evaluate(() => ({
      local: { ...localStorage },
      session: { ...sessionStorage },
    }));
    const hitLocal = Object.keys(local).filter((k) => SENSITIVE_KEYS.test(k));
    const hitSession = Object.keys(session).filter((k) => SENSITIVE_KEYS.test(k));
    if (hitLocal.length) {
      findings.push({
        rule: 'storage-sensitive-data',
        evidence: `localStorage contains keys that appear to hold credentials or tokens:\n${hitLocal.join(', ')}\nThis data is accessible to any JavaScript on the page, including injected scripts.`,
      });
    }
    if (hitSession.length) {
      findings.push({
        rule: 'storage-sensitive-data',
        key: 'session',
        evidence: `sessionStorage contains sensitive-looking keys: ${hitSession.join(', ')}`,
      });
    }
  } catch { /* ignore */ }
  return findings;
}

// ── 6. Mixed content (browser-detected) ──────────────────────
async function testMixedContent(page, baseUrl) {
  const findings = [];
  const mixed = [];
  page.on('requestfailed', (req) => {
    if (/blocked:mixed-content/i.test(req.failure()?.errorText ?? '')) mixed.push(req.url());
  });
  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 20_000 });
  } catch { /* ignore */ }
  if (mixed.length) {
    findings.push({
      rule: 'mixed-content-browser',
      evidence: `Browser blocked ${mixed.length} mixed-content request(s):\n${mixed.slice(0, 5).join('\n')}`,
    });
  }
  return findings;
}

// ── 7. Form autocomplete on password fields ───────────────────
async function testFormAutocomplete(page, baseUrl) {
  const findings = [];
  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 20_000 });
    const result = await page.evaluate(() => {
      const inputs = [...document.querySelectorAll('input[type=password]')];
      return inputs.map((el) => ({ name: el.name || el.id, autocomplete: el.autocomplete || el.getAttribute('autocomplete') }));
    });
    const unsafe = result.filter((f) => !f.autocomplete || f.autocomplete === 'on');
    if (unsafe.length) {
      findings.push({
        rule: 'form-autocomplete',
        evidence: `${unsafe.length} password field(s) allow browser autocomplete (no autocomplete="new-password" or "off"):\n${unsafe.map((f) => f.name || '(unnamed)').join(', ')}`,
      });
    }
  } catch { /* ignore */ }
  return findings;
}

// ── 8. SPA endpoint discovery ─────────────────────────────────
async function discoverSpaEndpoints(page, baseUrl, log) {
  const apiCalls = new Set();
  page.on('request', (req) => {
    const url = req.url();
    if (/\/api\/|\/graphql|\/v\d+\//.test(url)) apiCalls.add(url);
  });
  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 25_000 });
    // Click a few links to trigger more XHR
    const links = await page.$$eval('a[href]', (els) => els.map((e) => e.href).filter((h) => h.startsWith(location.origin)).slice(0, 5));
    for (const link of links) {
      try { await page.goto(link, { waitUntil: 'networkidle0', timeout: 10_000 }); } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
  if (apiCalls.size) log(`Browser discovered ${apiCalls.size} API call(s) made by the SPA`);
  return [...apiCalls];
}

// ── 9. postMessage handler check ─────────────────────────────
async function testPostMessage(page, baseUrl) {
  const findings = [];
  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 20_000 });
    const hasUnsafe = await page.evaluate(() => {
      // Look for unvalidated postMessage handlers in page scripts
      const scripts = [...document.scripts].map((s) => s.textContent);
      return scripts.some((src) => /addEventListener\s*\(\s*['"]message['"]/.test(src) && !/e\.origin|event\.origin|message\.origin/i.test(src));
    });
    if (hasUnsafe) {
      findings.push({
        rule: 'postmessage-no-origin',
        evidence: `The page registers a message event listener that does not validate event.origin.\nAn attacker on any domain can send arbitrary postMessage data to trigger actions.`,
      });
    }
  } catch { /* ignore */ }
  return findings;
}

// ── 10. CSP violation logging ─────────────────────────────────
async function testCspViolations(page, baseUrl) {
  const violations = [];
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    // Intercept CSP report-uri POSTs
    if (req.resourceType() === 'other' && /csp-report|report-uri/i.test(req.url())) {
      violations.push(req.url());
    }
    req.continue();
  });
  const findings = [];
  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 20_000 });
  } catch { /* ignore */ }
  await page.setRequestInterception(false);
  return findings; // violations are informational; actual reporting is in the headers module
}

// ── Main export ───────────────────────────────────────────────
export async function runBrowserChecks({ target, signal, log }) {
  const puppeteer = await getPuppeteer();
  if (!puppeteer) {
    log('Puppeteer not installed — run: npm install puppeteer', 'warning');
    return {
      findings: [],
      data: {
        skipped: true,
        note: 'Install Puppeteer to enable headless browser tests: npm install puppeteer',
      },
    };
  }

  const baseUrl = `https://${target.host}`;
  log(`Browser tests: launching headless Chrome for ${baseUrl}`);

  let browser;
  try {
    browser = await launchBrowser(puppeteer);
  } catch (e) {
    log(`Browser launch failed: ${e.message}`, 'warning');
    return { findings: [], data: { skipped: true, note: `Browser launch error: ${e.message}` } };
  }

  const findings = [];
  const data = { tests: {} };

  const run = async (name, fn) => {
    const page = await browser.newPage();
    // Block ads/trackers to speed things up
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const type = req.resourceType();
      if (['font', 'image', 'media', 'stylesheet'].includes(type)) { req.abort(); return; }
      req.continue();
    });
    await page.setRequestInterception(false);

    try {
      const hits = await fn(page, baseUrl, log);
      findings.push(...hits.map((f) => ({ ...f, module: 'browser' })));
      data.tests[name] = `${hits.length} finding(s)`;
    } catch (e) {
      data.tests[name] = `error: ${e.message.slice(0, 80)}`;
    } finally {
      await page.close().catch(() => {});
    }
  };

  // Run tests sequentially — each needs a fresh page
  await run('dom-xss', testDomXss);
  await run('clickjacking', testClickjacking);
  await run('console-errors', testConsoleErrors);
  await run('cookie-security', testCookieSecurity);
  await run('storage-data', testStorageSensitiveData);
  await run('mixed-content', testMixedContent);
  await run('form-autocomplete', testFormAutocomplete);
  await run('postmessage', testPostMessage);

  // SPA discovery (informational)
  const spaPage = await browser.newPage();
  try {
    const apiCalls = await discoverSpaEndpoints(spaPage, baseUrl, log);
    data.spaApiCalls = apiCalls.length;
    data.sampleApiCalls = apiCalls.slice(0, 10);
  } catch { /* ignore */ }
  await spaPage.close().catch(() => {});

  await browser.close().catch(() => {});

  log(`Browser tests complete — ${findings.length} finding(s)`);
  return { findings, data };
}
