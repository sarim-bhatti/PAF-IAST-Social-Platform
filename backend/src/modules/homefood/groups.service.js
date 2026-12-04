const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');
const { notifyMany } = require('../../utils/notify');
const { addDays } = require('../../utils/time');

const MAX_ACTIVE_GROUPS_PER_PERSON = 3; // groups a person may be part of at the same time
const MAX_DAYS_AHEAD = 7;

// ---------- time (Pakistan wall-clock, same idea as events) ----------

function pakistanNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type).value;
  const date = `${get('year')}-${get('month')}-${get('day')}`;
  const time = `${get('hour')}:${get('minute')}`;
  return { date, time, iso: `${date}T${time}`, sql: `${date} ${time}:00` };
}

// ---------- reading ----------

const SELECT_GROUP = `
  SELECT g.id, g.organiser_id, g.provider_id, g.pickup_point, g.max_people, g.status,
         DATE_FORMAT(g.cutoff_at, '%Y-%m-%dT%H:%i') AS cutoff_at,
         p.display_name AS provider_name, p.user_id AS provider_user_id,
         (SELECT COUNT(*) FROM food_group_members m WHERE m.group_id = g.id AND m.status = 'joined') AS people_count,
         (SELECT m2.status FROM food_group_members m2 WHERE m2.group_id = g.id AND m2.user_id = :viewerId) AS my_status
  FROM food_groups g JOIN home_food_providers p ON p.id = g.provider_id`;

function isStaff(user) {
  return user.role === 'admin' || user.role === 'home_food_coordinator';
}

function toSummary(row, viewerId) {
  const people = Number(row.people_count);
  return {
    id: row.id,
    status: row.status,
    providerId: row.provider_id,
    providerName: row.provider_name,
    pickupPoint: row.pickup_point,
    cutoffAt: row.cutoff_at,
    maxPeople: row.max_people,
    peopleCount: people,
    seatsLeft: Math.max(0, row.max_people - people),
    isOrganiser: row.organiser_id === viewerId,
    myStatus: row.my_status || null, // 'joined', 'left' or null
  };
}

async function loadRow(id, viewerId) {
  const [rows] = await pool.query(`${SELECT_GROUP} WHERE g.id = :id`, { id, viewerId });
  if (rows.length === 0) throw new HttpError(404, 'Group order not found.');
  return rows[0];
}

// Who is in the group and what did they order? Used for totals and for provider/coordinator views.
async function loadOrders(groupId) {
  const [rows] = await pool.query(
    `SELECT m.user_id, u.full_name, i.id AS item_id, i.name AS item_name, i.price, l.quantity
     FROM food_group_members m
     JOIN users u ON u.id = m.user_id
     LEFT JOIN food_group_lines l ON l.member_id = m.id
     LEFT JOIN home_food_items i ON i.id = l.item_id
     WHERE m.group_id = :groupId AND m.status = 'joined'
     ORDER BY m.id, i.name`,
    { groupId }
  );
  return rows;
}

// Full view. What each kind of viewer may see is decided here.
async function describe(row, user) {
  const summary = toSummary(row, user.id);
  const isProvider = row.provider_user_id === user.id;
  const staff = isStaff(user);

  const rows = await loadOrders(row.id);

  // Totals per item: everyone who can see the group may see these (counts only).
  const totals = new Map();
  const mineLines = [];
  const perPerson = new Map();
  for (const r of rows) {
    if (!perPerson.has(r.user_id)) perPerson.set(r.user_id, { fullName: r.full_name, items: [] });
    if (r.item_id === null) continue;
    const t = totals.get(r.item_id) || { itemId: r.item_id, name: r.item_name, price: r.price === null ? null : Number(r.price), quantity: 0 };
    t.quantity += Number(r.quantity);
    totals.set(r.item_id, t);
    perPerson.get(r.user_id).items.push({ name: r.item_name, quantity: Number(r.quantity) });
    if (r.user_id === user.id) mineLines.push({ itemId: r.item_id, name: r.item_name, price: r.price === null ? null : Number(r.price), quantity: Number(r.quantity) });
  }

  const group = { ...summary, totals: [...totals.values()], myOrder: mineLines };

  // The provider gets first names only (for pickup). Coordinators and admins get full names and orders.
  if (isProvider) {
    group.pickupNames = [...perPerson.values()].map((p) => p.fullName.split(' ')[0]);
    group.isProvider = true;
  }
  if (staff) {
    group.people = [...perPerson.values()];
  }
  return group;
}

