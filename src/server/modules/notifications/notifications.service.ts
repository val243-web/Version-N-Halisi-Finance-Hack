import crypto from 'node:crypto';
import type { NotificationItem, NotificationType } from '../../../shared/contracts/index.ts';
import { getDb } from '../../db/database.ts';
import { NotFoundError } from '../../common/errors.ts';

interface NotificationRow {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  read_at: string | null;
  created_at: string;
}

function mapNotification(row: NotificationRow): NotificationItem {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

export function createNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
}): NotificationItem {
  const db = getDb();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, read_at, created_at)
     VALUES (?, ?, ?, ?, ?, NULL, ?)`
  ).run(id, params.userId, params.type, params.title, params.message, createdAt);

  return {
    id,
    type: params.type,
    title: params.title,
    message: params.message,
    readAt: null,
    createdAt,
  };
}

export function listUserNotifications(userId: string): NotificationItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, user_id, type, title, message, read_at, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all(userId) as unknown as NotificationRow[];
  return rows.map(mapNotification);
}

export function markNotificationAsRead(userId: string, notificationId: string): NotificationItem {
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT id, user_id, type, title, message, read_at, created_at
       FROM notifications
       WHERE id = ? AND user_id = ?`
    )
    .get(notificationId, userId) as unknown as NotificationRow | undefined;

  if (!existing) {
    throw new NotFoundError('Notification introuvable.');
  }

  const readAt = existing.read_at ?? new Date().toISOString();
  db.prepare(`UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?`).run(
    readAt,
    notificationId,
    userId
  );

  return mapNotification({ ...existing, read_at: readAt });
}
