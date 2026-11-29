// Usage (run from the backend folder):
//   node scripts/createAdmin.js "Full Name" email@example.com 'Password123'
const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/db');

async function main() {
  const [fullName, email, password] = process.argv.slice(2);

  if (!fullName || !email || !password) {
    console.log('Usage: node scripts/createAdmin.js "Full Name" email@example.com \'Password123\'');
    return;
  }
  if (password.length < 8) {
    console.log('Password must be at least 8 characters.');
    return;
  }

  const cleanEmail = email.trim().toLowerCase();
  const [roles] = await pool.query("SELECT id FROM roles WHERE name = 'admin'");
  if (roles.length === 0) {
    console.log('Role "admin" not found. Run step3_roles_auth.sql in MySQL Workbench first.');
    return;
  }
  const roleId = roles[0].id;

  const [existing] = await pool.query('SELECT id FROM users WHERE email = :email', { email: cleanEmail });

  if (existing.length > 0) {
    await pool.query(
      "UPDATE users SET role_id = :roleId, status = 'active', is_verified = 1 WHERE id = :id",
      { roleId, id: existing[0].id }
    );
    console.log(`Existing user ${cleanEmail} is now an active, verified admin.`);
  } else {
    const passwordHash = await bcrypt.hash(password, 12);
    await pool.query(
      `INSERT INTO users (role_id, full_name, email, password_hash, status, is_verified)
       VALUES (:roleId, :fullName, :email, :passwordHash, 'active', 1)`,
      { roleId, fullName: fullName.trim(), email: cleanEmail, passwordHash }
    );
    console.log(`Admin created: ${cleanEmail}`);
  }
}

main()
  .catch((err) => console.error('Failed:', err.message))
  .finally(() => pool.end());