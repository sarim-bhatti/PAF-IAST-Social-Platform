// Usage (backend server must be running in another terminal):
//   node scripts/testHomeFood.js
//
// Checks the home food group orders: who may do what, the privacy rules
// (students see counts only), capacity and the "last place" race, the cutoff,
// the status changes and the notifications. Temporary users (t8_...) are removed at the end.
const { pool, call, login, createTestUser, cleanup, serverIsUp } = require('./_testHelpers');
const { nowInPakistan, addDays } = require('../src/utils/time');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
  if (!ok) failures += 1;
}

// Removes the home food rows of the temporary users, before the shared cleanup deletes the users.
async function removeHomeFoodData() {
  const [users] = await pool.query("SELECT id FROM users WHERE email LIKE 't8\\_%@example.invalid'");
  if (users.length === 0) return;
  const ids = users.map((u) => u.id);
  const [provs] = await pool.query('SELECT id FROM home_food_providers WHERE user_id IN (:ids)', { ids });
  const provIds = provs.length ? provs.map((p) => p.id) : [0];
  const [groups] = await pool.query(
    'SELECT id FROM food_groups WHERE organiser_id IN (:ids) OR provider_id IN (:provIds)',
    { ids, provIds }
  );
  const groupIds = groups.length ? groups.map((g) => g.id) : [0];
  await pool.query('DELETE FROM food_group_lines WHERE member_id IN (SELECT id FROM food_group_members WHERE group_id IN (:groupIds) OR user_id IN (:ids))', { groupIds, ids });
  await pool.query('DELETE FROM food_group_members WHERE group_id IN (:groupIds) OR user_id IN (:ids)', { groupIds, ids });
  await pool.query('DELETE FROM food_groups WHERE id IN (:groupIds)', { groupIds });
  await pool.query('DELETE FROM home_food_items WHERE provider_id IN (:provIds)', { provIds });
  await pool.query('DELETE FROM home_food_providers WHERE id IN (:provIds)', { provIds });
}

