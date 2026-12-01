const { pool } = require('../config/db');

// Saves one notification for one user. It never throws: if saving fails,
// the main action (booking, registration ...) must still succeed.
async function notify(userId, { type, title, message, link = null }) {
  try {
    await pool.query(
      `INSERT INTO notifications (user_id, type, title, message, link)
       VALUES (:userId, :type, :title, :message, :link)`,
      { userId, type, title: title.slice(0, 120), message: message.slice(0, 300), link }
    );
  } catch (err) {
    console.error('Notification could not be saved:', err.message);
  }
}

async function notifyMany(userIds, payload) {
  await Promise.all(userIds.map((id) => notify(id, payload)));
}

module.exports = { notify, notifyMany };