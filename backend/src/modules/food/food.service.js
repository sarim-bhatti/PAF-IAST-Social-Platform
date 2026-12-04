const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');
const { notify, notifyMany } = require('../../utils/notify');

const MAX_CUTOFF_DAYS = 3; // a group cutoff can be at most this many days ahead
const STAFF_ROLES = ['admin', 'home_food_coordinator'];

function requireVerified(user) {
  if (!user.is_verified || user.status !== 'active') {
    throw new HttpError(403, 'Your account must be verified by an administrator first.');
  }
}

// "Now" in Pakistan as 'YYYY-MM-DD HH:mm:ss' (the same shape MySQL stores).
function pkNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const g = (t) => parts.find((p) => p.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')} ${g('hour')}:${g('minute')}:${g('second')}`;
}

// Groups whose cutoff has passed stop taking orders.
async function closeExpired() {
  await pool.query("UPDATE food_groups SET status = 'closed' WHERE status = 'open' AND cutoff_at <= :now", { now: pkNow() });
}

function toProvider(row) {
  return {
    id: row.id,
    displayName: row.display_name,
    description: row.description,
    pickupPoint: row.pickup_point,
    status: row.status,
  };
}

function toItem(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    price: row.price,
    isAvailable: Boolean(row.is_available),
  };
}

// ---------------- providers ----------------
async function getMyProvider(userId) {
  const [rows] = await pool.query('SELECT * FROM food_providers WHERE user_id = :userId', { userId });
  return rows.length === 0 ? null : toProvider(rows[0]);
}

async function saveMyProvider(user, data) {
  requireVerified(user);
  const [rows] = await pool.query('SELECT * FROM food_providers WHERE user_id = :userId', { userId: user.id });
  const body = {
    displayName: data.displayName,
    description: data.description || null,
    pickupPoint: data.pickupPoint,
  };

  if (rows.length === 0) {
    const [result] = await pool.query(
      `INSERT INTO food_providers (user_id, display_name, description, pickup_point)
       VALUES (:userId, :displayName, :description, :pickupPoint)`,
      { userId: user.id, ...body }
    );
    await logAction({ userId: user.id, action: 'food.provider_apply', targetType: 'food_provider', targetId: result.insertId });
  } else {
    if (rows[0].status === 'suspended') throw new HttpError(403, 'Your provider account is suspended.');
    // A rejected application goes back to "pending" when it is edited; an approved one stays approved.
    const status = rows[0].status === 'rejected' ? 'pending' : rows[0].status;
    await pool.query(
      `UPDATE food_providers SET display_name = :displayName, description = :description,
              pickup_point = :pickupPoint, status = :status WHERE id = :id`,
      { id: rows[0].id, status, ...body }
    );
    await logAction({ userId: user.id, action: 'food.provider_update', targetType: 'food_provider', targetId: rows[0].id });
  }
  return getMyProvider(user.id);
}

async function listApprovedProviders() {
  const [rows] = await pool.query("SELECT * FROM food_providers WHERE status = 'approved' ORDER BY display_name");
  return rows.map(toProvider);
}

// Coordinator or admin: all applications, names visible.
async function adminListProviders(status) {
  const [rows] = await pool.query(
    `SELECT p.*, u.full_name, u.email FROM food_providers p JOIN users u ON u.id = p.user_id
     WHERE (:status IS NULL OR p.status = :status) ORDER BY p.id DESC LIMIT 200`,
    { status: status || null }
  );
  return rows.map((r) => ({ ...toProvider(r), fullName: r.full_name, email: r.email }));
}

async function reviewProvider(reviewer, id, action) {
  const [rows] = await pool.query('SELECT * FROM food_providers WHERE id = :id', { id });
  if (rows.length === 0) throw new HttpError(404, 'Provider not found.');
  const status = { approve: 'approved', reject: 'rejected', suspend: 'suspended' }[action];

  await pool.query(
    'UPDATE food_providers SET status = :status, reviewed_by = :reviewer, reviewed_at = NOW() WHERE id = :id',
    { status, reviewer: reviewer.id, id }
  );
  await logAction({ userId: reviewer.id, action: `food.provider_${action}`, targetType: 'food_provider', targetId: id });
  await notify(rows[0].user_id, {
    type: `food.provider_${status}`,
    title: `Food provider ${status}`,
    message: action === 'approve'
      ? 'Your home food provider account was approved. You can now add items and take group orders.'
      : `Your home food provider account is now ${status}.`,
    link: '/food',
  });

  if (action === 'suspend') {
    const [groups] = await pool.query(
      "SELECT id FROM food_groups WHERE provider_id = :id AND status IN ('open','closed','confirmed')",
      { id }
    );
    for (const g of groups) await cancelGroupRow(reviewer, g.id, 'the provider was suspended');
  }
  return adminListProviders(null).then((list) => list.find((p) => p.id === id));
}

