// Usage (backend server must be running in another terminal):
//   node scripts/testFood.js
//
// Checks provider approval, group rules (size, cutoff, one open group), privacy (no names for
// members), who may see orders, status changes and notifications. Temporary users are removed.
const { pool, call, login, createTestUser, cleanup, serverIsUp } = require('./_testHelpers');
const { nowInPakistan, addDays } = require('../src/utils/time');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures += 1;
}

async function ids(sql, params) {
  const [rows] = await pool.query(sql, params);
  return rows.map((r) => r.id);
}

async function fullCleanup() {
  const userIds = await ids("SELECT id FROM users WHERE email LIKE 't8\\_%@example.invalid'");
  if (userIds.length > 0) {
    const provIds = await ids('SELECT id FROM food_providers WHERE user_id IN (:userIds)', { userIds });
    let groupIds = await ids('SELECT id FROM food_groups WHERE organiser_id IN (:userIds)', { userIds });
    if (provIds.length > 0) groupIds = groupIds.concat(await ids('SELECT id FROM food_groups WHERE provider_id IN (:provIds)', { provIds }));
    if (groupIds.length > 0) {
      await pool.query('DELETE FROM food_order_lines WHERE group_id IN (:groupIds)', { groupIds });
      await pool.query('DELETE FROM food_group_members WHERE group_id IN (:groupIds)', { groupIds });
      await pool.query('DELETE FROM food_groups WHERE id IN (:groupIds)', { groupIds });
    }
    await pool.query('DELETE FROM food_order_lines WHERE user_id IN (:userIds)', { userIds });
    await pool.query('DELETE FROM food_group_members WHERE user_id IN (:userIds)', { userIds });
    if (provIds.length > 0) await pool.query('DELETE FROM food_items WHERE provider_id IN (:provIds)', { provIds });
    await pool.query('DELETE FROM food_providers WHERE user_id IN (:userIds)', { userIds });
  }
  await cleanup();
}

