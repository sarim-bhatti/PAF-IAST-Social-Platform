const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');
const { notify } = require('../../utils/notify');

// ASSUMPTION (change here if the rules change): at most 3 requests in any 24 hours.
const MAX_REQUESTS_PER_DAY = 3;

function requireVerified(user) {
  if (!user.is_verified || user.status !== 'active') {
    throw new HttpError(403, 'Your account must be verified by an administrator first.');
  }
}

function toDonor(row) {
  return {
    id: row.id,
    bloodGroup: row.blood_group,
    phone: row.phone,
    isAvailable: Boolean(row.is_available),
    status: row.status,
  };
}

// ----- the donor's own profile -----
async function getMine(userId) {
  const [rows] = await pool.query('SELECT * FROM blood_donors WHERE user_id = :userId', { userId });
  if (rows.length === 0) return { registered: false };
  return { registered: rows[0].status === 'active', donor: toDonor(rows[0]) };
}

async function saveMine(user, data) {
  requireVerified(user);
  const [rows] = await pool.query('SELECT * FROM blood_donors WHERE user_id = :userId', { userId: user.id });

  if (rows.length > 0 && rows[0].status === 'removed') {
    throw new HttpError(403, 'Your donor profile was removed by an administrator.');
  }

  if (rows.length === 0) {
    await pool.query(
      `INSERT INTO blood_donors (user_id, blood_group, phone, is_available, consent_at)
       VALUES (:userId, :bloodGroup, :phone, :isAvailable, NOW())`,
      { userId: user.id, bloodGroup: data.bloodGroup, phone: data.phone, isAvailable: data.isAvailable === false ? 0 : 1 }
    );
    await logAction({ userId: user.id, action: 'blood.donor_register', targetType: 'blood_donor' });
  } else {
    await pool.query(
      `UPDATE blood_donors SET blood_group = :bloodGroup, phone = :phone, is_available = :isAvailable,
              status = 'active', consent_at = NOW() WHERE user_id = :userId`,
      { userId: user.id, bloodGroup: data.bloodGroup, phone: data.phone, isAvailable: data.isAvailable === false ? 0 : 1 }
    );
    await logAction({ userId: user.id, action: 'blood.donor_update', targetType: 'blood_donor', targetId: rows[0].id });
  }
  return getMine(user.id);
}

// Opt out: the phone number is erased and open requests are cancelled.
async function withdraw(user) {
  const [rows] = await pool.query('SELECT * FROM blood_donors WHERE user_id = :userId', { userId: user.id });
  if (rows.length === 0 || rows[0].status !== 'active') {
    throw new HttpError(404, 'You are not registered as a donor.');
  }
  await pool.query(
    "UPDATE blood_donors SET status = 'withdrawn', phone = NULL, is_available = 0 WHERE id = :id",
    { id: rows[0].id }
  );
  await pool.query(
    "UPDATE blood_requests SET status = 'cancelled', responded_at = NOW() WHERE donor_id = :id AND status = 'pending'",
    { id: rows[0].id }
  );
  await logAction({ userId: user.id, action: 'blood.donor_withdraw', targetType: 'blood_donor', targetId: rows[0].id });
}

// ----- the directory: blood group only, no names, no phone -----
async function listDonors(user, group) {
  requireVerified(user);
  const [rows] = await pool.query(
    `SELECT d.id, d.blood_group,
            EXISTS(SELECT 1 FROM blood_requests br
                   WHERE br.donor_id = d.id AND br.requester_id = :userId AND br.status = 'pending') AS has_pending
     FROM blood_donors d JOIN users u ON u.id = d.user_id
     WHERE d.status = 'active' AND d.is_available = 1
       AND u.status = 'active' AND u.is_verified = 1
       AND d.user_id <> :userId
       AND (:group IS NULL OR d.blood_group = :group)
     ORDER BY d.blood_group, d.id LIMIT 100`,
    { userId: user.id, group: group || null }
  );
  return rows.map((r) => ({ id: r.id, bloodGroup: r.blood_group, hasPendingRequest: Boolean(r.has_pending) }));
}