// ---------------- menu items ----------------
async function approvedProviderOf(user) {
  const [rows] = await pool.query("SELECT * FROM food_providers WHERE user_id = :userId AND status = 'approved'", { userId: user.id });
  if (rows.length === 0) throw new HttpError(403, 'Your provider account must be approved first.');
  return rows[0];
}

async function listMyItems(user) {
  const [provider] = await pool.query('SELECT id FROM food_providers WHERE user_id = :userId', { userId: user.id });
  if (provider.length === 0) return [];
  const [rows] = await pool.query('SELECT * FROM food_items WHERE provider_id = :id ORDER BY id DESC', { id: provider[0].id });
  return rows.map(toItem);
}

async function listProviderItems(providerId) {
  const [rows] = await pool.query(
    `SELECT i.* FROM food_items i JOIN food_providers p ON p.id = i.provider_id
     WHERE i.provider_id = :providerId AND p.status = 'approved' AND i.is_available = 1 ORDER BY i.name`,
    { providerId }
  );
  return rows.map(toItem);
}

async function addItem(user, data) {
  const provider = await approvedProviderOf(user);
  const [result] = await pool.query(
    'INSERT INTO food_items (provider_id, name, description, price) VALUES (:providerId, :name, :description, :price)',
    { providerId: provider.id, name: data.name, description: data.description || null, price: data.price ?? null }
  );
  await logAction({ userId: user.id, action: 'food.item_create', targetType: 'food_item', targetId: result.insertId });
  const [rows] = await pool.query('SELECT * FROM food_items WHERE id = :id', { id: result.insertId });
  return toItem(rows[0]);
}

async function updateItem(user, id, data) {
  const provider = await approvedProviderOf(user);
  const [rows] = await pool.query('SELECT * FROM food_items WHERE id = :id AND provider_id = :providerId', { id, providerId: provider.id });
  if (rows.length === 0) throw new HttpError(404, 'Item not found.');
  const cur = rows[0];
  await pool.query(
    'UPDATE food_items SET name = :name, description = :description, price = :price, is_available = :isAvailable WHERE id = :id',
    {
      id,
      name: data.name ?? cur.name,
      description: data.description !== undefined ? data.description : cur.description,
      price: data.price !== undefined ? data.price : cur.price,
      isAvailable: (data.isAvailable ?? Boolean(cur.is_available)) ? 1 : 0,
    }
  );
  await logAction({ userId: user.id, action: 'food.item_update', targetType: 'food_item', targetId: id });
  const [after] = await pool.query('SELECT * FROM food_items WHERE id = :id', { id });
  return toItem(after[0]);
}

// ---------------- groups ----------------
const SELECT_GROUP = `
  SELECT g.id, g.provider_id, g.organiser_id, g.title, g.pickup_point, g.max_members, g.status,
         DATE_FORMAT(g.cutoff_at, '%Y-%m-%dT%H:%i') AS cutoff_at,
         p.display_name AS provider_name, p.user_id AS provider_user_id,
         (SELECT COUNT(*) FROM food_group_members m WHERE m.group_id = g.id AND m.status = 'joined') AS member_count,
         (SELECT m2.status FROM food_group_members m2 WHERE m2.group_id = g.id AND m2.user_id = :viewerId) AS my_status
  FROM food_groups g JOIN food_providers p ON p.id = g.provider_id`;

// Never contains the organiser's or members' names.
function toGroup(row, viewerId) {
  const memberCount = Number(row.member_count);
  return {
    id: row.id,
    providerId: row.provider_id,
    providerName: row.provider_name,
    title: row.title,
    pickupPoint: row.pickup_point,
    cutoffAt: row.cutoff_at,
    maxMembers: row.max_members,
    memberCount,
    seatsLeft: Math.max(0, row.max_members - memberCount),
    status: row.status,
    joined: row.my_status === 'joined',
    isOrganiser: row.organiser_id === viewerId,
  };
}

