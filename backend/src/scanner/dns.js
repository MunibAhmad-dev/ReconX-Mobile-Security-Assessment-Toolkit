import dns from 'node:dns/promises';

const TYPES = { MX: 15, NS: 2, TXT: 16, CAA: 257 };
const ABSENT = new Set(['ENODATA', 'ENOTFOUND']); // a real answer: there is no such record

/**
 * DNS lookups that never confuse "no answer" with "no record". Some networks
 * drop certain lookups (often TXT), so a question without an answer is asked
 * again over HTTPS. If that fails too, the lookup throws.
 */
export function patientDns({ resolver = new dns.Resolver({ timeout: 4000, tries: 1 }), fetcher = fetch, signal } = {}) {
  const broken = new Set(); // types this network does not answer: do not wait for them again

  const ask = async (name, type) => {
    if (!broken.has(type)) {
      try {
        return await resolver[{ MX: 'resolveMx', NS: 'resolveNs', TXT: 'resolveTxt', CAA: 'resolveCaa' }[type]](name);
      } catch (e) {
        if (ABSENT.has(e.code)) return [];
        broken.add(type);
      }
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      signal?.throwIfAborted();
      try {
        const limit = AbortSignal.timeout(10_000);
        const res = await fetcher(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`, { signal: signal ? AbortSignal.any([signal, limit]) : limit });
        const { Status, Answer = [] } = await res.json();
        if (Status === 3) return []; // the name does not exist
        if (Status === 0) return Answer.filter((a) => a.type === TYPES[type]).map((a) => read(a.data, type));
      } catch { signal?.throwIfAborted(); }
    }
    throw new Error('DNS records could not be read');
  };
  return {
    resolveMx: (n) => ask(n, 'MX'), resolveNs: (n) => ask(n, 'NS'),
    resolveTxt: (n) => ask(n, 'TXT'), resolveCaa: (n) => ask(n, 'CAA'),
  };
}

/** Turns the text form of a record into what node:dns returns. */
function read(data, type) {
  const host = (s) => s.replace(/\.$/, '');
  if (type === 'NS') return host(data);
  if (type === 'MX') { const [priority, exchange] = data.split(/\s+/); return { priority: Number(priority), exchange: host(exchange) }; }
  if (type === 'CAA') { const [, critical, tag, value] = data.match(/^(\d+)\s+(\w+)\s+"?([^"]*)"?$/) ?? []; return { critical: Number(critical), [tag]: value }; }
  return data.startsWith('"') ? [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, '$1')) : [data];
}
