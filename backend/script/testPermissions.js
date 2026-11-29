// Usage (backend server must be running in another terminal):
//   node scripts/testPermissions.js
//
// Logs in as every kind of user and checks who may open which endpoint.
// Also checks a few privacy and security basics. Temporary test users are
// created and removed automatically.
const { pool, call, login, createTestUser, cleanup, serverIsUp } = require('./_testHelpers');
const { nowInPakistan, addDays } = require('../src/utils/time');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures += 1;
}

// Columns: anonymous, unverified student, student, society rep, facility admin, admin, suspended
const WHO = ['anonymous', 'unverified', 'student', 'society_rep', 'facility_admin', 'admin', 'suspended'];
const MATRIX = [
  ['GET',   '/auth/me',                      undefined, [401, 200, 200, 200, 200, 200, 403]],
  ['GET',   '/settings/booking-rules',       undefined, [401, 200, 200, 200, 200, 200, 403]],
  ['PUT',   '/settings/booking-rules',       {},        [401, 403, 403, 403, 403, 400, 403]],
  ['GET',   '/audit',                        undefined, [401, 403, 403, 403, 403, 200, 403]],
  ['GET',   '/admin/users',                  undefined, [401, 403, 403, 403, 403, 200, 403]],
  ['PATCH', '/admin/users/999999/verify',    undefined, [401, 403, 403, 403, 403, 404, 403]],
  ['GET',   '/reservations',                 undefined, [401, 403, 403, 403, 200, 200, 403]],
  ['GET',   '/reservations/mine',            undefined, [401, 200, 200, 200, 200, 200, 403]],
  ['POST',  '/facilities',                   {},        [401, 403, 403, 403, 400, 400, 403]],
  ['POST',  '/societies',                    {},        [401, 403, 403, 403, 403, 400, 403]],
  ['GET',   '/societies/1/reps',             undefined, [401, 403, 403, 403, 403, 200, 403]],
  ['GET',   '/events',                       undefined, [401, 200, 200, 200, 200, 200, 403]],
  ['GET',   '/events/manageable-societies',  undefined, [401, 403, 403, 200, 403, 200, 403]],
  ['POST',  '/events',                       {},        [401, 403, 403, 400, 403, 400, 403]],
  ['POST',  '/events/999999/register',       undefined, [401, 403, 404, 404, 404, 404, 403]],
];

