const { pool } = require('../config/db');

// Writes one line in the audit log. Never put passwords or private data in "details".
async function logAction({ userId = null, action, targetType = null, targetId = null, details = null }) {
  await pool.query(
    `INSERT INTO audit_logs (user_id, action, target_type, target_id, details)
     VALUES (:userId, :action, :targetType, :targetId, :details)`,
    { userId, action, targetType, targetId, details }
  );
}

module.exports = { logAction };