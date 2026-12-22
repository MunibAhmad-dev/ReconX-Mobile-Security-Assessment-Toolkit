import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import { parse } from 'tldts';
import { resolvePublic, SUFFIXES } from './target.js';

const MAX_BODY = 512 * 1024;
const TIMEOUT = 10_000;
export const USER_AGENT = 'ReconX/3.0 (authorized security assessment)';

/**
 * HTTP client for one scan: connects only to checked addresses, never follows a
 * redirect by itself, limits time and size, and stops at the request budget.
 */
export class ScanHttp {
  #addresses = new Map();
  #home;
  #scripts;
  sent = 0;

  constructor(target, { budget, signal }) {
    this.target = target;
    this.budget = budget;
    this.signal = signal;
  }

  #resolve(host) {
    if (!this.#addresses.has(host)) this.#addresses.set(host, resolvePublic(host, { lab: this.target.lab }));
    return this.#addresses.get(host);
  }

  inScope(url) {
    if (this.target.lab) return url.hostname === 'localhost' && Number(url.port) === this.target.port;
    if (url.port && url.port !== '80' && url.port !== '443') return false;
    if (!this.target.domain) return url.hostname === this.target.host;
    return parse(url.hostname, SUFFIXES).domain === this.target.domain;
  }

  async get(input, { headers = {} } = {}) {
    const url = new URL(input);
    if (!this.inScope(url)) throw new Error('Outside the authorized scope');
    if (this.sent >= this.budget) throw new Error('Request limit reached');
    this.signal?.throwIfAborted();
    this.sent++;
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
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,*/*;q=0.8', 'accept-encoding': 'identity', ...headers },
      });
      const timer = setTimeout(() => req.destroy(new Error('The server took too long to answer')), TIMEOUT);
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
          resolve({ url: url.href, status: res.statusCode, headers: res.headers, ms, body: decode(Buffer.concat(chunks), res.headers['content-encoding']) });
        };
        res.on('data', (c) => {
          size += c.length;
          if (size > MAX_BODY) { finish(); res.destroy(); } else chunks.push(c);
        });
        res.on('end', finish);
        res.on('error', () => finish()); // a cut-off body still gives us the headers
      });
      req.end();
    });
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
    const { host, port, lab } = this.target;
    const start = lab ? [`http://localhost:${port}/`] : [`https://${host}/`, `http://${host}/`];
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

function decode(buffer, encoding) {
  try {
    const o = { maxOutputLength: MAX_BODY * 4 };
    if (encoding === 'gzip') buffer = zlib.gunzipSync(buffer, o);
    else if (encoding === 'br') buffer = zlib.brotliDecompressSync(buffer, o);
    else if (encoding === 'deflate') buffer = zlib.inflateSync(buffer, o);
  } catch { /* keep the raw bytes */ }
  return buffer.toString('utf8');
}
