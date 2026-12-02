const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');
const { nowInPakistan } = require('../../utils/time');
const { notify, notifyMany } = require('../../utils/notify');

const SELECT_EVENT = `
  SELECT e.id, e.society_id, e.title, e.description, e.venue, e.capacity, e.status,
         e.eligibility, e.external_url,
         DATE_FORMAT(e.starts_at, '%Y-%m-%dT%H:%i') AS starts_at,
         DATE_FORMAT(e.registration_deadline, '%Y-%m-%dT%H:%i') AS registration_deadline,
         s.name AS society_name,
         (SELECT COUNT(*) FROM event_registrations er
            WHERE er.event_id = e.id AND er.status = 'registered') AS registered_count,
         (SELECT er2.status FROM event_registrations er2
            WHERE er2.event_id = e.id AND er2.user_id = :viewerId) AS my_status
  FROM events e JOIN societies s ON s.id = e.society_id`;

function toEvent(row) {
  return {
    id: row.id,
    societyId: row.society_id,
    societyName: row.society_name,
    title: row.title,
    description: row.description,
    venue: row.venue,
    startsAt: row.starts_at,
    registrationDeadline: row.registration_deadline || null,
    externalUrl: row.external_url || null,
    eligibility: row.eligibility || null,
    // true when the deadline has passed (students can no longer register here)
    registrationClosed: Boolean(row.registration_deadline) && row.registration_deadline <= nowStamp(),
    capacity: row.capacity,
    status: row.status,
    registeredCount: Number(row.registered_count),
    seatsLeft: row.capacity === null ? null : Math.max(0, row.capacity - Number(row.registered_count)),
    myStatus: row.my_status || null, // 'registered', 'cancelled' or null
  };
}

// 'YYYY-MM-DDTHH:mm' for "now" in Pakistan
function nowStamp() {
  const n = nowInPakistan();
  return `${n.date}T${String(n.hour).padStart(2, '0')}:00`;
}

// Admin can manage every society; a representative only their own.
async function canManage(user, societyId) {
  if (user.role === 'admin') return true;
  const [rows] = await pool.query(
    'SELECT 1 FROM society_reps WHERE society_id = :societyId AND user_id = :userId',
    { societyId, userId: user.id }
  );
  return rows.length > 0;
}

async function getOne(id, viewerId) {
  const [rows] = await pool.query(`${SELECT_EVENT} WHERE e.id = :id`, { id, viewerId });
  if (rows.length === 0) throw new HttpError(404, 'Event not found.');
  return toEvent(rows[0]);
}

// scope 'upcoming' (default) or 'all' (past events too)
async function list(viewerId, { societyId, scope }) {
  const [rows] = await pool.query(
    `${SELECT_EVENT}
     WHERE (:societyId IS NULL OR e.society_id = :societyId)
       AND (:all = 1 OR e.starts_at >= :now)
     ORDER BY e.starts_at ASC LIMIT 200`,
    { viewerId, societyId: societyId || null, all: scope === 'all' ? 1 : 0, now: nowStamp().replace('T', ' ') }
  );
  return rows.map(toEvent);
}

async function create(user, data) {
  const [societies] = await pool.query('SELECT id FROM societies WHERE id = :id AND is_active = 1', {
    id: data.societyId,
  });
  if (societies.length === 0) throw new HttpError(404, 'Society not found.');
  if (!(await canManage(user, data.societyId))) {
    throw new HttpError(403, 'You can only create events for your own society.');
  }
  if (data.startsAt <= nowStamp()) throw new HttpError(400, 'Event must start in the future.');
  const deadline = data.registrationDeadline || null;
  if (deadline && deadline > data.startsAt) {
    throw new HttpError(400, 'Registration deadline must be before the event starts.');
  }

  const [result] = await pool.query(
    `INSERT INTO events (society_id, title, description, venue, starts_at, capacity, created_by,
                         registration_deadline, external_url, eligibility)
     VALUES (:societyId, :title, :description, :venue, :startsAt, :capacity, :userId,
             :deadline, :externalUrl, :eligibility)`,
    {
      societyId: data.societyId,
      title: data.title,
      description: data.description || null,
      venue: data.venue,
      startsAt: data.startsAt.replace('T', ' '),
      capacity: data.capacity || null,
      userId: user.id,
      deadline: deadline ? deadline.replace('T', ' ') : null,
      externalUrl: data.externalUrl || null,
      eligibility: data.eligibility || null,
    }
  );
  await logAction({ userId: user.id, action: 'event.create', targetType: 'event', targetId: result.insertId });
  return getOne(result.insertId, user.id);
}

