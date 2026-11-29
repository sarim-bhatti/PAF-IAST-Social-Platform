// Converts a database row into the safe shape we send to the browser.
// Never includes the password hash.
function toPublicUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    registrationNo: row.registration_no,
    role: row.role,
    status: row.status,
    isVerified: Boolean(row.is_verified),
    createdAt: row.created_at,
  };
}

module.exports = { toPublicUser };