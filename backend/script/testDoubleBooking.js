// Usage (backend server must be running in another terminal):
//   node scripts/testDoubleBooking.js
//
// Fires many booking requests at the SAME moment and checks that the
// system never gives one slot to two people.
const { pool, call, login, createTestUser, cleanup, serverIsUp } = require('./_testHelpers');
const { nowInPakistan, addDays } = require('../src/utils/time');

const RACERS = 8;
let failures = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures += 1;
}

async function freeSlots(cookie, facilityId, date) {
  const res = await call('GET', `/reservations/availability?facilityId=${facilityId}&date=${date}`, { cookie });
  return res.data.slots.filter((s) => s.status === 'free').map((s) => s.hour);
}

async function main() {
  if (!(await serverIsUp())) {
    console.log('The backend server is not running. Start it with "npm run dev" in another terminal.');
    return;
  }
  await cleanup();

  const racers = [];
  for (let i = 1; i <= RACERS; i += 1) racers.push(await createTestUser('student', `race${i}`));
  const twice = await createTestUser('student', 'twice');
  const limitUser = await createTestUser('student', 'limit');

  const cookies = [];
  for (const u of racers) cookies.push(await login(u.email));
  const twiceCookie = await login(twice.email);
  const limitCookie = await login(limitUser.email);

  const date = addDays(nowInPakistan().date, 1); // tomorrow, always inside the booking window
  const facilities = (await call('GET', '/facilities?type=sports', { cookie: cookies[0] })).data.facilities;
  if (facilities.length < 3) {
    console.log('Need at least 3 sports facilities for this test.');
    await cleanup();
    return;
  }
  const f1 = facilities[0];
  const hours = await freeSlots(cookies[0], f1.id, date);
  if (hours.length < 2) {
    console.log(`No free slots for ${f1.name} on ${date}. Try again on another day.`);
    await cleanup();
    return;
  }

  console.log(`Facility: ${f1.name}, date: ${date}\n`);

  // Test A: 8 different students, same slot, same moment.
  const hourA = hours[0];
  const resultsA = await Promise.all(
    cookies.map((c) => call('POST', '/reservations', { cookie: c, body: { facilityId: f1.id, date, hour: hourA } }))
  );
  const okA = resultsA.filter((r) => r.status === 201).length;
  const conflictA = resultsA.filter((r) => r.status === 409).length;
  const [rowsA] = await pool.query(
    `SELECT COUNT(*) AS total FROM reservations
     WHERE facility_id = :f AND slot_date = :d AND slot_hour = :h AND status = 'confirmed'`,
    { f: f1.id, d: date, h: hourA }
  );
  check('A: 8 students book the same slot at once: exactly one wins', okA === 1 && conflictA === RACERS - 1,
    `${okA} booked, ${conflictA} refused`);
  check('A: the database holds exactly one booking for that slot', rowsA[0].total === 1, `${rowsA[0].total} row(s)`);

  // Test B: one student double-clicks (3 identical requests at once).
  const hourB = hours[1];
  const resultsB = await Promise.all(
    [1, 2, 3].map(() => call('POST', '/reservations', { cookie: twiceCookie, body: { facilityId: f1.id, date, hour: hourB } }))
  );
  const okB = resultsB.filter((r) => r.status === 201).length;
  check('B: one student sends the same booking 3 times at once: only one is created', okB === 1, `${okB} created`);

  // Test C: the daily limit cannot be beaten by booking different facilities at once.
  const limit = (await call('GET', '/settings/booking-rules', { cookie: limitCookie })).data.rules.maxPerDay.sports;
  const targets = facilities.slice(1, 1 + limit + 1); // one more facility than the limit allows
  if (targets.length <= limit) {
    console.log(`SKIP  C: needs ${limit + 2} sports facilities, only ${facilities.length} found`);
  } else {
    await Promise.all(
      targets.map((f) => call('POST', '/reservations', { cookie: limitCookie, body: { facilityId: f.id, date, hour: hours[0] } }))
    );
    const [rowsC] = await pool.query(
      "SELECT COUNT(*) AS total FROM reservations WHERE user_id = :id AND slot_date = :d AND status = 'confirmed'",
      { id: limitUser.id, d: date }
    );
    check(`C: daily limit (${limit}) holds when booking several facilities at once`, rowsC[0].total <= limit,
      `${rowsC[0].total} booked`);
  }

  await cleanup();
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
}

main()
  .catch(async (err) => {
    console.error('Test crashed:', err.message);
    failures += 1;
    try { await cleanup(); } catch { /* ignore */ }
  })
  .finally(async () => {
    await pool.end();
    process.exitCode = failures === 0 ? 0 : 1;
  });