// ----- requests -----
async function createRequest(user, { donorId, message }) {
  requireVerified(user);

  const connection = await pool.getConnection();
  let donorUserId;
  let requestId;
  try {
    await connection.beginTransaction();

    // Lock the requester so several quick clicks cannot beat the limit.
    await connection.query('SELECT id FROM users WHERE id = :id FOR UPDATE', { id: user.id });

    const [donors] = await connection.query(
      `SELECT d.id, d.user_id, d.blood_group FROM blood_donors d JOIN users u ON u.id = d.user_id
       WHERE d.id = :donorId AND d.status = 'active' AND d.is_available = 1
         AND u.status = 'active' AND u.is_verified = 1`,
      { donorId }
    );
    if (donors.length === 0) throw new HttpError(404, 'This donor is not available.');
    const donor = donors[0];
    if (donor.user_id === user.id) throw new HttpError(400, 'You cannot send a request to yourself.');

    const [recent] = await connection.query(
      `SELECT COUNT(*) AS total FROM blood_requests
       WHERE requester_id = :userId AND created_at >= NOW() - INTERVAL 1 DAY`,
      { userId: user.id }
    );
    if (recent[0].total >= MAX_REQUESTS_PER_DAY) {
      throw new HttpError(429, `You can send at most ${MAX_REQUESTS_PER_DAY} requests in 24 hours.`);
    }

    const [result] = await connection.query(
      `INSERT INTO blood_requests (requester_id, donor_id, blood_group, message)
       VALUES (:userId, :donorId, :bloodGroup, :message)`,
      { userId: user.id, donorId, bloodGroup: donor.blood_group, message: message || null }
    );
    requestId = result.insertId;
    donorUserId = donor.user_id;

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'You already have a pending request for this donor.');
    throw err;
  } finally {
    connection.release();
  }

  await logAction({ userId: user.id, action: 'blood.request_create', targetType: 'blood_request', targetId: requestId });
  // The notification does not say who is asking; the donor sees that in the request list.
  await notify(donorUserId, {
    type: 'blood.request',
    title: 'New blood request',
    message: 'A student has asked for help with your blood group. Open Blood donors to respond.',
    link: '/blood',
  });
  return { id: requestId };
}

// Requests sent to me (I am the donor): the requester's name is visible to me only.
async function listIncoming(userId) {
  const [rows] = await pool.query(
    `SELECT br.id, br.blood_group, br.message, br.status, br.created_at, u.full_name AS requester_name
     FROM blood_requests br
     JOIN blood_donors d ON d.id = br.donor_id
     JOIN users u ON u.id = br.requester_id
     WHERE d.user_id = :userId ORDER BY br.id DESC LIMIT 100`,
    { userId }
  );
  return rows.map((r) => ({
    id: r.id,
    bloodGroup: r.blood_group,
    message: r.message,
    status: r.status,
    createdAt: r.created_at,
    requesterName: r.requester_name,
  }));
}

// Requests I sent: I never see the donor's name here.
async function listSent(userId) {
  const [rows] = await pool.query(
    `SELECT br.id, br.blood_group, br.message, br.status, br.created_at
     FROM blood_requests br WHERE br.requester_id = :userId ORDER BY br.id DESC LIMIT 100`,
    { userId }
  );
  return rows.map((r) => ({
    id: r.id,
    bloodGroup: r.blood_group,
    message: r.message,
    status: r.status,
    createdAt: r.created_at,
  }));
}

async function respond(user, id, action) {
  const [rows] = await pool.query(
    `SELECT br.id, br.requester_id, br.status FROM blood_requests br
     JOIN blood_donors d ON d.id = br.donor_id
     WHERE br.id = :id AND d.user_id = :userId`,
    { id, userId: user.id }
  );
  if (rows.length === 0) throw new HttpError(404, 'Request not found.');
  if (rows[0].status !== 'pending') throw new HttpError(409, 'This request has already been answered.');

  const status = action === 'accept' ? 'accepted' : 'declined';
  await pool.query('UPDATE blood_requests SET status = :status, responded_at = NOW() WHERE id = :id', { status, id });
  await logAction({
    userId: user.id,
    action: action === 'accept' ? 'blood.request_accept' : 'blood.request_decline',
    targetType: 'blood_request',
    targetId: id,
  });
  await notify(rows[0].requester_id, {
    type: `blood.${status}`,
    title: action === 'accept' ? 'Blood request accepted' : 'Blood request declined',
    message: action === 'accept'
      ? 'A donor accepted your request. Open Blood donors and tap "Show contact".'
      : 'A donor could not help this time. You can try another donor.',
    link: '/blood',
  });
}