// Open groups, plus every group I am (or was) part of: that is my order history.
async function listGroups(user) {
  requireVerified(user);
  await closeExpired();
  const [rows] = await pool.query(
    `${SELECT_GROUP}
     WHERE g.status = 'open'
        OR g.id IN (SELECT group_id FROM food_group_members WHERE user_id = :viewerId)
     ORDER BY g.cutoff_at DESC LIMIT 100`,
    { viewerId: user.id }
  );
  return rows.map((r) => toGroup(r, user.id));
}

async function createGroup(user, data) {
  requireVerified(user);

  // The cutoff must be a real time, in the future, and not too far away (Pakistan time, UTC+5).
  const datePart = data.cutoffAt.slice(0, 10);
  const asDate = new Date(`${datePart}T00:00:00Z`);
  const cutoffMs = Date.parse(`${data.cutoffAt}:00+05:00`);
  if (Number.isNaN(asDate.getTime()) || asDate.toISOString().slice(0, 10) !== datePart || Number.isNaN(cutoffMs)) {
    throw new HttpError(400, 'Invalid cutoff time.');
  }
  if (cutoffMs <= Date.now() + 5 * 60 * 1000) throw new HttpError(400, 'The cutoff must be at least 5 minutes from now.');
  if (cutoffMs > Date.now() + MAX_CUTOFF_DAYS * 24 * 60 * 60 * 1000) {
    throw new HttpError(400, `The cutoff can be at most ${MAX_CUTOFF_DAYS} days ahead.`);
  }

  const [providers] = await pool.query("SELECT id FROM food_providers WHERE id = :id AND status = 'approved'", { id: data.providerId });
  if (providers.length === 0) throw new HttpError(404, 'This provider is not available.');

  const connection = await pool.getConnection();
  let groupId;
  try {
    await connection.beginTransaction();
    await connection.query('SELECT id FROM users WHERE id = :id FOR UPDATE', { id: user.id });
    const [result] = await connection.query(
      `INSERT INTO food_groups (provider_id, organiser_id, title, pickup_point, cutoff_at, max_members)
       VALUES (:providerId, :userId, :title, :pickupPoint, :cutoff, :maxMembers)`,
      {
        providerId: data.providerId, userId: user.id, title: data.title, pickupPoint: data.pickupPoint,
        cutoff: `${data.cutoffAt.replace('T', ' ')}:00`, maxMembers: data.maxMembers ?? 6,
      }
    );
    groupId = result.insertId;
    await connection.query('INSERT INTO food_group_members (group_id, user_id) VALUES (:groupId, :userId)', { groupId, userId: user.id });
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'You already have an open group. Close or cancel it first.');
    throw err;
  } finally {
    connection.release();
  }
  await logAction({ userId: user.id, action: 'food.group_create', targetType: 'food_group', targetId: groupId });
  return getGroup(user, groupId);
}

async function loadGroup(user, id) {
  const [rows] = await pool.query(`${SELECT_GROUP} WHERE g.id = :id`, { id, viewerId: user.id });
  if (rows.length === 0) throw new HttpError(404, 'Group not found.');
  return rows[0];
}

// Group page for a member: the menu, my own order and item totals. Never names.
async function getGroup(user, id) {
  requireVerified(user);
  await closeExpired();
  const row = await loadGroup(user, id);
  const involved = row.my_status !== null || row.provider_user_id === user.id || STAFF_ROLES.includes(user.role);
  if (row.status !== 'open' && !involved) throw new HttpError(404, 'Group not found.');

  const [items] = await pool.query('SELECT * FROM food_items WHERE provider_id = :pid AND is_available = 1 ORDER BY name', { pid: row.provider_id });
  const [mine] = await pool.query(
    'SELECT item_id, item_name, unit_price, quantity FROM food_order_lines WHERE group_id = :id AND user_id = :userId',
    { id, userId: user.id }
  );
  const [totals] = await pool.query(
    `SELECT l.item_name, SUM(l.quantity) AS quantity
     FROM food_order_lines l
     JOIN food_group_members m ON m.group_id = l.group_id AND m.user_id = l.user_id AND m.status = 'joined'
     WHERE l.group_id = :id GROUP BY l.item_name ORDER BY l.item_name`,
    { id }
  );
  return {
    ...toGroup(row, user.id),
    items: items.map(toItem),
    myLines: mine.map((l) => ({ itemId: l.item_id, itemName: l.item_name, unitPrice: l.unit_price, quantity: l.quantity })),
    totals: totals.map((t) => ({ itemName: t.item_name, quantity: Number(t.quantity) })),
  };
}

