const { pool } = require('../../config/db');
const HttpError = require('../../utils/httpError');
const { logAction } = require('../../utils/audit');
const { notify, notifyMany } = require('../../utils/notify');

const MAX_ITEMS_PER_PROVIDER = 40;

function toProvider(row) {
  return {
    id: row.id,
    displayName: row.display_name,
    description: row.description,
    pickupPoint: row.pickup_point,
    status: row.status,
    reviewNote: row.review_note || null,
    createdAt: row.created_at,
  };
}

function toItem(row) {
  return {
    id: row.id,
    providerId: row.provider_id,
    name: row.name,
    description: row.description || null,
    price: row.price === null ? null : Number(row.price),
    isAvailable: Boolean(row.is_available),
  };
}

function isStaff(user) {
  return user.role === 'admin' || user.role === 'home_food_coordinator';
}

async function findByUser(userId) {
  const [rows] = await pool.query('SELECT * FROM home_food_providers WHERE user_id = :userId', { userId });
  return rows[0] || null;
}

async function getById(id) {
  const [rows] = await pool.query('SELECT * FROM home_food_providers WHERE id = :id', { id });
  if (rows.length === 0) throw new HttpError(404, 'Provider not found.');
  return rows[0];
}

// ---------- the provider's own profile ----------

async function apply(user, data) {
  const existing = await findByUser(user.id);
  if (existing) {
    if (existing.status === 'pending') throw new HttpError(409, 'Your application is already waiting for review.');
    if (existing.status === 'approved') throw new HttpError(409, 'You are already an approved provider.');
    if (existing.status === 'suspended') throw new HttpError(403, 'Your provider account is suspended. Please contact the coordinator.');
    // A rejected person may apply again with better details.
    await pool.query(
      `UPDATE home_food_providers SET display_name = :displayName, description = :description,
              pickup_point = :pickupPoint, status = 'pending', review_note = NULL,
              reviewed_by = NULL, reviewed_at = NULL WHERE id = :id`,
      { id: existing.id, ...data }
    );
    await logAction({ userId: user.id, action: 'homefood.provider.reapply', targetType: 'home_food_provider', targetId: existing.id });
    return toProvider(await getById(existing.id));
  }

  const [result] = await pool.query(
    `INSERT INTO home_food_providers (user_id, display_name, description, pickup_point)
     VALUES (:userId, :displayName, :description, :pickupPoint)`,
    { userId: user.id, ...data }
  );
  await logAction({ userId: user.id, action: 'homefood.provider.apply', targetType: 'home_food_provider', targetId: result.insertId });
  return toProvider(await getById(result.insertId));
}

async function mine(user) {
  const row = await findByUser(user.id);
  if (!row) return { provider: null, items: [] };
  const [items] = await pool.query('SELECT * FROM home_food_items WHERE provider_id = :id ORDER BY name', { id: row.id });
  return { provider: toProvider(row), items: items.map(toItem) };
}

async function updateMine(user, data) {
  const row = await findByUser(user.id);
  if (!row) throw new HttpError(403, 'You do not have a home food provider profile.');
  if (row.status === 'suspended' || row.status === 'rejected') {
    throw new HttpError(403, 'Your provider profile cannot be edited right now.');
  }
  await pool.query(
    'UPDATE home_food_providers SET display_name = :displayName, description = :description, pickup_point = :pickupPoint WHERE id = :id',
    {
      id: row.id,
      displayName: data.displayName ?? row.display_name,
      description: data.description ?? row.description,
      pickupPoint: data.pickupPoint ?? row.pickup_point,
    }
  );
  await logAction({ userId: user.id, action: 'homefood.provider.update', targetType: 'home_food_provider', targetId: row.id });
  return toProvider(await getById(row.id));
}

// ---------- what students see ----------

// Approved providers only. No applicant details.
async function listApproved() {
  const [rows] = await pool.query(
    `SELECT p.*, (SELECT COUNT(*) FROM home_food_items i WHERE i.provider_id = p.id AND i.is_available = 1) AS item_count
     FROM home_food_providers p WHERE p.status = 'approved' ORDER BY p.display_name LIMIT 200`
  );
  return rows.map((r) => ({ ...toProvider(r), itemCount: Number(r.item_count) }));
}

async function listItems(user, providerId) {
  const provider = await getById(providerId);
  const isOwner = provider.user_id === user.id;
  const seeAll = isOwner || isStaff(user);
  if (provider.status !== 'approved' && !seeAll) throw new HttpError(404, 'Provider not found.');

  const [rows] = await pool.query(
    `SELECT * FROM home_food_items WHERE provider_id = :providerId ${seeAll ? '' : 'AND is_available = 1'} ORDER BY name`,
    { providerId }
  );
  return rows.map(toItem);
}

// ---------- items ----------

