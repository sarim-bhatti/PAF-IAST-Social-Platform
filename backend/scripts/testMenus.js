// Usage (backend server must be running in another terminal):
//   node scripts/testMenus.js
//
// Checks the menu API: who may do what, input validation, the day filter for
// the mess, and that switched-off outlets are hidden from students.
// Temporary test users and outlets (names start with "T8 ") are removed at the end.
const { pool, call, login, createTestUser, cleanup, serverIsUp } = require('./_testHelpers');
const { nowInPakistan, addDays } = require('../src/utils/time');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures += 1;
}

function isoWeekday(dateStr) {
  const js = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  return js === 0 ? 7 : js;
}

async function removeTestOutlets() {
  const [rows] = await pool.query("SELECT id FROM outlets WHERE name LIKE 'T8 %'");
  if (rows.length === 0) return;
  const ids = rows.map((r) => r.id);
  await pool.query('DELETE FROM menu_items WHERE outlet_id IN (:ids)', { ids });
  await pool.query('DELETE FROM outlets WHERE id IN (:ids)', { ids });
}

async function main() {
  if (!(await serverIsUp())) {
    console.log('The backend server is not running. Start it with "npm run dev" in another terminal.');
    return;
  }
  await cleanup();
  await removeTestOutlets();

  const manager = await createTestUser('mess_manager', 'menumgr');
  const student = await createTestUser('student', 'menustudent');
  const admin = await createTestUser('admin', 'menuadmin');
  const m = await login(manager.email);
  const s = await login(student.email);
  const a = await login(admin.email);

  console.log('--- Reading menus ---');
  const list = await call('GET', '/menus/outlets', { cookie: s });
  check('A student can list the outlets', list.status === 200 && Array.isArray(list.data.outlets) && list.data.outlets.length >= 2,
    `${list.data.outlets ? list.data.outlets.length : 0} outlets`);
  check('Not logged in: menus are refused', (await call('GET', '/menus/outlets')).status === 401);

  console.log('\n--- Creating outlets ---');
  const body = { type: 'cafeteria', name: 'T8 Cafe' };
  check('A student cannot create an outlet', (await call('POST', '/menus/outlets', { cookie: s, body })).status === 403);
  check('A mess manager cannot create an outlet', (await call('POST', '/menus/outlets', { cookie: m, body })).status === 403);
  const created = await call('POST', '/menus/outlets', { cookie: a, body });
  check('An admin can create an outlet', created.status === 201, `status ${created.status}`);
  const cafeId = created.data.outlet.id;
  check('Duplicate outlet name is refused', (await call('POST', '/menus/outlets', { cookie: a, body })).status === 409);
  const messRes = await call('POST', '/menus/outlets', { cookie: a, body: { type: 'mess', name: 'T8 Mess' } });
  const messId = messRes.data.outlet.id;

  console.log('\n--- Editing outlets ---');
  const patch = (id, cookie, b) => call('PATCH', `/menus/outlets/${id}`, { cookie, body: b });
  check('Delivery link with http:// is refused', (await patch(cafeId, m, { deliveryUrl: 'http://insecure.example' })).status === 400);
  check('Delivery link with javascript: is refused', (await patch(cafeId, m, { deliveryUrl: 'javascript:alert(1)' })).status === 400);
  check('A manager can set an https link and timings',
    (await patch(cafeId, m, { deliveryUrl: 'https://example.com/order', timings: '9am - 9pm' })).status === 200);
  check('A student cannot edit an outlet', (await patch(cafeId, s, { timings: 'x' })).status === 403);
  check('A manager cannot rename an outlet', (await patch(cafeId, m, { name: 'T8 Renamed' })).status === 403);
  check('A manager cannot switch an outlet off', (await patch(cafeId, m, { isActive: false })).status === 403);
  check('An admin can rename an outlet', (await patch(cafeId, a, { name: 'T8 Cafe Renamed' })).status === 200);

  console.log('\n--- Cafeteria items ---');
  const addItem = (outletId, cookie, b) => call('POST', `/menus/outlets/${outletId}/items`, { cookie, body: b });
  const item = await addItem(cafeId, m, { category: 'Snacks', name: 'T8 Item', price: 150 });
  check('A manager can add a cafeteria item', item.status === 201, `status ${item.status}`);
  const itemId = item.data.item.id;
  check('A student cannot add an item', (await addItem(cafeId, s, { category: 'Snacks', name: 'x' })).status === 403);
  check('A cafeteria item with a meal is refused', (await addItem(cafeId, m, { category: 'Snacks', name: 'x', meal: 'lunch' })).status === 400);
  check('A negative price is refused', (await addItem(cafeId, m, { category: 'Snacks', name: 'x', price: -5 })).status === 400);
  check('A decimal price is refused', (await addItem(cafeId, m, { category: 'Snacks', name: 'x', price: 10.5 })).status === 400);

  const outletAfter = await call('GET', `/menus/outlets/${cafeId}`, { cookie: s });
  check('"Last updated" is set after an item is added', Boolean(outletAfter.data.outlet.menuUpdatedAt));

  check('A student cannot edit an item', (await call('PATCH', `/menus/items/${itemId}`, { cookie: s, body: { price: 1 } })).status === 403);
  check('A manager can change a price',
    (await call('PATCH', `/menus/items/${itemId}`, { cookie: m, body: { price: 200 } })).data.item.price === 200);
  await call('PATCH', `/menus/items/${itemId}`, { cookie: m, body: { isAvailable: false } });
  const studentItems = await call('GET', `/menus/outlets/${cafeId}/items`, { cookie: s });
  const seen = studentItems.data.items.find((i) => i.id === itemId);
  check('A switched-off item is still listed but marked not available', Boolean(seen) && seen.isAvailable === false);

  console.log('\n--- Mess items and the day filter ---');
  check('A mess item without a meal is refused', (await addItem(messId, m, { category: 'Rice', name: 'x' })).status === 400);
  const day1 = addDays(nowInPakistan().date, 1);
  const day2 = addDays(day1, 1);
  const dinner = await addItem(messId, m, { category: 'Rice', name: 'T8 Biryani', meal: 'lunch', dayOfWeek: isoWeekday(day1) });
  check('A manager can add a mess item for one day and meal', dinner.status === 201, `status ${dinner.status}`);
  const names = async (date) =>
    (await call('GET', `/menus/outlets/${messId}/items?date=${date}`, { cookie: s })).data.items.map((i) => i.name);
  check('The item shows on its own weekday', (await names(day1)).includes('T8 Biryani'));
  check('The item does not show on another weekday', !(await names(day2)).includes('T8 Biryani'));
  check('An impossible date is refused',
    (await call('GET', `/menus/outlets/${messId}/items?date=2026-13-45`, { cookie: s })).status === 400);

  console.log('\n--- Switched-off outlets ---');
  await patch(cafeId, a, { isActive: false });
  const afterOff = await call('GET', '/menus/outlets', { cookie: s });
  check('A student no longer sees a switched-off outlet', !afterOff.data.outlets.some((o) => o.id === cafeId));
  check('A student cannot open its menu', (await call('GET', `/menus/outlets/${cafeId}/items`, { cookie: s })).status === 404);
  const mgrAll = await call('GET', '/menus/outlets?all=1', { cookie: m });
  check('A manager still sees it with ?all=1', mgrAll.data.outlets.some((o) => o.id === cafeId));
  const studentAll = await call('GET', '/menus/outlets?all=1', { cookie: s });
  check('A student cannot use ?all=1 to see it', !studentAll.data.outlets.some((o) => o.id === cafeId));

  const audit = await call('GET', '/audit?area=menu', { cookie: a });
  check('Menu changes appear in the audit log', audit.status === 200 && audit.data.entries.some((e) => e.action === 'menu.item_create'));

  await cleanup();
  await removeTestOutlets();
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
}

main()
  .catch(async (err) => {
    console.error('Test crashed:', err.message);
    failures += 1;
    try { await cleanup(); await removeTestOutlets(); } catch { /* ignore */ }
  })
  .finally(async () => {
    await pool.end();
    process.exitCode = failures === 0 ? 0 : 1;
  });