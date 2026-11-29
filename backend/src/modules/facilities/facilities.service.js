const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');

function toFacility(row) {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    location: row.location,
    description: row.description,
    capacity: row.capacity,
    openHour: row.open_hour,
    closeHour: row.close_hour,
    isActive: Boolean(row.is_active),
  };
}

async function list({ type, includeInactive }) {
  const [rows] = await pool.query(
    `SELECT * FROM facilities
     WHERE (:type IS NULL OR type = :type)
       AND (:includeInactive = 1 OR is_active = 1)
     ORDER BY type, name`,
    { type: type || null, includeInactive: includeInactive ? 1 : 0 }
  );
  return rows.map(toFacility);
}

async function getById(id) {
  const [rows] = await pool.query('SELECT * FROM facilities WHERE id = :id', { id });
  if (rows.length === 0) throw new HttpError(404, 'Facility not found.');
  return toFacility(rows[0]);
}

async function create(userId, data) {
  const [existing] = await pool.query(
    'SELECT id FROM facilities WHERE type = :type AND name = :name',
    { type: data.type, name: data.name }
  );
  if (existing.length > 0) throw new HttpError(409, 'A facility with this name already exists.');

  const [result] = await pool.query(
    `INSERT INTO facilities (type, name, location, description, capacity, open_hour, close_hour)
     VALUES (:type, :name, :location, :description, :capacity, :openHour, :closeHour)`,
    {
      type: data.type,
      name: data.name,
      location: data.location || null,
      description: data.description || null,
      capacity: data.capacity || null,
      openHour: data.openHour,
      closeHour: data.closeHour,
    }
  );
  await logAction({ userId, action: 'facility.create', targetType: 'facility', targetId: result.insertId });
  return getById(result.insertId);
}

async function update(userId, id, data) {
  const current = await getById(id);

  const openHour = data.openHour ?? current.openHour;
  const closeHour = data.closeHour ?? current.closeHour;
  if (openHour >= closeHour) throw new HttpError(400, 'Opening hour must be earlier than closing hour.');

  const capacity = data.capacity !== undefined ? data.capacity : current.capacity;
  if (current.type === 'library_room' && !capacity) {
    throw new HttpError(400, 'Library rooms need a capacity (number of seats).');
  }

  await pool.query(
    `UPDATE facilities SET
       name = :name, location = :location, description = :description, capacity = :capacity,
       open_hour = :openHour, close_hour = :closeHour, is_active = :isActive
     WHERE id = :id`,
    {
      id,
      name: data.name ?? current.name,
      location: data.location !== undefined ? data.location : current.location,
      description: data.description !== undefined ? data.description : current.description,
      capacity: capacity || null,
      openHour,
      closeHour,
      isActive: (data.isActive ?? current.isActive) ? 1 : 0,
    }
  );
  await logAction({ userId, action: 'facility.update', targetType: 'facility', targetId: id });
  return getById(id);
}

module.exports = { list, getById, create, update };