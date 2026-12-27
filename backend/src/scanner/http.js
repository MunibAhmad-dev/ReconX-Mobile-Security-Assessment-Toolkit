import http from 'node:http';
import https from 'node:https';
import { setTimeout as sleep } from 'node:timers/promises';
import zlib from 'node:zlib';
import { parse } from 'tldts';
import { resolvePublic, SUFFIXES } from './target.js';

const MAX_BODY = 512 * 1024;
const TIMEOUT = 20_000;
const WAITS = [1000, 3000]; // before the second and the third attempt
const MAX_RETRIES = 15; // for the whole scan, so a server in trouble is not pressed
const DROPPED = new Set(['ECONNRESET', 'ECONNABORTED', 'EPIPE', 'ETIMEDOUT', 'SLOW']);
export const USER_AGENT = 'ReconX/3.0 (authorized security assessment)';

/**
 * HTTP client for one scan: connects only to checked addresses, never follows a
 * redirect by itself, limits time and size, and stops at the request budget.
 */
export class ScanHttp {
  #addresses = new Map();
  #home;
  #scripts;
  #next = 0;
  #retries = 0;
  sent = 0;

  constructor(target, { budget, signal, timeout = TIMEOUT, waits = WAITS }) {
    this.timeout = timeout;
    this.waits = waits;
    this.target = target;
    this.budget = budget;
    this.signal = signal;
  }

  #resolve(host) {
    if (!this.#addresses.has(host)) this.#addresses.set(host, resolvePublic(host, { lab: this.target.lab }));
    return this.#addresses.get(host);
  }

  inScope(url) {
    // A bug bounty program narrows the scope further; it can never widen it.
    if (this.target.scope && !this.target.scope.allows(url)) return false;
    if (this.target.lab) return url.hostname === 'localhost' && Number(url.port) === this.target.port;
    if (url.port && url.port !== '80' && url.port !== '443') return false;
    if (this.target.scope) return true;
    if (!this.target.domain) return url.hostname === this.target.host;
    return parse(url.hostname, SUFFIXES).domain === this.target.domain;
  }

  /** Asks again when a connection is dropped or too slow. An answer, also an error page, is final. */
  async get(input, options = {}) {
    const waits = options.retry === false ? [] : this.waits;
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.#once(input, options);
      } catch (e) {
        // A second full wait is enough for a server that does not answer at all.
        const allowed = e.code === 'SLOW' ? Math.min(waits.length, 1) : waits.length;
        if (!DROPPED.has(e.code) || attempt >= allowed || this.#retries >= MAX_RETRIES) throw e;
        this.#retries++;
        this.budget++; // a repeated request does not use up the allowance
        await sleep(waits[attempt], undefined, { signal: this.signal });
      }
    }
  }

  async #once(input, { headers = {}, maxBody = MAX_BODY } = {}) {
    const url = new URL(input);
    if (!this.inScope(url)) throw new Error('Outside the authorized scope');
    if (this.sent >= this.budget) throw new Error('Request limit reached');
    this.signal?.throwIfAborted();
    this.sent++;
    await this.#pace();
    const { address, family } = await this.#resolve(url.hostname);
    const started = performance.now();

    return new Promise((resolve, reject) => {
      const req = (url.protocol === 'https:' ? https : http).request(url, {
        method: 'GET',
        agent: false,
        signal: this.signal,
        // Connect to the address that was already checked.
        lookup: (_h, o, cb) => (o.all ? cb(null, [{ address, family }]) : cb(null, address, family)),
        // Certificates are judged by the TLS certificate module; nothing secret is sent here.
        rejectUnauthorized: false,
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*;q=0.8', 'accept-encoding': 'identity', ...this.target.headers, ...headers },
      });
      const timer = setTimeout(() => req.destroy(Object.assign(new Error(), { code: 'SLOW' })), this.timeout);
      req.on('error', (e) => { clearTimeout(timer); reject(e); });
      req.on('response', (res) => {
        const ms = Math.round(performance.now() - started);
        const chunks = [];
        let size = 0;
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          resolve({ url: url.href, status: res.statusCode, headers: res.headers, ms, body: decode(Buffer.concat(chunks), res.headers['content-encoding'], maxBody) });
        };
        res.on('data', (c) => {
          size += c.length;
          if (size > maxBody) { finish(); res.destroy(); } else chunks.push(c);
        });
        res.on('end', finish);
        res.on('error', () => finish()); // a cut-off body still gives us the headers
      });
      req.end();
    });
  }

  /** Keeps requests at least 1/maxRps apart, also when modules send several at once. */
  async #pace() {
    if (!this.target.maxRps) return;
    const now = performance.now();
    const at = Math.max(now, this.#next);
    this.#next = at + 1000 / this.target.maxRps;
    if (at > now) await new Promise((r) => setTimeout(r, at - now));
    this.signal?.throwIfAborted();
  }

  /** The home page after in-scope redirects. Shared by every module that needs it. */
  home() {
    return (this.#home ??= this.#loadHome());
  }

  /** Up to six scripts of the site itself (not of CDNs), as { path, body }. */
  scripts() {
    return (this.#scripts ??= this.#loadScripts());
  }

  async #loadScripts() {
    const home = await this.home();
    const urls = [...home.body.matchAll(/<script\b[^>]*?\bsrc=["']?([^"'\s>]+)/gi)]
      .map((m) => (URL.canParse(m[1], home.url) ? new URL(m[1], home.url) : null)).filter((u) => u && this.inScope(u));
    const found = [];
    for (const url of [...new Set(urls.map((u) => u.href))].slice(0, 6)) {
      const res = await this.get(url).catch(() => null);
      this.signal?.throwIfAborted();
      if (res?.status === 200 && !/^\s*</.test(res.body)) found.push({ url, path: new URL(url).pathname, body: res.body });
    }
    return found;
  }

  async #loadHome() {
    const { host, port, lab, startPath } = this.target;
    const path = startPath || '/'; // a program may allow only one part of a site
    const start = lab ? [`http://localhost:${port}${path}`] : [`https://${host}${path}`, `http://${host}${path}`];
    let error;
    for (const first of start) {
      try {
        const chain = [];
        let url = first;
        for (let hop = 0; hop < 5; hop++) {
          const res = await this.get(url);
          const next = res.status >= 300 && res.status < 400 && res.headers.location
            ? new URL(res.headers.location, url) : null;
          if (!next) return { ...res, chain, offsite: null };
          chain.push({ from: url, to: next.href, status: res.status });
          if (!this.inScope(next)) return { ...res, chain, offsite: next.hostname };
          url = next.href;
        }
        throw new Error('Too many redirects');
      } catch (e) {
        this.signal?.throwIfAborted();
        error = e;
      }
    }
    throw error;
  }
}

function decode(buffer, encoding, maxBody) {
  try {
    const o = { maxOutputLength: maxBody * 4 };
    if (encoding === 'gzip') buffer = zlib.gunzipSync(buffer, o);
    else if (encoding === 'br') buffer = zlib.brotliDecompressSync(buffer, o);
    else if (encoding === 'deflate') buffer = zlib.inflateSync(buffer, o);
  } catch { /* keep the raw bytes */ }
  return buffer.toString('utf8');
}