async function canView(row, user) {
  if (row.status === 'open') return true;
  if (row.organiser_id === user.id || row.provider_user_id === user.id || row.my_status) return true;
  return isStaff(user);
}

// ---------- notifications ----------

async function memberIds(groupId) {
  const [rows] = await pool.query(
    "SELECT user_id FROM food_group_members WHERE group_id = :groupId AND status = 'joined'",
    { groupId }
  );
  return rows.map((r) => r.user_id);
}

async function notifyGroup(row, payload, { includeProvider, exceptUserId }) {
  const ids = await memberIds(row.id);
  if (includeProvider) ids.push(row.provider_user_id);
  const unique = [...new Set(ids)].filter((id) => id !== exceptUserId);
  await notifyMany(unique, { link: '/home-food', ...payload });
}

// Groups whose cutoff has passed are closed here (no background job needed).
async function closeExpired() {
  const now = pakistanNow();
  const [rows] = await pool.query(
    "SELECT id FROM food_groups WHERE status = 'open' AND cutoff_at <= :now",
    { now: now.sql }
  );
  for (const { id } of rows) {
    const [result] = await pool.query("UPDATE food_groups SET status = 'closed' WHERE id = :id AND status = 'open'", { id });
    if (result.affectedRows === 1) {
      const row = await loadRow(id, 0);
      await notifyGroup(row, {
        type: 'foodgroup.closed',
        title: 'Group order closed',
        message: `The cutoff time passed for your group order with "${row.provider_name}". Waiting for the provider to confirm.`,
      }, { includeProvider: true });
    }
  }
}

// ---------- lists ----------

async function listOpen(user) {
  await closeExpired();
  const [rows] = await pool.query(
    `${SELECT_GROUP} WHERE g.status = 'open' AND p.status = 'approved' ORDER BY g.cutoff_at ASC LIMIT 100`,
    { viewerId: user.id }
  );
  return rows.map((r) => toSummary(r, user.id));
}

async function listMine(user) {
  await closeExpired();
  const [rows] = await pool.query(
    `${SELECT_GROUP}
     WHERE g.organiser_id = :viewerId OR g.id IN (SELECT group_id FROM food_group_members WHERE user_id = :viewerId)
     ORDER BY g.id DESC LIMIT 100`,
    { viewerId: user.id }
  );
  return rows.map((r) => toSummary(r, user.id));
}

async function listForProvider(user) {
  await closeExpired();
  const [rows] = await pool.query(
    `${SELECT_GROUP} WHERE p.user_id = :viewerId ORDER BY g.id DESC LIMIT 100`,
    { viewerId: user.id }
  );
  return rows.map((r) => toSummary(r, user.id));
}

async function listManage({ status }, user) {
  await closeExpired();
  const [rows] = await pool.query(
    `${SELECT_GROUP} WHERE (:status IS NULL OR g.status = :status) ORDER BY g.id DESC LIMIT 200`,
    { viewerId: user.id, status: status || null }
  );
  return rows.map((r) => toSummary(r, user.id));
}

async function getOne(user, id) {
  await closeExpired();
  const row = await loadRow(id, user.id);
  if (!(await canView(row, user))) throw new HttpError(404, 'Group order not found.');
  return describe(row, user);
}

// ---------- checking the chosen items ----------

// Every item must belong to the group's provider and be switched on.
async function checkItems(connection, providerId, items) {
  const ids = items.map((i) => i.itemId);
  const [rows] = await connection.query(
    'SELECT id FROM home_food_items WHERE provider_id = :providerId AND is_available = 1 AND id IN (:ids)',
    { providerId, ids }
  );
  if (rows.length !== ids.length) {
    throw new HttpError(400, 'One or more items are not available from this provider.');
  }
}

async function saveLines(connection, memberId, items) {
  await connection.query('DELETE FROM food_group_lines WHERE member_id = :memberId', { memberId });
  for (const item of items) {
    await connection.query(
      'INSERT INTO food_group_lines (member_id, item_id, quantity) VALUES (:memberId, :itemId, :quantity)',
      { memberId, itemId: item.itemId, quantity: item.quantity }
    );
  }
}

