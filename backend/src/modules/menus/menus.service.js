const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');

// Fields only an administrator may change.
const ADMIN_ONLY_FIELDS = ['name', 'isActive'];

function isRealDate(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dateStr;
}

// 1 = Monday ... 7 = Sunday
function isoWeekday(dateStr) {
  const js = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  return js === 0 ? 7 : js;
}

function toOutlet(row) {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    timings: row.timings,
    contact: row.contact,
    deliveryUrl: row.delivery_url,
    isActive: Boolean(row.is_active),
    menuUpdatedAt: row.menu_updated_at,
  };
}

function toItem(row) {
  return {
    id: row.id,
    outletId: row.outlet_id,
    category: row.category,
    name: row.name,
    price: row.price,
    dayOfWeek: row.day_of_week,
    meal: row.meal,
    isAvailable: Boolean(row.is_available),
  };
}

async function getOutletRow(id) {
  const [rows] = await pool.query('SELECT * FROM outlets WHERE id = :id', { id });
  if (rows.length === 0) throw new HttpError(404, 'Outlet not found.');
  return rows[0];
}

// Cafeteria items have no day or meal; mess items must have a meal (day is optional).
function checkItemShape(outletType, { dayOfWeek, meal }) {
  if (outletType === 'cafeteria' && (dayOfWeek || meal)) {
    throw new HttpError(400, 'Cafeteria items do not use a day or a meal.');
  }
  if (outletType === 'mess' && !meal) {
    throw new HttpError(400, 'Mess items need a meal (breakfast, lunch or dinner).');
  }
}

async function touchOutlet(outletId) {
  await pool.query('UPDATE outlets SET menu_updated_at = NOW() WHERE id = :outletId', { outletId });
}

async function listOutlets({ type, includeInactive }) {
  const [rows] = await pool.query(
    `SELECT * FROM outlets
     WHERE (:type IS NULL OR type = :type) AND (:all = 1 OR is_active = 1)
     ORDER BY type, name`,
    { type: type || null, all: includeInactive ? 1 : 0 }
  );
  return rows.map(toOutlet);
}

async function createOutlet(adminId, data) {
  const [existing] = await pool.query('SELECT id FROM outlets WHERE name = :name', { name: data.name });
  if (existing.length > 0) throw new HttpError(409, 'An outlet with this name already exists.');

  const [result] = await pool.query(
    `INSERT INTO outlets (type, name, timings, contact, delivery_url, menu_updated_at)
     VALUES (:type, :name, :timings, :contact, :deliveryUrl, NOW())`,
    {
      type: data.type,
      name: data.name,
      timings: data.timings || null,
      contact: data.contact || null,
      deliveryUrl: data.deliveryUrl || null,
    }
  );
  await logAction({ userId: adminId, action: 'menu.outlet_create', targetType: 'outlet', targetId: result.insertId });
  return toOutlet(await getOutletRow(result.insertId));
}

async function updateOutlet(user, id, data) {
  if (user.role !== 'admin' && ADMIN_ONLY_FIELDS.some((field) => data[field] !== undefined)) {
    throw new HttpError(403, 'Only an administrator can rename an outlet or switch it off.');
  }
  const current = toOutlet(await getOutletRow(id));

  if (data.name && data.name !== current.name) {
    const [existing] = await pool.query('SELECT id FROM outlets WHERE name = :name AND id <> :id', {
      name: data.name,
      id,
    });
    if (existing.length > 0) throw new HttpError(409, 'An outlet with this name already exists.');
  }

  const pick = (value, fallback) => (value !== undefined ? value || null : fallback);
  await pool.query(
    `UPDATE outlets SET name = :name, timings = :timings, contact = :contact,
            delivery_url = :deliveryUrl, is_active = :isActive WHERE id = :id`,
    {
      id,
      name: data.name ?? current.name,
      timings: pick(data.timings, current.timings),
      contact: pick(data.contact, current.contact),
      deliveryUrl: pick(data.deliveryUrl, current.deliveryUrl),
      isActive: (data.isActive ?? current.isActive) ? 1 : 0,
    }
  );
  await logAction({ userId: user.id, action: 'menu.outlet_update', targetType: 'outlet', targetId: id });
  return toOutlet(await getOutletRow(id));
}

