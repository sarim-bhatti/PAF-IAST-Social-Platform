const { pool } = require('../../config/db');

// Groups that belong to the logged-in provider. Counts only, never names.
async function list(req, res) {
  const [rows] = await pool.query(
    `SELECT g.id, g.title, g.pickup_point, g.max_members, g.status,
            DATE_FORMAT(g.cutoff_at, '%Y-%m-%dT%H:%i') AS cutoff_at,
            (SELECT COUNT(*) FROM food_group_members m WHERE m.group_id = g.id AND m.status = 'joined') AS member_count
     FROM food_groups g JOIN food_providers p ON p.id = g.provider_id
     WHERE p.user_id = :userId
     ORDER BY g.cutoff_at DESC LIMIT 100`,
    { userId: req.user.id }
  );
  res.json({
    success: true,
    groups: rows.map((r) => ({
      id: r.id,
      title: r.title,
      pickupPoint: r.pickup_point,
      cutoffAt: r.cutoff_at,
      maxMembers: r.max_members,
      memberCount: Number(r.member_count),
      status: r.status,
    })),
  });
}

module.exports = { list };