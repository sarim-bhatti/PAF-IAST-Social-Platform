const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');
const { nowInPakistan, addDays } = require('../../utils/time');
const { getBookingRules } = require('../settings/settings.service');
const { notify } = require('../../utils/notify');

const TYPE_LABEL = { sports: 'sports', library_room: 'library room' };

function isRealDate(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dateStr;
}

function toReservation(row) {
  return {
    id: row.id,
    facilityId: row.facility_id,
    facilityName: row.facility_name,
    facilityType: row.facility_type,
    date: row.slot_date,
    hour: row.slot_hour,
    status: row.status,
    createdAt: row.created_at,
    cancelledAt: row.cancelled_at,
    // Only present for admin lists
    userName: row.user_name,
    userEmail: row.user_email,
  };
}

// Which hours are free or booked for one facility on one date.
// Never includes who booked it (privacy).
async function getAvailability(facilityId, date) {
  if (!isRealDate(date)) throw new HttpError(400, 'Invalid date.');

  const [facilities] = await pool.query(
    'SELECT * FROM facilities WHERE id = :id AND is_active = 1',
    { id: facilityId }
  );
  if (facilities.length === 0) throw new HttpError(404, 'Facility not found.');
  const facility = facilities[0];

  const [booked] = await pool.query(
    `SELECT slot_hour FROM reservations
     WHERE facility_id = :facilityId AND slot_date = :date AND status IN ('confirmed', 'completed')`,
    { facilityId, date }
  );
  const bookedHours = new Set(booked.map((r) => r.slot_hour));

  // Hours blocked by a facility admin (maintenance, events ...). They look "booked" to students.
  const [blocks] = await pool.query(
    `SELECT start_hour, end_hour, reason FROM facility_blocks
     WHERE facility_id = :facilityId AND block_date = :date`,
    { facilityId, date }
  );
  const blockOf = (hour) => blocks.find((b) => hour >= b.start_hour && hour < b.end_hour);

  const now = nowInPakistan();
  const slots = [];
  for (let hour = facility.open_hour; hour < facility.close_hour; hour += 1) {
    const inPast = date < now.date || (date === now.date && hour <= now.hour);
    const block = blockOf(hour);
    slots.push({
      hour,
      status: block || bookedHours.has(hour) ? 'booked' : inPast ? 'past' : 'free',
      blocked: Boolean(block),
      blockReason: block ? block.reason : null,
    });
  }
  return { facilityId, date, openHour: facility.open_hour, closeHour: facility.close_hour, slots };
}

async function create(user, { facilityId, date, hour }) {
  // Rule: only verified, active students (managers can book too if verified).
  if (!user.is_verified || user.status !== 'active') {
    throw new HttpError(403, 'Your account must be verified by an administrator before booking.');
  }
  if (!isRealDate(date)) throw new HttpError(400, 'Invalid date.');

  // Booking rules are set by the admin (Settings page).
  const rules = await getBookingRules();

  const now = nowInPakistan();
  if (date < now.date || (date === now.date && hour <= now.hour)) {
    throw new HttpError(400, 'You cannot book a time that has already started.');
  }
  if (date > addDays(now.date, rules.maxDaysAhead)) {
    throw new HttpError(400, `You can book at most ${rules.maxDaysAhead} days ahead.`);
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
     // Lock this student's row first, so several requests from the same student
    // (for different facilities) are handled one after another and cannot beat the daily limit.
    await connection.query('SELECT id FROM users WHERE id = :id FOR UPDATE', { id: user.id });

    // Lock this facility's row so two people cannot book at the same moment.
    const [facilities] = await connection.query(
      'SELECT * FROM facilities WHERE id = :id AND is_active = 1 FOR UPDATE',
      { id: facilityId }
    );
    if (facilities.length === 0) throw new HttpError(404, 'Facility not found.');
    const facility = facilities[0];

    if (hour < facility.open_hour || hour >= facility.close_hour) {
      throw new HttpError(400, 'This facility is closed at that hour.');
    }

    // Daily limit, counted only for facilities of the same type.
    const limit = rules.maxPerDay[facility.type] ?? 2;
    const [mine] = await connection.query(
      `SELECT COUNT(*) AS total
       FROM reservations r JOIN facilities f ON f.id = r.facility_id
       WHERE r.user_id = :userId AND r.slot_date = :date AND f.type = :type
         AND r.status IN ('confirmed', 'completed')`,
      { userId: user.id, date, type: facility.type }
    );
    if (mine[0].total >= limit) {
      throw new HttpError(
        409,
        `You can book at most ${limit} ${TYPE_LABEL[facility.type]} slot${limit === 1 ? '' : 's'} per day.`
      );
    }

    const [taken] = await connection.query(
      `SELECT id FROM reservations
       WHERE facility_id = :facilityId AND slot_date = :date AND slot_hour = :hour
         AND status IN ('confirmed', 'completed')`,
      { facilityId, date, hour }
    );
    if (taken.length > 0) throw new HttpError(409, 'This slot is already booked.');

    // A facility admin may have blocked this hour.
    const [blocked] = await connection.query(
      `SELECT reason FROM facility_blocks
       WHERE facility_id = :facilityId AND block_date = :date AND start_hour <= :hour AND end_hour > :hour`,
      { facilityId, date, hour }
    );
    if (blocked.length > 0) throw new HttpError(409, `This slot is blocked: ${blocked[0].reason}.`);

    // The UNIQUE key in the database is the second safety net.
    const [result] = await connection.query(
      `INSERT INTO reservations (facility_id, user_id, slot_date, slot_hour)
       VALUES (:facilityId, :userId, :date, :hour)`,
      { facilityId, userId: user.id, date, hour }
    );

    await connection.commit();
    await logAction({ userId: user.id, action: 'reservation.create', targetType: 'reservation', targetId: result.insertId });
    return getOne(result.insertId);
  } catch (err) {
    await connection.rollback();
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'This slot is already booked.');
    throw err;
  } finally {
    connection.release();
  }
}

