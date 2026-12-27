import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

process.env.DATABASE_FILE = ':memory:';
process.env.VULN_FEEDS = 'off';
process.env.OWNER_CHECK = 'off';
const { sql } = await import('../src/db.js');
const { startScan, stopScan } = await import('../src/services/scans.js');
const { register } = await import('../src/services/users.js').then((m) => ({ register: m.register ?? m.createUser }));

test('OWNER_CHECK=off lets a person start owner modules, but not monitoring', async () => {
  const made = await register({ name: 'Demo', email: 'demo@example.com', password: 'correct horse battery' });
  const id = made.id ?? made.user?.id ?? sql('SELECT id FROM users').get().id;
  // Stopped at once, before anything is contacted.
  const ids = ['headers', 'pages', 'exposure', 'apis', 'rate'];
  assert.throws(() => startScan(id, { target: 'shop.example.com', modules: ids, source: 'monitor' }), /Verify that you own/);
  const scan = startScan(id, { target: 'shop.example.com', modules: ids });
  assert.deepEqual(scan.modules, ids);
  await stopScan(id, scan.id);
});

test('production ignores OWNER_CHECK=off', () => {
  const r = spawnSync(process.execPath, ['--no-warnings', '-e', "import('./src/config.js').then((m) => console.log(m.config.ownerCheck))"], {
    env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), SMTP_URL: 'smtp://localhost' }, encoding: 'utf8',
  });
  assert.equal(r.stdout.trim(), 'true', r.stderr);
});