// People who are currently registered for an event.
async function registeredUserIds(eventId) {
  const [rows] = await pool.query(
    "SELECT user_id FROM event_registrations WHERE event_id = :eventId AND status = 'registered'",
    { eventId }
  );
  return rows.map((r) => r.user_id);
}

async function update(user, id, data) {
  const current = await getOne(id, user.id);
  if (!(await canManage(user, current.societyId))) {
    throw new HttpError(403, 'You can only edit events of your own society.');
  }

  const capacity = data.capacity !== undefined ? data.capacity : current.capacity;
  if (capacity !== null && capacity < current.registeredCount) {
    throw new HttpError(409, 'Capacity cannot be lower than the number of people already registered.');
  }
  const startsAt = data.startsAt ?? current.startsAt;
  if (data.startsAt && startsAt <= nowStamp()) throw new HttpError(400, 'Event must start in the future.');

  const newStatus = data.status ?? current.status;

  // Empty text clears the field; a missing field keeps the old value.
  const deadline = data.registrationDeadline !== undefined ? data.registrationDeadline || null : current.registrationDeadline;
  const externalUrl = data.externalUrl !== undefined ? data.externalUrl || null : current.externalUrl;
  const eligibility = data.eligibility !== undefined ? data.eligibility || null : current.eligibility;
  if (deadline && deadline > startsAt) {
    throw new HttpError(400, 'Registration deadline must be before the event starts.');
  }

  await pool.query(
    `UPDATE events SET title = :title, description = :description, venue = :venue,
            starts_at = :startsAt, capacity = :capacity, status = :status,
            registration_deadline = :deadline, external_url = :externalUrl, eligibility = :eligibility
     WHERE id = :id`,
    {
      id,
      title: data.title ?? current.title,
      description: data.description !== undefined ? data.description : current.description,
      venue: data.venue ?? current.venue,
      startsAt: startsAt.replace('T', ' '),
      capacity,
      status: newStatus,
      deadline: deadline ? deadline.replace('T', ' ') : null,
      externalUrl,
      eligibility,
    }
  );
  await logAction({ userId: user.id, action: 'event.update', targetType: 'event', targetId: id });

  // Tell the registered people about a cancellation or an important change.
  const cancelledNow = newStatus === 'cancelled' && current.status !== 'cancelled';
  const changed =
    newStatus === 'published' &&
    ((data.title && data.title !== current.title) ||
      (data.venue && data.venue !== current.venue) ||
      (data.startsAt && data.startsAt !== current.startsAt));

  if (cancelledNow || changed) {
    const ids = (await registeredUserIds(id)).filter((uid) => uid !== user.id);
    await notifyMany(ids, cancelledNow
      ? { type: 'event.cancelled', title: 'Event cancelled', message: `"${current.title}" has been cancelled.`, link: '/societies' }
      : { type: 'event.updated', title: 'Event updated', message: `"${data.title ?? current.title}" has new details. Please check the time and venue.`, link: '/societies' });
  }

  return getOne(id, user.id);
}

