const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');
const { nowInPakistan } = require('../../utils/time');
const { notify } = require('../../utils/notify');

function isRealDate(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dateStr;
}

const pad = (h) => String(h).padStart(2, '0');

const SELECT_BLOCK = `
  SELECT b.id, b.facility_id, b.start_hour, b.end_hour, b.reason, b.created_at,
         DATE_FORMAT(b.block_date, '%Y-%m-%d') AS block_date,
         f.name AS facility_name, f.type AS facility_type, u.full_name AS created_by_name
  FROM facility_blocks b
  JOIN facilities f ON f.id = b.facility_id
  JOIN users u ON u.id = b.created_by`;

function toBlock(row) {
  return {
    id: row.id,
    facilityId: row.facility_id,
    facilityName: row.facility_name,
    facilityType: row.facility_type,
    date: row.block_date,
    startHour: row.start_hour,
    endHour: row.end_hour,
    reason: row.reason,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
  };
}

// Today and later, soonest first.
async function list({ facilityId }) {
  const [rows] = await pool.query(
    `${SELECT_BLOCK}
     WHERE b.block_date >= :today AND (:facilityId IS NULL OR b.facility_id = :facilityId)
     ORDER BY b.block_date, b.start_hour LIMIT 200`,
    { today: nowInPakistan().date, facilityId: facilityId || null }
  );
  return rows.map(toBlock);
}

async function getOne(id) {
  const [rows] = await pool.query(`${SELECT_BLOCK} WHERE b.id = :id`, { id });
  if (rows.length === 0) throw new HttpError(404, 'Block not found.');
  return toBlock(rows[0]);
}

// Blocks the hours, cancels the bookings that fall inside them and tells those students.
async function create(user, data) {
  if (!isRealDate(data.date)) throw new HttpError(400, 'Invalid date.');
  if (data.date < nowInPakistan().date) throw new HttpError(400, 'You cannot block a date in the past.');

  const connection = await pool.getConnection();
  let blockId;
  let facility;
  let cancelled = [];
  try {
    await connection.beginTransaction();

    // Same lock the booking code uses, so a student cannot book while we block.
    const [facilities] = await connection.query(
      'SELECT * FROM facilities WHERE id = :id AND is_active = 1 FOR UPDATE',
      { id: data.facilityId }
    );
    if (facilities.length === 0) throw new HttpError(404, 'Facility not found.');
    facility = facilities[0];

    if (data.startHour < facility.open_hour || data.endHour > facility.close_hour) {
      throw new HttpError(400, `Block hours must be inside the opening hours (${pad(facility.open_hour)}:00 to ${pad(facility.close_hour)}:00).`);
    }

    const [result] = await connection.query(
      `INSERT INTO facility_blocks (facility_id, block_date, start_hour, end_hour, reason, created_by)
       VALUES (:facilityId, :date, :startHour, :endHour, :reason, :userId)`,
      { ...data, userId: user.id }
    );
    blockId = result.insertId;

    const [affected] = await connection.query(
      `SELECT id, user_id, slot_hour FROM reservations
       WHERE facility_id = :facilityId AND slot_date = :date
         AND slot_hour >= :startHour AND slot_hour < :endHour AND status = 'confirmed'`,
      { facilityId: data.facilityId, date: data.date, startHour: data.startHour, endHour: data.endHour }
    );
    cancelled = affected;
    if (affected.length > 0) {
      await connection.query(
        "UPDATE reservations SET status = 'cancelled', cancelled_at = NOW() WHERE id IN (:ids)",
        { ids: affected.map((r) => r.id) }
      );
    }
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAction({ userId: user.id, action: 'block.create', targetType: 'facility_block', targetId: blockId });
  for (const r of cancelled) {
    await logAction({ userId: user.id, action: 'reservation.cancel', targetType: 'reservation', targetId: r.id });
    await notify(r.user_id, {
      type: 'booking.cancelled',
      title: 'Booking cancelled',
      message: `Your booking for ${facility.name} on ${data.date} at ${pad(r.slot_hour)}:00 was cancelled because the facility is blocked: ${data.reason}.`,
      link: facility.type === 'library_room' ? '/library' : '/sports',
    });
  }

  return { block: await getOne(blockId), cancelledBookings: cancelled.length };
}

async function remove(user, id) {
  await getOne(id);
  await pool.query('DELETE FROM facility_blocks WHERE id = :id', { id });
  await logAction({ userId: user.id, action: 'block.delete', targetType: 'facility_block', targetId: id });
}

module.exports = { list, create, remove };