async function main() {
  if (!(await serverIsUp())) {
    console.log('The backend server is not running. Start it with "npm run dev" in another terminal.');
    return;
  }
  await cleanup();

  const users = {
    unverified: await createTestUser('student', 'unverified', { verified: false, status: 'pending' }),
    student: await createTestUser('student', 'student'),
    society_rep: await createTestUser('society_rep', 'rep'),
    facility_admin: await createTestUser('facility_admin', 'facadmin'),
    admin: await createTestUser('admin', 'admin'),
    suspended: await createTestUser('student', 'suspended', { status: 'suspended' }),
  };

  // Log in everybody except the suspended user (login itself must refuse that one).
  const cookies = { anonymous: undefined };
  for (const key of ['unverified', 'student', 'society_rep', 'facility_admin', 'admin']) {
    cookies[key] = await login(users[key].email);
  }

  console.log('--- Who may call what ---');
  // The suspended user holds a token from before the suspension.
  await pool.query("UPDATE users SET status = 'active' WHERE id = :id", { id: users.suspended.id });
  cookies.suspended = await login(users.suspended.email);
  await pool.query("UPDATE users SET status = 'suspended' WHERE id = :id", { id: users.suspended.id });

  for (const [method, path, body, expected] of MATRIX) {
    const got = [];
    for (const who of WHO) {
      const res = await call(method, path, { cookie: cookies[who], body });
      got.push(res.status);
    }
    const ok = got.every((status, i) => status === expected[i]);
    check(`${method} ${path}`, ok, ok ? '' : `expected ${expected.join(',')} got ${got.join(',')} for ${WHO.join(',')}`);
  }

  console.log('\n--- Verification rules ---');
  const tomorrow = addDays(nowInPakistan().date, 1);
  const facilities = (await call('GET', '/facilities?type=sports', { cookie: cookies.student })).data.facilities;
  const unverifiedBooking = await call('POST', '/reservations', {
    cookie: cookies.unverified, body: { facilityId: facilities[0].id, date: tomorrow, hour: 12 },
  });
  check('An unverified student cannot book', unverifiedBooking.status === 403, `status ${unverifiedBooking.status}`);

  const suspendedLogin = await call('POST', '/auth/login', { body: { email: users.suspended.email, password: users.suspended.password } });
  check('A suspended user cannot log in', suspendedLogin.status === 403, `status ${suspendedLogin.status}`);

  console.log('\n--- Privacy ---');
  const me = await call('GET', '/auth/me', { cookie: cookies.student });
  check('/auth/me never returns the password hash', !/password/i.test(me.text));

  const userList = await call('GET', '/admin/users', { cookie: cookies.admin });
  check('The admin user list never returns password hashes', !/password|\$2[aby]\$/i.test(userList.text));

  // Student A books a slot; student B must not be able to see who booked it.
  const hours = (await call('GET', `/reservations/availability?facilityId=${facilities[0].id}&date=${tomorrow}`, { cookie: cookies.student }))
    .data.slots.filter((s) => s.status === 'free');
  if (hours.length > 0) {
    await call('POST', '/reservations', { cookie: cookies.student, body: { facilityId: facilities[0].id, date: tomorrow, hour: hours[0].hour } });
    const view = await call('GET', `/reservations/availability?facilityId=${facilities[0].id}&date=${tomorrow}`, { cookie: cookies.society_rep });
    check('Availability shows "booked" but never who booked it', /booked/.test(view.text) && !/email|userName|Test student/i.test(view.text));
  } else {
    console.log('SKIP  availability privacy check (no free slot tomorrow)');
  }

  console.log('\n--- Login and security basics ---');
  const wrongPw = await call('POST', '/auth/login', { body: { email: users.student.email, password: 'WrongPass999' } });
  const noUser = await call('POST', '/auth/login', { body: { email: 'nobody_here@example.invalid', password: 'WrongPass999' } });
  check('Wrong password and unknown email give the same answer',
    wrongPw.status === 401 && noUser.status === 401 && wrongPw.data.message === noUser.data.message);

  const loginRes = await call('POST', '/auth/login', { body: { email: users.student.email, password: users.student.password } });
  const cookieHeader = loginRes.headers.getSetCookie().find((c) => c.startsWith('paf_token=')) || '';
  check('The login cookie is HttpOnly', /HttpOnly/i.test(cookieHeader));
  check('The login cookie is SameSite=Lax', /SameSite=Lax/i.test(cookieHeader));

  const health = await call('GET', '/health');
  check('The server hides its technology (no X-Powered-By)', !health.headers.get('x-powered-by'));
  check('Security headers are on (X-Content-Type-Options)', health.headers.get('x-content-type-options') === 'nosniff');

  const weak = await call('POST', '/auth/register', {
    body: { fullName: 'Weak Person', email: 't8_weak@example.invalid', registrationNo: 'B25F0999CS999', password: 'abc' },
  });
  check('A weak password is refused on register', weak.status === 400, `status ${weak.status}`);

  const injection = await call('POST', '/auth/login', { body: { email: "' OR 1=1 --", password: 'x' } });
  check('SQL-injection style text does not log anyone in', injection.status !== 200, `status ${injection.status}`);

  const brokenJson = await call('POST', '/auth/login', { raw: '{ this is not json' });
  check('Broken JSON gives a clean 400 (no crash)', brokenJson.status === 400, `status ${brokenJson.status}`);

  const fakeToken = await call('GET', '/auth/me', { cookie: 'paf_token=not.a.real.token' });
  check('A fake token is refused', fakeToken.status === 401, `status ${fakeToken.status}`);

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