async function main() {
  if (!(await serverIsUp())) {
    console.log('The backend server is not running. Start it with "npm run dev" in another terminal.');
    return;
  }
  await fullCleanup();

  try {
    const cutoff = `${addDays(nowInPakistan().date, 1)}T12:00`;
    const past = `${addDays(nowInPakistan().date, -1)}T12:00`;

    const unv = await createTestUser('student', 'foodunv', { verified: false, status: 'pending' });
    const prov = await createTestUser('student', 'foodprov');
    const coord = await createTestUser('home_food_coordinator', 'foodcoord');
    const org = await createTestUser('student', 'foodorg');
    const m1 = await createTestUser('student', 'foodm1');
    const m2 = await createTestUser('student', 'foodm2');
    const [uC, pC, cC, oC, aC, bC] = await Promise.all([unv, prov, coord, org, m1, m2].map((u) => login(u.email)));

    console.log('--- Provider approval ---');
    const body = { displayName: 'T8 Kitchen', description: 'Home cooked food', pickupPoint: 'Hostel gate' };
    check('An unverified student cannot apply', (await call('PUT', '/food/provider/me', { cookie: uC, body })).status === 403);
    const apply = await call('PUT', '/food/provider/me', { cookie: pC, body });
    check('A verified student can apply (pending)', apply.status === 200 && apply.data.provider.status === 'pending');
    const providerId = apply.data.provider.id;
    check('A pending provider cannot add items', (await call('POST', '/food/provider/items', { cookie: pC, body: { name: 'Biryani', price: 250 } })).status === 403);
    check('A student cannot see the applications', (await call('GET', '/food/admin/providers', { cookie: aC })).status === 403);
    const pending = await call('GET', '/food/admin/providers?status=pending', { cookie: cC });
    check('The coordinator sees the application', pending.status === 200 && pending.data.providers.some((p) => p.id === providerId));
    check('A student cannot approve', (await call('PATCH', `/food/admin/providers/${providerId}/review`, { cookie: pC, body: { action: 'approve' } })).status === 403);
    check('The coordinator can approve', (await call('PATCH', `/food/admin/providers/${providerId}/review`, { cookie: cC, body: { action: 'approve' } })).status === 200);

    console.log('\n--- Menu ---');
    check('A bad price is refused', (await call('POST', '/food/provider/items', { cookie: pC, body: { name: 'Biryani', price: -5 } })).status === 400);
    const i1 = await call('POST', '/food/provider/items', { cookie: pC, body: { name: 'T8 Biryani', price: 250 } });
    const i2 = await call('POST', '/food/provider/items', { cookie: pC, body: { name: 'T8 Raita' } });
    check('An approved provider can add items', i1.status === 201 && i2.status === 201);
    const item1 = i1.data.item.id;
    const item2 = i2.data.item.id;
    const list = await call('GET', '/food/providers', { cookie: aC });
    check('Students see approved providers, without the owner\'s name or email',
      list.status === 200 && list.data.providers.some((p) => p.id === providerId) && !/Test foodprov|t8_foodprov|@example/.test(list.text));

    console.log('\n--- Groups ---');
    const mk = (extra) => call('POST', '/food/groups', { cookie: oC, body: { providerId, title: 'T8 lunch', pickupPoint: 'Hostel gate', cutoffAt: cutoff, maxMembers: 2, ...extra } });
    check('A cutoff in the past is refused', (await mk({ cutoffAt: past })).status === 400);
    check('A group of 7 is refused', (await mk({ maxMembers: 7 })).status === 400);
    const g = await mk({});
    check('A student can create a group', g.status === 201 && g.data.group.memberCount === 1, `status ${g.status}`);
    const gid = g.data.group.id;
    check('A second open group for the same student is refused', (await mk({})).status === 409);

    console.log('\n--- Joining ---');
    check('An item that does not exist is refused', (await call('PUT', `/food/groups/${gid}/order`, { cookie: aC, body: { lines: [{ itemId: 99999999, quantity: 1 }] } })).status === 400);
    check('Quantity 0 is refused', (await call('PUT', `/food/groups/${gid}/order`, { cookie: aC, body: { lines: [{ itemId: item1, quantity: 0 }] } })).status === 400);
    const join1 = await call('PUT', `/food/groups/${gid}/order`, { cookie: aC, body: { lines: [{ itemId: item1, quantity: 2 }] } });
    check('A student can join with an order', join1.status === 200 && join1.data.group.memberCount === 2 && join1.data.group.joined);
    check('A full group refuses the next student', (await call('PUT', `/food/groups/${gid}/order`, { cookie: bC, body: { lines: [{ itemId: item1, quantity: 1 }] } })).status === 409);
    check('The organiser cannot leave', (await call('DELETE', `/food/groups/${gid}/order`, { cookie: oC })).status === 409);
    check('A member can leave before the cutoff', (await call('DELETE', `/food/groups/${gid}/order`, { cookie: aC })).status === 200);
    const join2 = await call('PUT', `/food/groups/${gid}/order`, { cookie: bC, body: { lines: [{ itemId: item1, quantity: 1 }, { itemId: item2, quantity: 3 }] } });
    check('After someone leaves, the seat can be taken', join2.status === 200);
    const detail = await call('GET', `/food/groups/${gid}`, { cookie: bC });
    check('A member sees totals but never names or emails',
      detail.status === 200 && detail.data.group.totals.length >= 1 && !/Test food|t8_food|@example/.test(detail.text));

    console.log('\n--- Who sees the orders ---');
    check('A member cannot see the order list', (await call('GET', `/food/groups/${gid}/orders`, { cookie: bC })).status === 403);
    const byProv = await call('GET', `/food/groups/${gid}/orders`, { cookie: pC });
    check('The provider sees names and orders', byProv.status === 200 && /Test foodm2/.test(byProv.text) && byProv.data.members.length === 2);
    check('The coordinator sees the orders', (await call('GET', `/food/groups/${gid}/orders`, { cookie: cC })).status === 200);

    console.log('\n--- Status changes ---');
    check('A member cannot close the group', (await call('PATCH', `/food/groups/${gid}/status`, { cookie: bC, body: { action: 'close' } })).status === 403);
    check('The organiser can close the group', (await call('PATCH', `/food/groups/${gid}/status`, { cookie: oC, body: { action: 'close' } })).status === 200);
    check('A closed group takes no more orders', (await call('PUT', `/food/groups/${gid}/order`, { cookie: aC, body: { lines: [{ itemId: item1, quantity: 1 }] } })).status === 409);
    check('The organiser cannot confirm (only the provider)', (await call('PATCH', `/food/groups/${gid}/status`, { cookie: oC, body: { action: 'confirm' } })).status === 403);
    check('The provider can confirm', (await call('PATCH', `/food/groups/${gid}/status`, { cookie: pC, body: { action: 'confirm' } })).status === 200);
    check('The organiser cannot cancel a confirmed group', (await call('PATCH', `/food/groups/${gid}/status`, { cookie: oC, body: { action: 'cancel' } })).status === 403);
    check('The coordinator can cancel', (await call('PATCH', `/food/groups/${gid}/status`, { cookie: cC, body: { action: 'cancel' } })).status === 200);
    const notes = await call('GET', '/notifications', { cookie: bC });
    check('The members are told', /cancelled/i.test(notes.text));

    console.log('\n--- Cutoff ---');
    const g2 = await mk({ maxMembers: 6 });
    check('After cancelling, the organiser can open a new group', g2.status === 201);
    const gid2 = g2.data.group.id;
    await pool.query("UPDATE food_groups SET cutoff_at = NOW() - INTERVAL 1 DAY WHERE id = :id", { id: gid2 });
    const late = await call('PUT', `/food/groups/${gid2}/order`, { cookie: aC, body: { lines: [{ itemId: item1, quantity: 1 }] } });
    check('After the cutoff, joining is refused', late.status === 409, `status ${late.status}`);
    const mine = await call('GET', '/food/groups', { cookie: oC });
    check('The group shows as closed and stays in my history', mine.data.groups.some((x) => x.id === gid2 && x.status === 'closed'));

    const [audit] = await pool.query("SELECT COUNT(*) AS total FROM audit_logs WHERE action LIKE 'food.%'");
    check('Food actions are written to the audit log', Number(audit[0].total) >= 8, `${audit[0].total} lines`);
  } finally {
    await fullCleanup();
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
}

main()
  .catch((err) => { console.error('Test crashed:', err.message); failures += 1; })
  .finally(async () => { await pool.end(); process.exit(failures === 0 ? 0 : 1); });