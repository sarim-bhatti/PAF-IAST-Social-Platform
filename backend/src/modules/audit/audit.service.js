const { pool } = require('../../config/db');

async function list({ area, limit }) {
  const [rows] = await pool.query(
    `SELECT a.id, a.action, a.target_type, a.target_id, a.details, a.created_at,
            u.full_name AS user_name, u.email AS user_email
     FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
     WHERE (:area IS NULL OR a.action LIKE :likeArea)
     ORDER BY a.id DESC
     LIMIT :limit`,
    { area: area || null, likeArea: area ? `${area}.%` : null, limit }
  );
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    targetType: r.target_type,
    targetId: r.target_id,
    details: r.details,
    createdAt: r.created_at,
    userName: r.user_name,
    userEmail: r.user_email,
  }));
}

module.exports = { list };