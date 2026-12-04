// Usage (backend server must be running in another terminal):
//   node scripts/testBlocks.js
//
// Checks the slot blocks: who may block, validation, that students cannot book a blocked hour,
// that bookings inside a new block are cancelled (and the student is told), and that removing
// a block frees the hours again. Temporary users (t8_...) are removed at the end.
const { pool, call, login, createTestUser, cleanup, serverIsUp } = require('./_testHelpers');
const { nowInPakistan, addDays } = require('../src/utils/time');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures += 1;
}

async function removeBlocks() {
  const [users] = await pool.query("SELECT id FROM users WHERE email LIKE 't8\\_%@example.invalid'");
  if (users.length === 0) return;
  await pool.query('DELETE FROM facility_blocks WHERE created_by IN (:ids)', { ids: users.map((u) => u.id) });
}

async function main() {
  if (!(await serverIsUp())) {
    console.log('The backend server is not running. Start it with "npm run dev" in another terminal.');
    return;
  }
  await removeBlocks();
  await cleanup();

  const today = nowInPakistan().date;
  const tomorrow = addDays(today, 1);
  const yesterday = addDays(today, -1);

  try {
    const fa = await createTestUser('facility_admin', 'blkmgr');
    const st = await createTestUser('student', 'blkstudent');
    const f = await login(fa.email);
    const s = await login(st.email);

    const facs = await call('GET', '/facilities?type=sports', { cookie: s });
    const facility = (facs.data.facilities || []).find((x) => x.openHour <= 10 && x.closeHour >= 15);
    if (!facility) {
      check('A sports facility open from 10:00 to 15:00 exists', false, 'create one first');
      return;
    }
    const fid = facility.id;
    const block = (cookie, body) => call('POST', '/blocks', { cookie, body: { facilityId: fid, date: tomorrow, startHour: 10, endHour: 12, reason: 'T8 maintenance', ...body } });
    const availability = async () => (await call('GET', `/reservations/availability?facilityId=${fid}&date=${tomorrow}`, { cookie: s })).data.slots;
    const book = (hour) => call('POST', '/reservations', { cookie: s, body: { facilityId: fid, date: tomorrow, hour } });

    console.log('--- Who may block ---');
    check('Not logged in: refused', (await call('GET', '/blocks')).status === 401);
    check('A student cannot block', (await block(s, {})).status === 403);
    check('A student cannot list blocks', (await call('GET', '/blocks', { cookie: s })).status === 403);

    console.log('\n--- Validation ---');
    check('End before start is refused', (await block(f, { startHour: 12, endHour: 10 })).status === 400);
    check('A block in the past is refused', (await block(f, { date: yesterday })).status === 400);
    check('A block outside the opening hours is refused', (await block(f, { startHour: 0, endHour: 2 })).status === 400);
    check('A short reason is refused', (await block(f, { reason: 'x' })).status === 400);
    check('An impossible date is refused', (await block(f, { date: '2026-02-31' })).status === 400);
    check('An unknown facility gives 404', (await call('POST', '/blocks', { cookie: f, body: { facilityId: 99999999, date: tomorrow, startHour: 10, endHour: 12, reason: 'T8 maintenance' } })).status === 404);

    console.log('\n--- Blocking and booking ---');
    const b1 = await block(f, {});
    check('A facility admin can block hours', b1.status === 201 && b1.data.cancelledBookings === 0, `status ${b1.status}`);
    const blockId = b1.data.block.id;
    let slots = await availability();
    const at = (h) => slots.find((x) => x.hour === h);
    check('Blocked hours look booked to students, with the reason', at(10).status === 'booked' && at(10).blocked === true
      && at(11).blocked === true && at(10).blockReason === 'T8 maintenance');
    check('The hour after the block is still free', at(12).status === 'free' && at(12).blocked === false);
    const refused = await book(10);
    check('A student cannot book a blocked hour', refused.status === 409 && /blocked/i.test(refused.data.message || ''), `status ${refused.status}`);
    check('A student can book a free hour', (await book(12)).status === 201);

    console.log('\n--- Blocking over an existing booking ---');
    const mine = await book(14);
    check('A student books 14:00', mine.status === 201);
    const bookingId = mine.data.reservation.id;
    const b2 = await block(f, { startHour: 14, endHour: 15, reason: 'T8 exam' });
    check('Blocking over a booking cancels it', b2.status === 201 && b2.data.cancelledBookings === 1, `cancelled ${b2.data.cancelledBookings}`);
    const history = await call('GET', '/reservations/mine', { cookie: s });
    const row = history.data.reservations.find((r) => r.id === bookingId);
    check('The booking is marked cancelled (kept in the history)', row && row.status === 'cancelled');
    const notes = await call('GET', '/notifications', { cookie: s });
    check('The student is told', notes.data.notifications.some((n) => n.type === 'booking.cancelled' && /exam/.test(n.message)));

    console.log('\n--- The list and removing ---');
    const list = await call('GET', `/blocks?facilityId=${fid}`, { cookie: f });
    check('The block list shows upcoming blocks', list.status === 200 && list.data.blocks.some((b) => b.id === blockId));
    check('A student cannot remove a block', (await call('DELETE', `/blocks/${blockId}`, { cookie: s })).status === 403);
    check('A facility admin can remove a block', (await call('DELETE', `/blocks/${blockId}`, { cookie: f })).status === 200);
    check('Removing an unknown block gives 404', (await call('DELETE', `/blocks/${blockId}`, { cookie: f })).status === 404);
    slots = await availability();
    check('After removing, the hours are free again', at(10).status === 'free' && at(10).blocked === false);
    check('And they can be booked again', (await book(10)).status === 201);

    const [audit] = await pool.query("SELECT COUNT(*) AS total FROM audit_logs WHERE action LIKE 'block.%'");
    check('Blocks are written to the audit log', Number(audit[0].total) >= 3, `${audit[0].total} lines`);
  } finally {
    await removeBlocks();
    await cleanup();
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
}

main()
  .catch((err) => { console.error(err); failures += 1; })
  .finally(async () => { await pool.end(); process.exit(failures === 0 ? 0 : 1); });