async function activeGroupCount(connection, userId) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS total FROM food_group_members m JOIN food_groups g ON g.id = m.group_id
     WHERE m.user_id = :userId AND m.status = 'joined' AND g.status IN ('open', 'closed', 'confirmed')`,
    { userId }
  );
  return Number(rows[0].total);
}

// ---------- create / join / leave ----------

async function create(user, data) {
  await closeExpired();

  const [providers] = await pool.query("SELECT id, status FROM home_food_providers WHERE id = :id", { id: data.providerId });
  if (providers.length === 0 || providers[0].status !== 'approved') {
    throw new HttpError(404, 'This provider is not available.');
  }

  const now = pakistanNow();
  if (data.cutoffAt <= now.iso) throw new HttpError(400, 'The cutoff time must be in the future.');
  const latest = `${addDays(now.date, MAX_DAYS_AHEAD)}T${now.time}`;
  if (data.cutoffAt > latest) throw new HttpError(400, `The cutoff time can be at most ${MAX_DAYS_AHEAD} days from now.`);

  const connection = await pool.getConnection();
  let groupId;
  try {
    await connection.beginTransaction();
    await checkItems(connection, data.providerId, data.items);
    if ((await activeGroupCount(connection, user.id)) >= MAX_ACTIVE_GROUPS_PER_PERSON) {
      throw new HttpError(409, `You can be part of at most ${MAX_ACTIVE_GROUPS_PER_PERSON} group orders at the same time.`);
    }

    const [result] = await connection.query(
      `INSERT INTO food_groups (organiser_id, provider_id, pickup_point, cutoff_at, max_people)
       VALUES (:userId, :providerId, :pickupPoint, :cutoffAt, :maxPeople)`,
      {
        userId: user.id,
        providerId: data.providerId,
        pickupPoint: data.pickupPoint,
        cutoffAt: data.cutoffAt.replace('T', ' '),
        maxPeople: data.maxPeople || 6,
      }
    );
    groupId = result.insertId;
    const [member] = await connection.query(
      'INSERT INTO food_group_members (group_id, user_id) VALUES (:groupId, :userId)',
      { groupId, userId: user.id }
    );
    await saveLines(connection, member.insertId, data.items);
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    // The unique key on open_owner: this person already has an open group.
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'You already have an open group order. Close or cancel it first.');
    throw err;
  } finally {
    connection.release();
  }

  await logAction({ userId: user.id, action: 'homefood.group.create', targetType: 'food_group', targetId: groupId });
  return getOne(user, groupId);
}

async function join(user, groupId, items) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Lock the group so the last place cannot be taken twice.
    const [groups] = await connection.query('SELECT * FROM food_groups WHERE id = :id FOR UPDATE', { id: groupId });
    if (groups.length === 0) throw new HttpError(404, 'Group order not found.');
    const group = groups[0];

    const now = pakistanNow();
    const [cut] = await connection.query("SELECT DATE_FORMAT(cutoff_at, '%Y-%m-%dT%H:%i') AS cutoff FROM food_groups WHERE id = :id", { id: groupId });
    if (group.status !== 'open') throw new HttpError(409, 'This group order is no longer open.');
    if (cut[0].cutoff <= now.iso) throw new HttpError(409, 'The cutoff time for this group order has passed.');

    await checkItems(connection, group.provider_id, items);

    const [existing] = await connection.query(
      'SELECT id, status FROM food_group_members WHERE group_id = :groupId AND user_id = :userId',
      { groupId, userId: user.id }
    );
    const alreadyIn = existing.length > 0 && existing[0].status === 'joined';

    if (!alreadyIn) {
      const [count] = await connection.query(
        "SELECT COUNT(*) AS total FROM food_group_members WHERE group_id = :groupId AND status = 'joined'",
        { groupId }
      );
      if (Number(count[0].total) >= group.max_people) throw new HttpError(409, 'This group order is full.');
      if ((await activeGroupCount(connection, user.id)) >= MAX_ACTIVE_GROUPS_PER_PERSON) {
        throw new HttpError(409, `You can be part of at most ${MAX_ACTIVE_GROUPS_PER_PERSON} group orders at the same time.`);
      }
    }

    let memberId;
    if (existing.length > 0) {
      memberId = existing[0].id;
      await connection.query("UPDATE food_group_members SET status = 'joined', left_at = NULL WHERE id = :id", { id: memberId });
    } else {
      const [inserted] = await connection.query(
        'INSERT INTO food_group_members (group_id, user_id) VALUES (:groupId, :userId)',
        { groupId, userId: user.id }
      );
      memberId = inserted.insertId;
    }
    await saveLines(connection, memberId, items);
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAction({ userId: user.id, action: 'homefood.group.join', targetType: 'food_group', targetId: groupId });
  return getOne(user, groupId);
}

async function leave(user, groupId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [groups] = await connection.query(
      "SELECT *, DATE_FORMAT(cutoff_at, '%Y-%m-%dT%H:%i') AS cutoff FROM food_groups WHERE id = :id FOR UPDATE",
      { id: groupId }
    );
    if (groups.length === 0) throw new HttpError(404, 'Group order not found.');
    const group = groups[0];
    if (group.status !== 'open' || group.cutoff <= pakistanNow().iso) {
      throw new HttpError(409, 'You can only leave before the cutoff time.');
    }
    if (group.organiser_id === user.id) {
      throw new HttpError(409, 'You started this group. Cancel the group instead of leaving it.');
    }
    const [result] = await connection.query(
      "UPDATE food_group_members SET status = 'left', left_at = NOW() WHERE group_id = :groupId AND user_id = :userId AND status = 'joined'",
      { groupId, userId: user.id }
    );
    if (result.affectedRows === 0) throw new HttpError(404, 'You are not part of this group order.');
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
  await logAction({ userId: user.id, action: 'homefood.group.leave', targetType: 'food_group', targetId: groupId });
  return getOne(user, groupId);
}

// ---------- status changes ----------

const ACTIONS = {
  close: { to: 'closed', title: 'Group order closed', message: (n) => `The group order with "${n}" was closed. Waiting for the provider to confirm.` },
  confirm: { to: 'confirmed', title: 'Group order confirmed', message: (n) => `"${n}" confirmed your group order. Please collect it at the pickup point.` },
  complete: { to: 'completed', title: 'Group order completed', message: (n) => `Your group order with "${n}" is marked as completed.` },
  cancel: { to: 'cancelled', title: 'Group order cancelled', message: (n) => `The group order with "${n}" was cancelled.` },
};

// Which statuses an action may start from, depending on who is acting.
function allowedFrom(action, { isOrganiser, isProvider, staff }) {
  if (action === 'close') return isOrganiser || staff ? ['open'] : null;
  if (action === 'confirm') return isProvider ? ['closed'] : null;
  if (action === 'complete') return isProvider || staff ? ['confirmed'] : null;
  if (action === 'cancel') {
    if (staff || isProvider) return ['open', 'closed', 'confirmed'];
    if (isOrganiser) return ['open', 'closed'];
  }
  return null;
}

async function changeStatus(user, id, action) {
  await closeExpired();
  const row = await loadRow(id, user.id);
  const actor = {
    isOrganiser: row.organiser_id === user.id,
    isProvider: row.provider_user_id === user.id,
    staff: isStaff(user),
  };
  const from = allowedFrom(action, actor);
  if (!from) throw new HttpError(403, 'You do not have permission to do this.');

  const rule = ACTIONS[action];
  const [result] = await pool.query(
    'UPDATE food_groups SET status = :to WHERE id = :id AND status IN (:from)',
    { id, to: rule.to, from }
  );
  if (result.affectedRows === 0) {
    throw new HttpError(409, `This group order is ${row.status}, so it cannot be changed with "${action}".`);
  }

  await logAction({ userId: user.id, action: `homefood.group.${action}`, targetType: 'food_group', targetId: id });
  if (action !== 'complete') {
    await notifyGroup(row, {
      type: `foodgroup.${rule.to}`,
      title: rule.title,
      message: rule.message(row.provider_name),
    }, { includeProvider: action !== 'confirm', exceptUserId: user.id });
  }
  return getOne(user, id);
}

module.exports = {
  listOpen, listMine, listForProvider, listManage, getOne, create, join, leave, changeStatus, closeExpired,
};