const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');

const COLUMNS = `u.id, u.full_name, u.email, u.registration_no, u.status,
                 u.is_verified, u.created_at, r.name AS role`;

async function listUsers(status) {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM users u JOIN roles r ON r.id = u.role_id
     WHERE (:status IS NULL OR u.status = :status)
     ORDER BY u.created_at DESC LIMIT 200`,
    { status: status || null }
  );
  return rows;
}

async function getUserOrFail(id) {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = :id`,
    { id }
  );
  if (rows.length === 0) throw new HttpError(404, 'User not found.');
  return rows[0];
}

async function verifyUser(adminId, userId) {
  const user = await getUserOrFail(userId);
  if (user.status === 'suspended') {
    throw new HttpError(409, 'This account is suspended. Restore it first.');
  }
  await pool.query("UPDATE users SET is_verified = 1, status = 'active' WHERE id = :id", { id: userId });
  await logAction({ userId: adminId, action: 'user.verify', targetType: 'user', targetId: userId });
  return getUserOrFail(userId);
}

async function changeStatus(adminId, userId, action) {
  if (adminId === userId) throw new HttpError(400, 'You cannot change your own account status.');
  const user = await getUserOrFail(userId);

  const newStatus = action === 'suspend' ? 'suspended' : user.is_verified ? 'active' : 'pending';
  await pool.query('UPDATE users SET status = :status WHERE id = :id', { status: newStatus, id: userId });
  await logAction({
    userId: adminId,
    action: `user.${action}`,
    targetType: 'user',
    targetId: userId,
  });
  return getUserOrFail(userId);
}

async function changeRole(adminId, userId, roleName) {
  if (adminId === userId) throw new HttpError(400, 'You cannot change your own role.');
  await getUserOrFail(userId);

  const [roles] = await pool.query('SELECT id FROM roles WHERE name = :name', { name: roleName });
  if (roles.length === 0) throw new HttpError(400, 'Unknown role.');

  await pool.query('UPDATE users SET role_id = :roleId WHERE id = :id', { roleId: roles[0].id, id: userId });
  await logAction({
    userId: adminId,
    action: 'user.role_change',
    targetType: 'user',
    targetId: userId,
    details: `role=${roleName}`,
  });
  return getUserOrFail(userId);
}

module.exports = { listUsers, verifyUser, changeStatus, changeRole };