async function main() {
  if (!(await serverIsUp())) {
    console.log('The backend server is not running. Start it with "npm run dev" in another terminal.');
    return;
  }
  await removeHomeFoodData();
  await cleanup();

  const now = nowInPakistan();
  const tomorrow = `${addDays(now.date, 1)}T12:00`;
  const yesterday = `${addDays(now.date, -1)}T12:00`;
  const tooFar = `${addDays(now.date, 10)}T12:00`;

  try {
    const users = {
      org: await createTestUser('student', 'hforg'),
      s2: await createTestUser('student', 'hfs2'),
      s3: await createTestUser('student', 'hfs3'),
      s4: await createTestUser('student', 'hfs4'),
      s5: await createTestUser('student', 'hfs5'),
      unv: await createTestUser('student', 'hfunv', { verified: false }),
      prov: await createTestUser('student', 'hfprov'),
      prov2: await createTestUser('student', 'hfprov2'),
      coord: await createTestUser('home_food_coordinator', 'hfcoord'),
    };
    const c = {};
    for (const [key, u] of Object.entries(users)) c[key] = await login(u.email);

    const H = '/home-food';
    const req = (method, path, cookie, body) => call(method, `${H}${path}`, { cookie, body });

    console.log('--- Access ---');
    check('Not logged in: refused', (await call('GET', `${H}/groups`)).status === 401);
    const application = { displayName: 'T8 Kitchen', description: 'Home cooked biryani and karahi, no nuts used.', pickupPoint: 'Hostel gate' };
    check('An unverified user cannot apply as provider', (await req('POST', '/providers/apply', c.unv, application)).status === 403);
    check('A bad application is refused', (await req('POST', '/providers/apply', c.s2, { displayName: 'x', description: 'short', pickupPoint: '' })).status === 400);

    console.log('\n--- Provider application and review ---');
    const applied = await req('POST', '/providers/apply', c.prov, application);
    check('A verified user can apply', applied.status === 201, `status ${applied.status}`);
    const providerId = applied.data.provider.id;
    check('Applying twice is refused', (await req('POST', '/providers/apply', c.prov, application)).status === 409);
    const listBefore = await req('GET', '/providers', c.org);
    check('A pending provider is hidden from students', !listBefore.data.providers.some((p) => p.id === providerId));
    check('A student cannot review a provider', (await req('PATCH', `/providers/${providerId}/review`, c.org, { action: 'approve' })).status === 403);
    check('A student cannot see the review list', (await req('GET', '/providers/manage', c.org)).status === 403);
    const review = await req('GET', '/providers/manage?status=pending', c.coord);
    const applicant = review.data.providers && review.data.providers.find((p) => p.id === providerId);
    check('The coordinator sees the applicant name', Boolean(applicant) && applicant.applicant.fullName === 'Test hfprov');
    check('The coordinator approves', (await req('PATCH', `/providers/${providerId}/review`, c.coord, { action: 'approve' })).status === 200);
    check('Approving again is refused', (await req('PATCH', `/providers/${providerId}/review`, c.coord, { action: 'approve' })).status === 409);
    const listAfter = await req('GET', '/providers', c.org);
    check('An approved provider is visible to students', listAfter.data.providers.some((p) => p.id === providerId));
    check('Students never see the provider\'s email', !listAfter.text.includes('t8_hfprov'));

    // A second provider, to test "item of another provider".
    const app2 = await req('POST', '/providers/apply', c.prov2, { ...application, displayName: 'T8 Other Kitchen' });
    const provider2Id = app2.data.provider.id;
    await req('PATCH', `/providers/${provider2Id}/review`, c.coord, { action: 'approve' });
    const otherItem = (await req('POST', '/items', c.prov2, { name: 'T8 Other dish', price: 100 })).data.item;

    console.log('\n--- Items ---');
    check('A student without a provider profile cannot add items', (await req('POST', '/items', c.org, { name: 'x dish' })).status === 403);
    const itemA = (await req('POST', '/items', c.prov, { name: 'T8 Biryani', description: 'Rice, chicken, spices', price: 300 })).data.item;
    const itemB = (await req('POST', '/items', c.prov, { name: 'T8 Karahi', price: 500 })).data.item;
    const itemC = (await req('POST', '/items', c.prov, { name: 'T8 Off item', price: 200 })).data.item;
    const itemD = (await req('POST', '/items', c.prov, { name: 'T8 Free dish' })).data.item;
    check('A provider can add items', Boolean(itemA && itemB && itemC && itemD));
    check('A negative price is refused', (await req('POST', '/items', c.prov, { name: 'T8 Bad', price: -5 })).status === 400);
    check('A decimal price is refused', (await req('POST', '/items', c.prov, { name: 'T8 Bad', price: 10.5 })).status === 400);
    check('A provider can switch an item off', (await req('PATCH', `/items/${itemC.id}`, c.prov, { isAvailable: false })).status === 200);
    check('Another provider cannot change my item', (await req('PATCH', `/items/${itemA.id}`, c.prov2, { price: 1 })).status === 404);
    const studentItems = await req('GET', `/providers/${providerId}/items`, c.org);
    check('Students see only available items', studentItems.data.items.length === 3 && !studentItems.data.items.some((i) => i.id === itemC.id));
    const ownItems = await req('GET', `/providers/${providerId}/items`, c.prov);
    check('The provider sees all items', ownItems.data.items.length === 4);

    console.log('\n--- Creating a group ---');
    const base = { providerId, pickupPoint: 'Hostel gate', cutoffAt: tomorrow, items: [{ itemId: itemA.id, quantity: 1 }] };
    check('An unverified user cannot create a group', (await req('POST', '/groups', c.unv, base)).status === 403);
    check('A cutoff in the past is refused', (await req('POST', '/groups', c.org, { ...base, cutoffAt: yesterday })).status === 400);
    check('A cutoff more than 7 days away is refused', (await req('POST', '/groups', c.org, { ...base, cutoffAt: tooFar })).status === 400);
    check('More than 6 people is refused', (await req('POST', '/groups', c.org, { ...base, maxPeople: 7 })).status === 400);
    check('A group with no items is refused', (await req('POST', '/groups', c.org, { ...base, items: [] })).status === 400);
    check('Quantity 11 is refused', (await req('POST', '/groups', c.org, { ...base, items: [{ itemId: itemA.id, quantity: 11 }] })).status === 400);
    check('The same item twice is refused', (await req('POST', '/groups', c.org, { ...base, items: [{ itemId: itemA.id, quantity: 1 }, { itemId: itemA.id, quantity: 2 }] })).status === 400);
    check('An item of another provider is refused', (await req('POST', '/groups', c.org, { ...base, items: [{ itemId: otherItem.id, quantity: 1 }] })).status === 400);
    check('A switched-off item is refused', (await req('POST', '/groups', c.org, { ...base, items: [{ itemId: itemC.id, quantity: 1 }] })).status === 400);
    const g1res = await req('POST', '/groups', c.org, base);
    check('A verified student can create a group', g1res.status === 201 && g1res.data.group.status === 'open' && g1res.data.group.peopleCount === 1, `status ${g1res.status}`);
    const g1 = g1res.data.group.id;
    check('A second open group is refused', (await req('POST', '/groups', c.org, base)).status === 409);

    console.log('\n--- Joining ---');
    const j2 = await req('PUT', `/groups/${g1}/join`, c.s2, { items: [{ itemId: itemA.id, quantity: 2 }] });
    check('A student can join', j2.status === 200 && j2.data.group.peopleCount === 2, `status ${j2.status}`);
    const j2b = await req('PUT', `/groups/${g1}/join`, c.s2, { items: [{ itemId: itemB.id, quantity: 1 }] });
    check('Changing the order does not add a person', j2b.status === 200 && j2b.data.group.peopleCount === 2);
    const totals = Object.fromEntries(j2b.data.group.totals.map((t) => [t.name, t.quantity]));
    check('The totals add up', totals['T8 Biryani'] === 1 && totals['T8 Karahi'] === 1, JSON.stringify(totals));
    check('A student can join (3rd person)', (await req('PUT', `/groups/${g1}/join`, c.s3, { items: [{ itemId: itemD.id, quantity: 1 }] })).status === 200);
    check('A switched-off item is refused when joining', (await req('PUT', `/groups/${g1}/join`, c.s4, { items: [{ itemId: itemC.id, quantity: 1 }] })).status === 400);
    check('Quantity 11 is refused when joining', (await req('PUT', `/groups/${g1}/join`, c.s4, { items: [{ itemId: itemA.id, quantity: 11 }] })).status === 400);
    check('An unknown group gives 404', (await req('PUT', '/groups/99999999/join', c.s4, { items: [{ itemId: itemA.id, quantity: 1 }] })).status === 404);
    check('An unverified user cannot join', (await req('PUT', `/groups/${g1}/join`, c.unv, { items: [{ itemId: itemA.id, quantity: 1 }] })).status === 403);

    console.log('\n--- Privacy ---');
    const asStudent = await req('GET', `/groups/${g1}`, c.s2);
    check('A student sees only counts', asStudent.status === 200 && asStudent.data.group.peopleCount === 3
      && asStudent.data.group.people === undefined && asStudent.data.group.pickupNames === undefined);
    check('A student never sees names or emails', !asStudent.text.includes('hforg') && !asStudent.text.includes('hfs3') && !asStudent.text.includes('@example'));
    const asProvider = await req('GET', `/groups/${g1}`, c.prov);
    check('The provider sees pickup names and totals, not emails', asProvider.data.group.pickupNames && asProvider.data.group.pickupNames.length === 3
      && asProvider.data.group.people === undefined && !asProvider.text.includes('@example'));
    const asCoord = await req('GET', `/groups/${g1}`, c.coord);
    check('The coordinator sees full names', asCoord.data.group.people && asCoord.data.group.people.length === 3
      && asCoord.data.group.people.some((p) => p.fullName === 'Test hforg'));
    const openList = await req('GET', '/groups', c.s4);
    check('Open groups are listed', openList.data.groups.some((g) => g.id === g1));
    const mineList = await req('GET', '/groups/mine', c.s2);
    check('"My groups" lists the groups I joined', mineList.data.groups.some((g) => g.id === g1 && g.myStatus === 'joined'));

    console.log('\n--- Leaving ---');
    const left = await req('DELETE', `/groups/${g1}/join`, c.s3);
    check('A member can leave before the cutoff', left.status === 200 && left.data.group.peopleCount === 2);
    check('The organiser cannot leave', (await req('DELETE', `/groups/${g1}/join`, c.org)).status === 409);
    check('Someone who never joined cannot leave', (await req('DELETE', `/groups/${g1}/join`, c.s4)).status === 404);
    check('A person who left can join again', (await req('PUT', `/groups/${g1}/join`, c.s3, { items: [{ itemId: itemD.id, quantity: 1 }] })).status === 200);

    console.log('\n--- Capacity and the last place ---');
    const g2res = await req('POST', '/groups', c.s5, { ...base, maxPeople: 2 });
    check('A group for 2 people can be created', g2res.status === 201, `status ${g2res.status}`);
    const g2 = g2res.data.group.id;
    const race = await Promise.all([
      req('PUT', `/groups/${g2}/join`, c.s2, { items: [{ itemId: itemA.id, quantity: 1 }] }),
      req('PUT', `/groups/${g2}/join`, c.s4, { items: [{ itemId: itemA.id, quantity: 1 }] }),
    ]);
    const codes = race.map((r) => r.status).sort();
    check('Two people fight for the last place: exactly one wins', codes[0] === 200 && codes[1] === 409, codes.join(','));
    check('The group is full', (await req('GET', `/groups/${g2}`, c.s5)).data.group.peopleCount === 2);
    check('A full group refuses a new person', (await req('PUT', `/groups/${g2}/join`, c.s3, { items: [{ itemId: itemA.id, quantity: 1 }] })).status === 409);

    console.log('\n--- Status changes ---');
    check('A member cannot close the group', (await req('PATCH', `/groups/${g1}/status`, c.s2, { action: 'close' })).status === 403);
    check('A member cannot confirm', (await req('PATCH', `/groups/${g1}/status`, c.s2, { action: 'confirm' })).status === 403);
    check('The provider cannot confirm an open group', (await req('PATCH', `/groups/${g1}/status`, c.prov, { action: 'confirm' })).status === 409);
    const closed = await req('PATCH', `/groups/${g1}/status`, c.org, { action: 'close' });
    check('The organiser can close the group', closed.status === 200 && closed.data.group.status === 'closed');
    check('Nobody can join a closed group', (await req('PUT', `/groups/${g1}/join`, c.s4, { items: [{ itemId: itemA.id, quantity: 1 }] })).status === 409);
    check('Leaving a closed group is refused', (await req('DELETE', `/groups/${g1}/join`, c.s2)).status === 409);
    check('Someone outside a closed group gets 404', (await req('GET', `/groups/${g1}`, c.s4)).status === 404);
    const confirmed = await req('PATCH', `/groups/${g1}/status`, c.prov, { action: 'confirm' });
    check('The provider confirms', confirmed.status === 200 && confirmed.data.group.status === 'confirmed');
    check('Confirming twice is refused', (await req('PATCH', `/groups/${g1}/status`, c.prov, { action: 'confirm' })).status === 409);
    check('The organiser cannot cancel a confirmed group', (await req('PATCH', `/groups/${g1}/status`, c.org, { action: 'cancel' })).status === 409);
    const noteList = await req('GET', '/notifications', c.s2);
    const types = noteList.data.notifications.map((n) => n.type);
    check('Members get "closed" and "confirmed" notifications', types.includes('foodgroup.closed') && types.includes('foodgroup.confirmed'), types.join(','));
    const done = await req('PATCH', `/groups/${g1}/status`, c.prov, { action: 'complete' });
    check('The provider completes the order', done.status === 200 && done.data.group.status === 'completed');

    console.log('\n--- Cancelling and the cutoff ---');
    const g3res = await req('POST', '/groups', c.org, base);
    check('After a completed group, the organiser can start a new one', g3res.status === 201, `status ${g3res.status}`);
    const g3 = g3res.data.group.id;
    const cancelled = await req('PATCH', `/groups/${g3}/status`, c.coord, { action: 'cancel' });
    check('The coordinator can cancel a group', cancelled.status === 200 && cancelled.data.group.status === 'cancelled');
    const orgNotes = await req('GET', '/notifications', c.org);
    check('The organiser is told about the cancellation', orgNotes.data.notifications.some((n) => n.type === 'foodgroup.cancelled'));

    const g4res = await req('POST', '/groups', c.org, base);
    const g4 = g4res.data.group.id;
    await pool.query("UPDATE food_groups SET cutoff_at = '2000-01-01 00:00:00' WHERE id = :g4", { g4 });
    const auto = await req('GET', `/groups/${g4}`, c.org);
    check('A group whose cutoff passed is closed automatically', auto.status === 200 && auto.data.group.status === 'closed');
    check('Joining after the cutoff is refused', (await req('PUT', `/groups/${g4}/join`, c.s2, { items: [{ itemId: itemA.id, quantity: 1 }] })).status === 409);

    console.log('\n--- Suspending a provider ---');
    check('A student cannot suspend a provider', (await req('PATCH', `/providers/${providerId}/review`, c.org, { action: 'suspend' })).status === 403);
    const g5res = await req('POST', '/groups', c.org, base); // organiser's G4 is closed, so a new open group is allowed
    const g5 = g5res.data.group ? g5res.data.group.id : null;
    check('A suspended provider: running groups are cancelled', (await req('PATCH', `/providers/${providerId}/review`, c.coord, { action: 'suspend' })).status === 200);
    check('The open group was cancelled', g5 !== null && (await req('GET', `/groups/${g5}`, c.org)).data.group.status === 'cancelled');
    check('The group of a suspended provider was cancelled (G2)', (await req('GET', `/groups/${g2}`, c.s5)).data.group.status === 'cancelled');
    check('A suspended provider cannot add items', (await req('POST', '/items', c.prov, { name: 'T8 New dish' })).status === 403);
    check('No new group for a suspended provider', (await req('POST', '/groups', c.s4, base)).status === 404);
    check('The coordinator can restore the provider', (await req('PATCH', `/providers/${providerId}/review`, c.coord, { action: 'reinstate' })).status === 200);

    console.log('\n--- Audit log ---');
    const [audit] = await pool.query("SELECT COUNT(*) AS total FROM audit_logs WHERE action LIKE 'homefood.%'");
    check('Home food actions are written to the audit log', Number(audit[0].total) >= 10, `${audit[0].total} lines`);
  } finally {
    await removeHomeFoodData();
    await cleanup();
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
}

main()
  .catch((err) => { console.error(err); failures += 1; })
  .finally(async () => { await pool.end(); process.exit(failures === 0 ? 0 : 1); });