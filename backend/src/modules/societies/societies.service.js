const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');

function toSociety(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isActive: Boolean(row.is_active),
  };
}

async function list({ includeInactive }) {
  const [rows] = await pool.query(
    `SELECT * FROM societies WHERE (:all = 1 OR is_active = 1) ORDER BY name`,
    { all: includeInactive ? 1 : 0 }
  );
  return rows.map(toSociety);
}

async function getById(id) {
  const [rows] = await pool.query('SELECT * FROM societies WHERE id = :id', { id });
  if (rows.length === 0) throw new HttpError(404, 'Society not found.');
  return toSociety(rows[0]);
}

async function create(adminId, { name, description }) {
  const [existing] = await pool.query('SELECT id FROM societies WHERE name = :name', { name });
  if (existing.length > 0) throw new HttpError(409, 'A society with this name already exists.');

  const [result] = await pool.query(
    'INSERT INTO societies (name, description) VALUES (:name, :description)',
    { name, description: description || null }
  );
  await logAction({ userId: adminId, action: 'society.create', targetType: 'society', targetId: result.insertId });
  return getById(result.insertId);
}

async function update(adminId, id, data) {
  const current = await getById(id);

  if (data.name && data.name !== current.name) {
    const [existing] = await pool.query('SELECT id FROM societies WHERE name = :name AND id <> :id', {
      name: data.name,
      id,
    });
    if (existing.length > 0) throw new HttpError(409, 'A society with this name already exists.');
  }

  await pool.query(
    'UPDATE societies SET name = :name, description = :description, is_active = :isActive WHERE id = :id',
    {
      id,
      name: data.name ?? current.name,
      description: data.description !== undefined ? data.description : current.description,
      isActive: (data.isActive ?? current.isActive) ? 1 : 0,
    }
  );
  await logAction({ userId: adminId, action: 'society.update', targetType: 'society', targetId: id });
  return getById(id);
}

async function listReps(societyId) {
  await getById(societyId);
  const [rows] = await pool.query(
    `SELECT u.id, u.full_name, u.email FROM society_reps sr
     JOIN users u ON u.id = sr.user_id WHERE sr.society_id = :societyId ORDER BY u.full_name`,
    { societyId }
  );
  return rows.map((r) => ({ id: r.id, fullName: r.full_name, email: r.email }));
}

// Makes a user a representative and gives them the society_rep role
// (only if they are a plain student; admins and managers keep their role).
async function addRep(adminId, societyId, userId) {
  await getById(societyId);

  const [users] = await pool.query(
    'SELECT u.id, u.status, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = :userId',
    { userId }
  );
  if (users.length === 0) throw new HttpError(404, 'User not found.');
  if (users[0].status !== 'active') throw new HttpError(409, 'Only active, verified users can be representatives.');

  await pool.query('INSERT IGNORE INTO society_reps (society_id, user_id) VALUES (:societyId, :userId)', {
    societyId,
    userId,
  });
  if (users[0].role === 'student') {
    await pool.query(
      "UPDATE users SET role_id = (SELECT id FROM roles WHERE name = 'society_rep') WHERE id = :userId",
      { userId }
    );
  }
  await logAction({
    userId: adminId,
    action: 'society.add_rep',
    targetType: 'society',
    targetId: societyId,
    details: `user=${userId}`,
  });
  return listReps(societyId);
}

async function removeRep(adminId, societyId, userId) {
  await getById(societyId);
  await pool.query('DELETE FROM society_reps WHERE society_id = :societyId AND user_id = :userId', {
    societyId,
    userId,
  });

  // If they represent no other society, they go back to being a student.
  const [left] = await pool.query('SELECT COUNT(*) AS total FROM society_reps WHERE user_id = :userId', { userId });
  if (left[0].total === 0) {
    await pool.query(
      `UPDATE users SET role_id = (SELECT id FROM roles WHERE name = 'student')
       WHERE id = :userId AND role_id = (SELECT id FROM roles WHERE name = 'society_rep')`,
      { userId }
    );
  }
  await logAction({
    userId: adminId,
    action: 'society.remove_rep',
    targetType: 'society',
    targetId: societyId,
    details: `user=${userId}`,
  });
  return listReps(societyId);
}

module.exports = { list, getById, create, update, listReps, addRep, removeRep };