// Students: one day's menu (mess) or the whole menu (cafeteria), inactive outlets hidden.
// Managers with includeAll: every item of every day, inactive outlets too.
async function listItems(outletId, { date, includeAll }) {
  const outlet = await getOutletRow(outletId);
  if (!outlet.is_active && !includeAll) throw new HttpError(404, 'Outlet not found.');
  if (!isRealDate(date)) throw new HttpError(400, 'Invalid date.');

  let rows;
  if (outlet.type === 'mess' && !includeAll) {
    [rows] = await pool.query(
      `SELECT * FROM menu_items
       WHERE outlet_id = :outletId AND (day_of_week IS NULL OR day_of_week = :weekday)
       ORDER BY FIELD(meal, 'breakfast', 'lunch', 'dinner'), category, name`,
      { outletId, weekday: isoWeekday(date) }
    );
  } else {
    [rows] = await pool.query(
      `SELECT * FROM menu_items WHERE outlet_id = :outletId
       ORDER BY FIELD(meal, 'breakfast', 'lunch', 'dinner'), day_of_week, category, name`,
      { outletId }
    );
  }
  return { outlet: toOutlet(outlet), date, items: rows.map(toItem) };
}

async function createItem(user, outletId, data) {
  const outlet = await getOutletRow(outletId);
  checkItemShape(outlet.type, data);

  const [result] = await pool.query(
    `INSERT INTO menu_items (outlet_id, category, name, price, day_of_week, meal)
     VALUES (:outletId, :category, :name, :price, :dayOfWeek, :meal)`,
    {
      outletId,
      category: data.category,
      name: data.name,
      price: data.price ?? null,
      dayOfWeek: data.dayOfWeek || null,
      meal: data.meal || null,
    }
  );
  await touchOutlet(outletId);
  await logAction({
    userId: user.id, action: 'menu.item_create', targetType: 'menu_item', targetId: result.insertId,
    details: `outlet=${outletId}`,
  });
  const [rows] = await pool.query('SELECT * FROM menu_items WHERE id = :id', { id: result.insertId });
  return toItem(rows[0]);
}

async function updateItem(user, itemId, data) {
  const [found] = await pool.query(
    `SELECT mi.*, o.type AS outlet_type FROM menu_items mi
     JOIN outlets o ON o.id = mi.outlet_id WHERE mi.id = :itemId`,
    { itemId }
  );
  if (found.length === 0) throw new HttpError(404, 'Menu item not found.');
  const current = found[0];

  const dayOfWeek = data.dayOfWeek !== undefined ? data.dayOfWeek : current.day_of_week;
  const meal = data.meal !== undefined ? data.meal : current.meal;
  checkItemShape(current.outlet_type, { dayOfWeek, meal });

  await pool.query(
    `UPDATE menu_items SET category = :category, name = :name, price = :price,
            day_of_week = :dayOfWeek, meal = :meal, is_available = :isAvailable
     WHERE id = :itemId`,
    {
      itemId,
      category: data.category ?? current.category,
      name: data.name ?? current.name,
      price: data.price !== undefined ? data.price : current.price,
      dayOfWeek: dayOfWeek || null,
      meal: meal || null,
      isAvailable: (data.isAvailable ?? Boolean(current.is_available)) ? 1 : 0,
    }
  );
  await touchOutlet(current.outlet_id);
  await logAction({
    userId: user.id, action: 'menu.item_update', targetType: 'menu_item', targetId: itemId,
    details: `fields=${Object.keys(data).join(',')}`,
  });
  const [rows] = await pool.query('SELECT * FROM menu_items WHERE id = :itemId', { itemId });
  return toItem(rows[0]);
}

module.exports = { listOutlets, createOutlet, updateOutlet, getOutletRow, toOutlet, listItems, createItem, updateItem };