async function register(user, eventId) {
  if (!user.is_verified || user.status !== 'active') {
    throw new HttpError(403, 'Your account must be verified by an administrator before registering.');
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Lock the event row so the last seat cannot be taken twice.
    const [events] = await connection.query(
      "SELECT *, DATE_FORMAT(registration_deadline, '%Y-%m-%dT%H:%i') AS deadline_str FROM events WHERE id = :id FOR UPDATE",
      { id: eventId }
    );
    if (events.length === 0) throw new HttpError(404, 'Event not found.');
    const event = events[0];

    if (event.status !== 'published') throw new HttpError(409, 'This event has been cancelled.');
    if (event.external_url) {
      throw new HttpError(409, 'Registration for this event is on an external website. Use the registration link.');
    }
    if (event.deadline_str && event.deadline_str <= nowStamp()) {
      throw new HttpError(409, 'The registration deadline for this event has passed.');
    }
    const startsAt = new Date(event.starts_at);
    const stamp = nowStamp();
    const startStr = `${startsAt.getFullYear()}-${String(startsAt.getMonth() + 1).padStart(2, '0')}-${String(
      startsAt.getDate()
    ).padStart(2, '0')}T${String(startsAt.getHours()).padStart(2, '0')}:${String(startsAt.getMinutes()).padStart(2, '0')}`;
    if (startStr <= stamp) throw new HttpError(409, 'This event has already started.');

    const [existing] = await connection.query(
      'SELECT id, status FROM event_registrations WHERE event_id = :eventId AND user_id = :userId',
      { eventId, userId: user.id }
    );
    if (existing.length > 0 && existing[0].status === 'registered') {
      throw new HttpError(409, 'You are already registered for this event.');
    }

    if (event.capacity !== null) {
      const [count] = await connection.query(
        "SELECT COUNT(*) AS total FROM event_registrations WHERE event_id = :eventId AND status = 'registered'",
        { eventId }
      );
      if (count[0].total >= event.capacity) throw new HttpError(409, 'This event is full.');
    }

    if (existing.length > 0) {
      await connection.query(
        "UPDATE event_registrations SET status = 'registered', cancelled_at = NULL WHERE id = :id",
        { id: existing[0].id }
      );
    } else {
      await connection.query('INSERT INTO event_registrations (event_id, user_id) VALUES (:eventId, :userId)', {
        eventId,
        userId: user.id,
      });
    }

    await connection.commit();

    await logAction({ userId: user.id, action: 'event.register', targetType: 'event', targetId: eventId });
    await notify(user.id, {
      type: 'event.registered',
      title: 'Registration confirmed',
      message: `You are registered for "${event.title}".`,
      link: '/societies',
    });
  } catch (err) {
    await connection.rollback();
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'You are already registered for this event.');
    throw err;
  } finally {
    connection.release();
  }

  return getOne(eventId, user.id);
}

async function cancelRegistration(user, eventId) {
  const [rows] = await pool.query(
    "SELECT id FROM event_registrations WHERE event_id = :eventId AND user_id = :userId AND status = 'registered'",
    { eventId, userId: user.id }
  );
  if (rows.length === 0) throw new HttpError(404, 'You are not registered for this event.');

  await pool.query("UPDATE event_registrations SET status = 'cancelled', cancelled_at = NOW() WHERE id = :id", {
    id: rows[0].id,
  });
  await logAction({ userId: user.id, action: 'event.unregister', targetType: 'event', targetId: eventId });
  return getOne(eventId, user.id);
}

// Names of registered people: only admin or the society's representative.
async function listAttendees(user, eventId) {
  const event = await getOne(eventId, user.id);
  if (!(await canManage(user, event.societyId))) {
    throw new HttpError(403, 'You do not have permission to see the attendee list.');
  }
  const [rows] = await pool.query(
    `SELECT u.full_name, u.email, u.registration_no, er.created_at
     FROM event_registrations er JOIN users u ON u.id = er.user_id
     WHERE er.event_id = :eventId AND er.status = 'registered' ORDER BY er.created_at`,
    { eventId }
  );
  return rows.map((r) => ({
    fullName: r.full_name,
    email: r.email,
    registrationNo: r.registration_no,
    registeredAt: r.created_at,
  }));
}

// Events I registered for (history included).
async function listMine(userId) {
  const [rows] = await pool.query(
    `${SELECT_EVENT}
     WHERE e.id IN (SELECT event_id FROM event_registrations WHERE user_id = :viewerId)
     ORDER BY e.starts_at DESC LIMIT 200`,
    { viewerId: userId }
  );
  return rows.map(toEvent);
}

// Societies the user may manage events for (used by the create-event form).
async function manageableSocieties(user) {
  if (user.role === 'admin') {
    const [rows] = await pool.query('SELECT id, name FROM societies WHERE is_active = 1 ORDER BY name');
    return rows;
  }
  const [rows] = await pool.query(
    `SELECT s.id, s.name FROM society_reps sr JOIN societies s ON s.id = sr.society_id
     WHERE sr.user_id = :userId AND s.is_active = 1 ORDER BY s.name`,
    { userId: user.id }
  );
  return rows;
}

module.exports = { list, getOne, create, update, register, cancelRegistration, listAttendees, listMine, manageableSocieties };