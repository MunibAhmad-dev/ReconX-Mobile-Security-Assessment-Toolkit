/** npm run backup   Copies the live database safely while the server is running. */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { backup } from 'node:sqlite';
import { db } from '../src/db.js';

const folder = resolve(process.argv[2] ?? 'data/backups');
mkdirSync(folder, { recursive: true });
const file = join(folder, `reconx-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
await backup(db, file);
console.log(`Backup saved: ${file}`);