async function addItem(user, data) {
  const provider = await findByUser(user.id);
  if (!provider) throw new HttpError(403, 'You do not have a home food provider profile.');
  if (provider.status !== 'approved' && provider.status !== 'pending') {
    throw new HttpError(403, 'Your provider profile cannot add items right now.');
  }
  const [count] = await pool.query('SELECT COUNT(*) AS total FROM home_food_items WHERE provider_id = :id', { id: provider.id });
  if (Number(count[0].total) >= MAX_ITEMS_PER_PROVIDER) {
    throw new HttpError(409, `You can list at most ${MAX_ITEMS_PER_PROVIDER} items. Switch old items off instead.`);
  }
  const [result] = await pool.query(
    'INSERT INTO home_food_items (provider_id, name, description, price) VALUES (:providerId, :name, :description, :price)',
    { providerId: provider.id, name: data.name, description: data.description || null, price: data.price ?? null }
  );
  await logAction({ userId: user.id, action: 'homefood.item.create', targetType: 'home_food_item', targetId: result.insertId });
  const [rows] = await pool.query('SELECT * FROM home_food_items WHERE id = :id', { id: result.insertId });
  return toItem(rows[0]);
}

async function updateItem(user, itemId, data) {
  const [rows] = await pool.query(
    `SELECT i.*, p.user_id AS owner_id, p.status AS provider_status
     FROM home_food_items i JOIN home_food_providers p ON p.id = i.provider_id WHERE i.id = :itemId`,
    { itemId }
  );
  if (rows.length === 0 || rows[0].owner_id !== user.id) throw new HttpError(404, 'Item not found.');
  const current = rows[0];
  if (current.provider_status === 'suspended' || current.provider_status === 'rejected') {
    throw new HttpError(403, 'Your provider profile cannot change items right now.');
  }
  await pool.query(
    'UPDATE home_food_items SET name = :name, description = :description, price = :price, is_available = :isAvailable WHERE id = :id',
    {
      id: itemId,
      name: data.name ?? current.name,
      description: data.description !== undefined ? data.description || null : current.description,
      price: data.price !== undefined ? data.price : current.price,
      isAvailable: data.isAvailable !== undefined ? (data.isAvailable ? 1 : 0) : current.is_available,
    }
  );
  await logAction({ userId: user.id, action: 'homefood.item.update', targetType: 'home_food_item', targetId: itemId });
  const [updated] = await pool.query('SELECT * FROM home_food_items WHERE id = :id', { id: itemId });
  return toItem(updated[0]);
}

// ---------- coordinator / admin ----------

// Applicants with their real names. There is no phone number anywhere in this module.
async function listForReview({ status }) {
  const [rows] = await pool.query(
    `SELECT p.*, u.full_name, u.email, u.registration_no
     FROM home_food_providers p JOIN users u ON u.id = p.user_id
     WHERE (:status IS NULL OR p.status = :status)
     ORDER BY FIELD(p.status, 'pending', 'approved', 'suspended', 'rejected'), p.id DESC LIMIT 200`,
    { status: status || null }
  );
  return rows.map((r) => ({
    ...toProvider(r),
    applicant: { fullName: r.full_name, email: r.email, registrationNo: r.registration_no },
  }));
}

// When a provider is suspended, their running group orders are cancelled and people are told.
async function cancelRunningGroups(providerId, displayName) {
  const [groups] = await pool.query(
    "SELECT id FROM food_groups WHERE provider_id = :providerId AND status IN ('open', 'closed', 'confirmed')",
    { providerId }
  );
  for (const g of groups) {
    await pool.query("UPDATE food_groups SET status = 'cancelled' WHERE id = :id", { id: g.id });
    const [members] = await pool.query(
      "SELECT user_id FROM food_group_members WHERE group_id = :id AND status = 'joined'",
      { id: g.id }
    );
    await notifyMany(members.map((m) => m.user_id), {
      type: 'foodgroup.cancelled',
      title: 'Group order cancelled',
      message: `The group order with "${displayName}" was cancelled because the provider is no longer available.`,
      link: '/home-food',
    });
  }
  return groups.length;
}

const REVIEW_RULES = {
  approve: { from: ['pending'], to: 'approved', title: 'Application approved', message: 'You are now an approved home food provider. Add your items and students can create group orders.' },
  reject: { from: ['pending'], to: 'rejected', title: 'Application not approved', message: 'Your home food application was not approved. You can read the note and apply again.' },
  suspend: { from: ['approved'], to: 'suspended', title: 'Provider account suspended', message: 'Your home food provider account has been suspended. Please contact the coordinator.' },
  reinstate: { from: ['suspended'], to: 'approved', title: 'Provider account restored', message: 'Your home food provider account is active again.' },
};

async function review(user, providerId, { action, note }) {
  const provider = await getById(providerId);
  const rule = REVIEW_RULES[action];
  if (!rule.from.includes(provider.status)) {
    throw new HttpError(409, `A ${provider.status} provider cannot be changed with "${action}".`);
  }
  await pool.query(
    `UPDATE home_food_providers SET status = :status, review_note = :note, reviewed_by = :reviewer, reviewed_at = NOW()
     WHERE id = :id`,
    { id: providerId, status: rule.to, note: note || null, reviewer: user.id }
  );
  await logAction({
    userId: user.id, action: `homefood.provider.${action}`, targetType: 'home_food_provider', targetId: providerId,
  });
  if (action === 'suspend') await cancelRunningGroups(providerId, provider.display_name);
  await notify(provider.user_id, { type: `homefood.provider.${action}`, title: rule.title, message: rule.message, link: '/home-food/provider' });
  return toProvider(await getById(providerId));
}

module.exports = {
  apply, mine, updateMine, listApproved, listItems, addItem, updateItem, listForReview, review, findByUser,
};