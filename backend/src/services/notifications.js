import { randomUUID } from 'node:crypto';
import { now, sql } from '../db.js';
import { sendMail } from './mailer.js';

export function notify(userId, scanId, level, title, body) {
  sql('INSERT INTO notifications (id, user_id, scan_id, level, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), userId, scanId, level, title, body, now());
  const user = sql('SELECT email FROM users WHERE id = ? AND email_alerts = 1 AND email_verified_at IS NOT NULL').get(userId);
  if (user && level !== 'info') sendMail(user.email, title, [body, '', 'Open ReconX for the details. You can turn these emails off in Settings.']);
}

export const listNotifications = (userId) =>
  sql('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').all(userId).map((n) => ({
    id: n.id, scanId: n.scan_id, level: n.level, title: n.title, body: n.body, read: !!n.read, createdAt: n.created_at,
  }));

export const markAllRead = (userId) => sql('UPDATE notifications SET read = 1 WHERE user_id = ?').run(userId);