// Join the group, or change my order. Locked, so the last seat cannot be taken twice.
async function saveOrder(user, groupId, lines) {
  requireVerified(user);
  const ids = lines.map((l) => l.itemId);
  if (new Set(ids).size !== ids.length) throw new HttpError(400, 'Each item can appear only once.');

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [groups] = await connection.query('SELECT * FROM food_groups WHERE id = :id FOR UPDATE', { id: groupId });
    if (groups.length === 0) throw new HttpError(404, 'Group not found.');
    const group = groups[0];

    const [open] = await connection.query(
      "SELECT id FROM food_groups WHERE id = :id AND status = 'open' AND cutoff_at > :now",
      { id: groupId, now: pkNow() }
    );
    if (open.length === 0) throw new HttpError(409, 'This group is closed for orders.');

    const [existing] = await connection.query(
      'SELECT id, status FROM food_group_members WHERE group_id = :groupId AND user_id = :userId',
      { groupId, userId: user.id }
    );
    if (existing.length === 0 || existing[0].status === 'left') {
      const [count] = await connection.query(
        "SELECT COUNT(*) AS total FROM food_group_members WHERE group_id = :groupId AND status = 'joined'",
        { groupId }
      );
      if (count[0].total >= group.max_members) throw new HttpError(409, 'This group is full.');
    }

    const [items] = await connection.query(
      'SELECT id, name, price FROM food_items WHERE provider_id = :pid AND is_available = 1 AND id IN (:ids)',
      { pid: group.provider_id, ids }
    );
    if (items.length !== ids.length) throw new HttpError(400, 'One of the items is not available from this provider.');

    if (existing.length === 0) {
      await connection.query('INSERT INTO food_group_members (group_id, user_id) VALUES (:groupId, :userId)', { groupId, userId: user.id });
    } else if (existing[0].status === 'left') {
      await connection.query("UPDATE food_group_members SET status = 'joined' WHERE id = :id", { id: existing[0].id });
    }

    await connection.query('DELETE FROM food_order_lines WHERE group_id = :groupId AND user_id = :userId', { groupId, userId: user.id });
    for (const line of lines) {
      const item = items.find((i) => i.id === line.itemId);
      await connection.query(
        `INSERT INTO food_order_lines (group_id, user_id, item_id, item_name, unit_price, quantity)
         VALUES (:groupId, :userId, :itemId, :itemName, :unitPrice, :quantity)`,
        { groupId, userId: user.id, itemId: item.id, itemName: item.name, unitPrice: item.price, quantity: line.quantity }
      );
    }
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
  await logAction({ userId: user.id, action: 'food.order_save', targetType: 'food_group', targetId: groupId });
  return getGroup(user, groupId);
}

async function leaveGroup(user, groupId) {
  const row = await loadGroup(user, groupId);
  if (row.organiser_id === user.id) throw new HttpError(409, 'The organiser cannot leave. Cancel the group instead.');
  if (row.my_status !== 'joined') throw new HttpError(404, 'You are not in this group.');
  const [open] = await pool.query(
    "SELECT id FROM food_groups WHERE id = :id AND status = 'open' AND cutoff_at > :now",
    { id: groupId, now: pkNow() }
  );
  if (open.length === 0) throw new HttpError(409, 'The cutoff has passed, so you can no longer leave.');
  await pool.query("UPDATE food_group_members SET status = 'left' WHERE group_id = :groupId AND user_id = :userId", { groupId, userId: user.id });
  await logAction({ userId: user.id, action: 'food.group_leave', targetType: 'food_group', targetId: groupId });
}

