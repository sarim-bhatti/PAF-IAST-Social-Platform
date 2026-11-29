const bcrypt = require('bcryptjs');
const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');

const SALT_ROUNDS = 12;

// A fake hash, so login takes the same time whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', SALT_ROUNDS);

const COLUMNS = `u.id, u.full_name, u.email, u.registration_no, u.status,
                 u.is_verified, u.created_at, r.name AS role`;

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = :id`,
    { id }
  );
  return rows[0] || null;
}

async function findByEmailWithHash(email) {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS}, u.password_hash
     FROM users u JOIN roles r ON r.id = u.role_id WHERE u.email = :email`,
    { email }
  );
  return rows[0] || null;
}

async function register({ fullName, email, registrationNo, password }) {
  const [existing] = await pool.query(
    'SELECT id FROM users WHERE email = :email OR registration_no = :registrationNo LIMIT 1',
    { email, registrationNo }
  );
  if (existing.length > 0) {
    throw new HttpError(409, 'An account with this email or registration number already exists.');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const [roles] = await pool.query("SELECT id FROM roles WHERE name = 'student'");

  // status defaults to 'pending' and is_verified to 0: an admin must verify the student.
  const [result] = await pool.query(
    `INSERT INTO users (role_id, full_name, email, registration_no, password_hash)
     VALUES (:roleId, :fullName, :email, :registrationNo, :passwordHash)`,
    { roleId: roles[0].id, fullName, email, registrationNo, passwordHash }
  );

  await logAction({ userId: result.insertId, action: 'user.register', targetType: 'user', targetId: result.insertId });
  return findById(result.insertId);
}

async function login({ email, password }) {
  const user = await findByEmailWithHash(email);
  const passwordOk = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

  // Same message for "no such email" and "wrong password" on purpose.
  if (!user || !passwordOk) throw new HttpError(401, 'Invalid email or password.');
  if (user.status === 'suspended') {
    throw new HttpError(403, 'This account has been suspended. Please contact the administrator.');
  }

  return findById(user.id);
}

module.exports = { findById, register, login };