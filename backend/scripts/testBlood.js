// Usage (backend server must be running in another terminal):
//   node scripts/testBlood.js
//
// Checks the blood donor feature: consent, privacy (no names or phone in the
// directory), accept-before-contact, and opt-out. Temporary users are removed at the end.
const { pool, call, login, createTestUser, cleanup, serverIsUp } = require('./_testHelpers');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures += 1;
}

// Removes blood rows of the temporary users first (they point to the users), then the users.
async function fullCleanup() {
  const [users] = await pool.query("SELECT id FROM users WHERE email LIKE 't8\\_%@example.invalid'");
  if (users.length > 0) {
    const ids = users.map((u) => u.id);
    const [donors] = await pool.query('SELECT id FROM blood_donors WHERE user_id IN (:ids)', { ids });
    const donorIds = donors.map((d) => d.id);
    await pool.query('DELETE FROM blood_requests WHERE requester_id IN (:ids)', { ids });
    if (donorIds.length > 0) {
      await pool.query('DELETE FROM blood_requests WHERE donor_id IN (:donorIds)', { donorIds });
    }
    await pool.query('DELETE FROM blood_donors WHERE user_id IN (:ids)', { ids });
  }
  await cleanup();
}

async function main() {
  if (!(await serverIsUp())) {
    console.log('The backend server is not running. Start it with "npm run dev" in another terminal.');
    return;
  }
  await fullCleanup();

  const donor = await createTestUser('student', 'blooddonor');
  const asker = await createTestUser('student', 'bloodasker');
  const other = await createTestUser('student', 'bloodother');
  const admin = await createTestUser('admin', 'bloodadmin');
  const dC = await login(donor.email);
  const aC = await login(asker.email);
  const oC = await login(other.email);
  const adC = await login(admin.email);

  console.log('--- Donor profile ---');
  const noConsent = await call('PUT', '/blood/me', { cookie: dC, body: { bloodGroup: 'O+', phone: '0300-7654321', consent: false } });
  check('Registering without consent is refused', noConsent.status === 400, `status ${noConsent.status}`);

  const badPhone = await call('PUT', '/blood/me', { cookie: dC, body: { bloodGroup: 'O+', phone: '123', consent: true } });
  check('A bad phone number is refused', badPhone.status === 400, `status ${badPhone.status}`);

  const reg = await call('PUT', '/blood/me', { cookie: dC, body: { bloodGroup: 'O+', phone: '0300-7654321', consent: true } });
  check('A verified student can register as a donor', reg.status === 200 && reg.data.registered === true, `status ${reg.status}`);
  const donorId = reg.data.donor && reg.data.donor.id;

  console.log('\n--- Privacy of the directory ---');
  const dir = await call('GET', '/blood/donors?group=O%2B', { cookie: aC });
  check('The directory loads', dir.status === 200, `status ${dir.status}`);
  check('The directory has no names, emails or phone numbers',
    !/Test blooddonor|t8_blooddonor|03007654321|phone|fullName|email/i.test(dir.text));
  check('The donor does not see themselves in the directory',
    !(await call('GET', '/blood/donors?group=O%2B', { cookie: dC })).data.donors.some((d) => d.id === donorId));

  const unverified = await createTestUser('student', 'bloodunver', { verified: false, status: 'pending' });
  const uC = await login(unverified.email);
  const unverDir = await call('GET', '/blood/donors', { cookie: uC });
  check('An unverified student cannot open the directory', unverDir.status === 403, `status ${unverDir.status}`);

  console.log('\n--- Requests and contact ---');
  const req1 = await call('POST', '/blood/requests', { cookie: aC, body: { donorId, message: 'Need O+ please' } });
  check('A request can be sent', req1.status === 201, `status ${req1.status}`);
  const requestId = req1.data.request && req1.data.request.id;

  const dup = await call('POST', '/blood/requests', { cookie: aC, body: { donorId } });
  check('A second pending request to the same donor is refused', dup.status === 409, `status ${dup.status}`);

  const early = await call('GET', `/blood/requests/${requestId}/contact`, { cookie: aC });
  check('The phone number is NOT given before the donor accepts', early.status === 404 && !/03007654321/.test(early.text), `status ${early.status}`);

  const incoming = await call('GET', '/blood/requests/incoming', { cookie: dC });
  check('The donor sees who is asking', /Test bloodasker/.test(incoming.text));

  const stranger = await call('PATCH', `/blood/requests/${requestId}/respond`, { cookie: oC, body: { action: 'accept' } });
  check('Another student cannot answer someone else\'s request', stranger.status === 404, `status ${stranger.status}`);

  const accept = await call('PATCH', `/blood/requests/${requestId}/respond`, { cookie: dC, body: { action: 'accept' } });
  check('The donor can accept', accept.status === 200, `status ${accept.status}`);

  const contact = await call('GET', `/blood/requests/${requestId}/contact`, { cookie: aC });
  check('After accepting, the requester gets the phone number', contact.status === 200 && contact.data.phone === '03007654321', `status ${contact.status}`);

  const thirdParty = await call('GET', `/blood/requests/${requestId}/contact`, { cookie: oC });
  check('Nobody else can get the phone number', thirdParty.status === 404 && !/03007654321/.test(thirdParty.text), `status ${thirdParty.status}`);

  const [audit] = await pool.query("SELECT COUNT(*) AS total FROM audit_logs WHERE action = 'blood.contact_view' AND user_id = :id", { id: asker.id });
  check('Seeing the phone number is written in the audit log', audit[0].total >= 1, `${audit[0].total} entry`);

  const notes = await call('GET', '/notifications', { cookie: dC });
  check('The donor got a notification', /New blood request/.test(notes.text));

  console.log('\n--- Admin and opt-out ---');
  const adminList = await call('GET', '/blood/admin/donors', { cookie: adC });
  check('The admin can see donors (names), but never phone numbers',
    adminList.status === 200 && /Test blooddonor/.test(adminList.text) && !/03007654321|phone/i.test(adminList.text));
  const studentAdmin = await call('GET', '/blood/admin/donors', { cookie: aC });
  check('A student cannot open the admin donor list', studentAdmin.status === 403, `status ${studentAdmin.status}`);

  const out = await call('DELETE', '/blood/me', { cookie: dC });
  check('The donor can opt out', out.status === 200, `status ${out.status}`);
  const [row] = await pool.query('SELECT phone, status FROM blood_donors WHERE id = :id', { id: donorId });
  check('Opting out erases the phone number', row[0].phone === null && row[0].status === 'withdrawn', `phone=${row[0].phone}`);
  const gone = await call('GET', `/blood/requests/${requestId}/contact`, { cookie: aC });
  check('After opt-out the number can no longer be fetched', gone.status === 410, `status ${gone.status}`);

  await fullCleanup();
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
}

main()
  .catch(async (err) => {
    console.error('Test crashed:', err.message);
    failures += 1;
    try { await fullCleanup(); } catch { /* ignore */ }
  })
  .finally(async () => {
    await pool.end();
    process.exitCode = failures === 0 ? 0 : 1;
  });