const SELECT_RESERVATION = `
  SELECT r.id, r.facility_id, r.slot_hour, r.status, r.created_at, r.cancelled_at,
         DATE_FORMAT(r.slot_date, '%Y-%m-%d') AS slot_date,
         f.name AS facility_name, f.type AS facility_type,
         u.full_name AS user_name, u.email AS user_email
  FROM reservations r
  JOIN facilities f ON f.id = r.facility_id
  JOIN users u ON u.id = r.user_id`;

async function getOne(id) {
  const [rows] = await pool.query(`${SELECT_RESERVATION} WHERE r.id = :id`, { id });
  return toReservation(rows[0]);
}

// My own bookings, newest first (this is the booking history).
async function listMine(userId) {
  const [rows] = await pool.query(
    `${SELECT_RESERVATION} WHERE r.user_id = :userId
     ORDER BY r.slot_date DESC, r.slot_hour DESC LIMIT 200`,
    { userId }
  );
  return rows.map((row) => ({ ...toReservation(row), userName: undefined, userEmail: undefined }));
}

// All bookings, for admin and facility_admin only (names are visible here).
async function listAll({ date, facilityId, status }) {
  const [rows] = await pool.query(
    `${SELECT_RESERVATION}
     WHERE (:date IS NULL OR r.slot_date = :date)
       AND (:facilityId IS NULL OR r.facility_id = :facilityId)
       AND (:status IS NULL OR r.status = :status)
     ORDER BY r.slot_date DESC, r.slot_hour DESC LIMIT 300`,
    { date: date || null, facilityId: facilityId || null, status: status || null }
  );
  return rows.map(toReservation);
}

// A student cancels their own booking; managers can cancel any.
// The row is kept (status = cancelled) so history is never lost.
async function cancel(user, id) {
  const [rows] = await pool.query('SELECT * FROM reservations WHERE id = :id', { id });
  if (rows.length === 0) throw new HttpError(404, 'Booking not found.');
  const booking = rows[0];

  const isManager = ['admin', 'facility_admin'].includes(user.role);
  if (booking.user_id !== user.id && !isManager) {
    throw new HttpError(403, 'You can only cancel your own bookings.');
  }
  if (booking.status !== 'confirmed') {
    throw new HttpError(409, 'This booking cannot be cancelled.');
  }

  const now = nowInPakistan();
  const slotDate = new Date(booking.slot_date).toISOString().slice(0, 10);
  const alreadyStarted =
    slotDate < now.date || (slotDate === now.date && booking.slot_hour <= now.hour);
  if (alreadyStarted && !isManager) {
    throw new HttpError(409, 'This booking has already started and cannot be cancelled.');
  }

  await pool.query(
    "UPDATE reservations SET status = 'cancelled', cancelled_at = NOW() WHERE id = :id",
    { id }
  );
  await logAction({ userId: user.id, action: 'reservation.cancel', targetType: 'reservation', targetId: id });
  const updated = await getOne(id);

  // If an admin or facility admin cancelled someone else's booking, tell that student.
  if (booking.user_id !== user.id) {
    await notify(booking.user_id, {
      type: 'booking.cancelled',
      title: 'Booking cancelled',
      message: `Your booking for ${updated.facilityName} on ${updated.date} at ${String(updated.hour).padStart(2, '0')}:00 was cancelled by an administrator.`,
      link: updated.facilityType === 'library_room' ? '/library' : '/sports',
    });
  }
  return updated;
}

module.exports = { getAvailability, create, listMine, listAll, cancel };