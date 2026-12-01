const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');

function toNotification(row) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    link: row.link,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

async function unreadCount(userId) {
  const [rows] = await pool.query(
    'SELECT COUNT(*) AS total FROM notifications WHERE user_id = :userId AND is_read = 0',
    { userId }
  );
  return Number(rows[0].total);
}

// Only the user's own notifications, newest first.
async function list(userId) {
  const [rows] = await pool.query(
    `SELECT id, type, title, message, link, is_read, created_at
     FROM notifications WHERE user_id = :userId ORDER BY id DESC LIMIT 50`,
    { userId }
  );
  return { notifications: rows.map(toNotification), unreadCount: await unreadCount(userId) };
}

async function markRead(userId, id) {
  const [rows] = await pool.query('SELECT id FROM notifications WHERE id = :id AND user_id = :userId', { id, userId });
  if (rows.length === 0) throw new HttpError(404, 'Notification not found.');
  await pool.query('UPDATE notifications SET is_read = 1 WHERE id = :id AND user_id = :userId', { id, userId });
}

async function markAllRead(userId) {
  await pool.query('UPDATE notifications SET is_read = 1 WHERE user_id = :userId AND is_read = 0', { userId });
}

module.exports = { list, unreadCount, markRead, markAllRead };