async function cancelSent(user, id) {
  const [rows] = await pool.query(
    'SELECT status FROM blood_requests WHERE id = :id AND requester_id = :userId',
    { id, userId: user.id }
  );
  if (rows.length === 0) throw new HttpError(404, 'Request not found.');
  if (rows[0].status !== 'pending') throw new HttpError(409, 'Only a pending request can be cancelled.');
  await pool.query("UPDATE blood_requests SET status = 'cancelled', responded_at = NOW() WHERE id = :id", { id });
  await logAction({ userId: user.id, action: 'blood.request_cancel', targetType: 'blood_request', targetId: id });
}

// The ONLY place a phone number leaves the database: the requester of an accepted request.
async function getContact(user, id) {
  const [rows] = await pool.query(
    `SELECT d.phone, d.status AS donor_status, d.is_available
     FROM blood_requests br JOIN blood_donors d ON d.id = br.donor_id
     WHERE br.id = :id AND br.requester_id = :userId AND br.status = 'accepted'`,
    { id, userId: user.id }
  );
  if (rows.length === 0) throw new HttpError(404, 'No accepted request found.');
  if (rows[0].donor_status !== 'active' || !rows[0].phone) {
    throw new HttpError(410, 'The donor has withdrawn, so the contact number is no longer available.');
  }
  await logAction({ userId: user.id, action: 'blood.contact_view', targetType: 'blood_request', targetId: id });
  return { phone: rows[0].phone };
}

// ----- admin: names and emails, never phone numbers -----
async function adminListDonors() {
  const [rows] = await pool.query(
    `SELECT d.id, d.blood_group, d.is_available, d.status, d.created_at, u.full_name, u.email
     FROM blood_donors d JOIN users u ON u.id = d.user_id ORDER BY d.id DESC LIMIT 300`
  );
  return rows.map((r) => ({
    id: r.id,
    bloodGroup: r.blood_group,
    isAvailable: Boolean(r.is_available),
    status: r.status,
    createdAt: r.created_at,
    fullName: r.full_name,
    email: r.email,
  }));
}

async function adminListRequests() {
  const [rows] = await pool.query(
    `SELECT br.id, br.blood_group, br.status, br.created_at,
            ru.full_name AS requester_name, du.full_name AS donor_name
     FROM blood_requests br
     JOIN users ru ON ru.id = br.requester_id
     JOIN blood_donors d ON d.id = br.donor_id
     JOIN users du ON du.id = d.user_id
     ORDER BY br.id DESC LIMIT 300`
  );
  return rows.map((r) => ({
    id: r.id,
    bloodGroup: r.blood_group,
    status: r.status,
    createdAt: r.created_at,
    requesterName: r.requester_name,
    donorName: r.donor_name,
  }));
}

async function adminRemoveDonor(adminId, donorId) {
  const [rows] = await pool.query('SELECT id, status FROM blood_donors WHERE id = :id', { id: donorId });
  if (rows.length === 0) throw new HttpError(404, 'Donor not found.');
  await pool.query(
    "UPDATE blood_donors SET status = 'removed', phone = NULL, is_available = 0 WHERE id = :id",
    { id: donorId }
  );
  await pool.query(
    "UPDATE blood_requests SET status = 'cancelled', responded_at = NOW() WHERE donor_id = :id AND status = 'pending'",
    { id: donorId }
  );
  await logAction({ userId: adminId, action: 'blood.donor_remove', targetType: 'blood_donor', targetId: donorId });
}

module.exports = {
  getMine, saveMine, withdraw, listDonors,
  createRequest, listIncoming, listSent, respond, cancelSent, getContact,
  adminListDonors, adminListRequests, adminRemoveDonor,
};