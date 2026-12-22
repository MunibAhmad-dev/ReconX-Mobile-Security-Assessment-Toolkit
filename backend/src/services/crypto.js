import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';

export const sha256 = (v) => createHash('sha256').update(v).digest('hex');
export const randomToken = () => randomBytes(32).toString('base64url');

const derive = (purpose) => Buffer.from(hkdfSync('sha256', config.dataKey, 'reconx', purpose, 32));
const sealKey = derive('sealed-values');
const codeKey = derive('short-codes');

/** Keyed hash for short codes: a stolen database alone is not enough to guess them. */
export const codeHash = (v) => createHmac('sha256', codeKey).update(v).digest('hex');
export const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Encrypts a value that must be readable again later (AES-256-GCM). */
export function seal(text) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', sealKey, iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

export function open(sealed) {
  const raw = Buffer.from(sealed, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', sealKey, raw.subarray(0, 12)).setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

// ── Time-based one-time passwords (RFC 6238), as used by authenticator apps ──
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32(buffer) {
  let bits = '';
  for (const byte of buffer) bits += byte.toString(2).padStart(8, '0');
  return bits.match(/.{1,5}/g).map((b) => ALPHABET[parseInt(b.padEnd(5, '0'), 2)]).join('');
}

function fromBase32(text) {
  const bits = [...text].map((c) => ALPHABET.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
}

export function totp(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', fromBase32(secret)).update(counter).digest();
  const at = mac[19] & 15;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, '0');
}

export const currentStep = () => Math.floor(Date.now() / 30_000);

/** Returns the matching time step, or null. One step of clock difference is allowed. */
export function matchTotp(secret, code, afterStep = 0) {
  const nowStep = currentStep();
  return [nowStep - 1, nowStep, nowStep + 1].find((s) => s > afterStep && same(totp(secret, s), code)) ?? null;
}
