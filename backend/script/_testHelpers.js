// Shared helpers for the Step 8 test scripts. Not meant to be run directly.
// The tests create temporary users whose email starts with "t8_" and
// delete them (and their bookings) again at the end.
const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/db');
const { port } = require('../src/config/env');

const BASE = `http://localhost:${port}/api`;
const PASSWORD = 'Test8Pass123';
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4); // low cost = fast tests

async function createTestUser(roleName, tag, { verified = true, status = 'active' } = {}) {
  const [roles] = await pool.query('SELECT id FROM roles WHERE name = :roleName', { roleName });
  if (roles.length === 0) throw new Error(`Role "${roleName}" not found.`);
  const email = `t8_${tag}@example.invalid`;
  const [result] = await pool.query(
    `INSERT INTO users (role_id, full_name, email, registration_no, password_hash, status, is_verified)
     VALUES (:roleId, :fullName, :email, :regNo, :hash, :status, :verified)`,
    {
      roleId: roles[0].id,
      fullName: `Test ${tag}`,
      email,
      regNo: `T8-${tag}`.slice(0, 30),
      hash: PASSWORD_HASH,
      status,
      verified: verified ? 1 : 0,
    }
  );
  return { id: result.insertId, email, password: PASSWORD, role: roleName };
}

// Sends a request and returns { status, data, headers }. Never throws on 4xx/5xx.
async function call(method, path, { cookie, body, raw } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, text, headers: res.headers };
}

// Logs in and returns the cookie string to send with later requests.
async function login(email, password = PASSWORD) {
  const res = await call('POST', '/auth/login', { body: { email, password } });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  const setCookie = res.headers.getSetCookie().find((c) => c.startsWith('paf_token='));
  return setCookie.split(';')[0];
}

// Removes every temporary test user and everything that points to them.
async function cleanup() {
  const [users] = await pool.query("SELECT id FROM users WHERE email LIKE 't8\\_%@example.invalid'");
  if (users.length === 0) return;
  const ids = users.map((u) => u.id);
  await pool.query('DELETE FROM event_registrations WHERE user_id IN (:ids)', { ids });
  await pool.query('DELETE FROM reservations WHERE user_id IN (:ids)', { ids });
  await pool.query('DELETE FROM society_reps WHERE user_id IN (:ids)', { ids });
  await pool.query('DELETE FROM audit_logs WHERE user_id IN (:ids)', { ids });
  await pool.query('DELETE FROM users WHERE id IN (:ids)', { ids });
}

async function serverIsUp() {
  try {
    const res = await call('GET', '/health');
    return res.status === 200;
  } catch {
    return false;
  }
}

module.exports = { pool, call, login, createTestUser, cleanup, serverIsUp, BASE, PASSWORD };