// Cancels one group and tells the people in it.
async function cancelGroupRow(actor, groupId, reason) {
  const [groups] = await pool.query('SELECT title FROM food_groups WHERE id = :id', { id: groupId });
  await pool.query(
    "UPDATE food_groups SET status = 'cancelled' WHERE id = :id AND status IN ('open','closed','confirmed')",
    { id: groupId }
  );
  const [members] = await pool.query(
    "SELECT user_id FROM food_group_members WHERE group_id = :id AND status = 'joined' AND user_id <> :actor",
    { id: groupId, actor: actor.id }
  );
  await notifyMany(members.map((m) => m.user_id), {
    type: 'food.group_cancelled',
    title: 'Group order cancelled',
    message: `"${groups[0].title}" was cancelled${reason ? ` (${reason})` : ''}.`,
    link: '/food',
  });
  await logAction({ userId: actor.id, action: 'food.group_cancel', targetType: 'food_group', targetId: groupId });
}

const TRANSITIONS = {
  close:    { from: ['open'],                       to: 'closed',    who: ['organiser', 'provider', 'staff'] },
  confirm:  { from: ['closed'],                     to: 'confirmed', who: ['provider'] },
  complete: { from: ['confirmed'],                  to: 'completed', who: ['provider', 'organiser', 'staff'] },
  cancel:   { from: ['open', 'closed', 'confirmed'], to: 'cancelled', who: ['organiser', 'provider', 'staff'] },
};

async function changeStatus(user, groupId, action) {
  await closeExpired();
  const row = await loadGroup(user, groupId);
  const rule = TRANSITIONS[action];

  const roles = [];
  if (row.organiser_id === user.id) roles.push('organiser');
  if (row.provider_user_id === user.id) roles.push('provider');
  if (STAFF_ROLES.includes(user.role)) roles.push('staff');

  let allowed = rule.who.filter((w) => roles.includes(w));
  // The organiser may not cancel a group the provider has already confirmed.
  if (action === 'cancel' && row.status === 'confirmed') allowed = allowed.filter((w) => w !== 'organiser');
  if (allowed.length === 0) throw new HttpError(403, 'You do not have permission to do this.');
  if (!rule.from.includes(row.status)) throw new HttpError(409, `This group is ${row.status}, so it cannot be ${rule.to}.`);

  if (action === 'cancel') {
    await cancelGroupRow(user, groupId, null);
  } else {
    const [result] = await pool.query(
      'UPDATE food_groups SET status = :to WHERE id = :id AND status = :from',
      { to: rule.to, id: groupId, from: row.status }
    );
    if (result.affectedRows === 0) throw new HttpError(409, 'The group changed just now. Please refresh.');
    await logAction({ userId: user.id, action: `food.group_${action}`, targetType: 'food_group', targetId: groupId });
    if (action !== 'close') {
      const [members] = await pool.query(
        "SELECT user_id FROM food_group_members WHERE group_id = :id AND status = 'joined' AND user_id <> :actor",
        { id: groupId, actor: user.id }
      );
      await notifyMany(members.map((m) => m.user_id), {
        type: `food.group_${rule.to}`,
        title: `Group order ${rule.to}`,
        message: `"${row.title}" is now ${rule.to}.`,
        link: '/food',
      });
    }
  }
  return getGroup(user, groupId);
}

// Names and orders: only the provider, the coordinator and the admin.
async function listOrders(user, groupId) {
  const row = await loadGroup(user, groupId);
  if (row.provider_user_id !== user.id && !STAFF_ROLES.includes(user.role)) {
    throw new HttpError(403, 'You do not have permission to do this.');
  }
  const [members] = await pool.query(
    `SELECT m.user_id, u.full_name FROM food_group_members m JOIN users u ON u.id = m.user_id
     WHERE m.group_id = :groupId AND m.status = 'joined' ORDER BY m.id`,
    { groupId }
  );
  const [lines] = await pool.query('SELECT user_id, item_name, unit_price, quantity FROM food_order_lines WHERE group_id = :groupId', { groupId });
  return {
    group: toGroup(row, user.id),
    members: members.map((m) => ({
      fullName: m.full_name,
      lines: lines.filter((l) => l.user_id === m.user_id).map((l) => ({ itemName: l.item_name, unitPrice: l.unit_price, quantity: l.quantity })),
    })),
  };
}

module.exports = {
  getMyProvider, saveMyProvider, listApprovedProviders, adminListProviders, reviewProvider,
  listMyItems, listProviderItems, addItem, updateItem,
  listGroups, createGroup, getGroup, saveOrder, leaveGroup, changeStatus, listOrders,
};