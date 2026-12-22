import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTransport } from 'nodemailer';
import { config } from '../config.js';

const outbox = fileURLToPath(new URL('../../data/outbox/', import.meta.url));
const transport = config.smtpUrl ? createTransport(config.smtpUrl) : null;

/** Tests replace this to read the emails instead of sending them. */
export const mail = {
  async deliver(message) {
    if (transport) return transport.sendMail({ from: config.mailFrom, ...message });
    mkdirSync(outbox, { recursive: true });
    const file = `${outbox}${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 4)}.txt`;
    writeFileSync(file, `To: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n`);
    console.log(`Email saved (no SMTP_URL set): ${file}`);
  },
};

/** Never throws and is never awaited by a request: a mail problem must not break or slow it. */
export function sendMail(to, subject, lines) {
  const text = [...lines, '', 'ReconX'].join('\n');
  return Promise.resolve().then(() => mail.deliver({ to, subject, text })).catch((e) => console.error('Email failed:', e.message));
}
