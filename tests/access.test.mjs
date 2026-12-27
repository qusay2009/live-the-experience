import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { Client, adminMember, env, liveListing, listing, member, providerMember, rest, sql, uuid } from './helpers.mjs';

let admin, hostA, hostB, ana, ben, expA, bookingAna;
before(async () => {
  [admin, ana, ben] = await Promise.all([adminMember('ac-admin'), member('ana'), member('ben')]);
  [hostA, hostB] = await Promise.all([providerMember('host-a', admin), providerMember('host-b', admin)]);
  expA = await liveListing(hostA, admin);
  bookingAna = (await ana.post('/bookings', { slot_id: expA.slot, participants: 1, expected_total: 12.5, key: uuid(), reef_pledge: true })).data;
});
const rows = async (c, path) => (await rest(c, path)).json();

test('IDOR: one user cannot read or change another user’s records', async () => {
  assert.equal((await ben.post(`/bookings/${bookingAna.id}/cancel`)).status, 404);
  assert.equal((await ben.post(`/bookings/${bookingAna.id}/pay-demo`)).status, 404);
  assert.equal((await ben.post('/reviews', { booking_id: bookingAna.id, rating: 1 })).status, 404);
  assert.deepEqual(await rows(ben, `bookings?id=eq.${bookingAna.id}`), []);
  assert.deepEqual(await rows(ben, `payments?booking_id=eq.${bookingAna.id}`), []);
  assert.deepEqual(await rows(ben, `profiles?id=eq.${ana.id}`), []);
  assert.deepEqual(await rows(ben, `notifications?user_id=eq.${ana.id}`), []);
  assert.deepEqual(await rows(ben, `favorites?user_id=eq.${ana.id}`), []);
  assert.equal((await rest(ben, 'favorites', { method: 'POST', body: JSON.stringify({ user_id: ana.id, experience_id: expA.id }) })).status, 403);
});

test('a user cannot promote themselves', async () => {
  assert.equal((await rest(ben, `profiles?id=eq.${ben.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) })).status, 403);
  await ben.call('PATCH', '/me', { full_name: 'Ben Tester', role: 'admin' });
  assert.equal((await ben.get('/session')).data.user.role, 'user');
});

test('every admin endpoint refuses visitors, users and providers', async () => {
  const paths = ['overview', 'users', 'providers', 'experiences', 'bookings', 'queue/review', 'queue/image', 'queue/reef_report', 'queue/content_report', 'queue/message', 'activities', 'audit'];
  for (const p of paths) {
    assert.equal((await new Client().get(`/admin/${p}`)).status, 401, p);
    assert.equal((await ben.get(`/admin/${p}`)).status, 403, p);
    assert.equal((await hostA.get(`/admin/${p}`)).status, 403, p);
    assert.equal((await admin.get(`/admin/${p}`)).status, 200, p);
  }
  // Past the API, straight at the database functions.
  for (const [fn, args] of [['admin_overview', {}], ['admin_users', {}], ['admin_set_user', { p_id: ben.id, p_role: 'admin', p_suspended: false }], ['admin_moderate', { p_kind: 'review', p_id: uuid(), p_status: 'approved' }],
    ['admin_review_experience', { p_id: expA.id, p_status: 'archived' }], ['admin_set_booking', { p_id: bookingAna.id, p_status: 'cancelled' }], ['admin_save_setting', { p_key: 'payment_mode', p_value: 'off' }], ['admin_save_rate', { p_code: 'USD', p_units: 9, p_note: '' }], ['admin_save_activity', { p_id: null, p: {} }], ['admin_review_provider', { p_id: hostB.providerId, p_status: 'suspended' }]]) {
    const r = await rest(ben, `rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });
    assert.equal((await r.json()).message, 'FORBIDDEN', fn);
  }
  assert.deepEqual(await rows(ben, 'audit_log'), []);
  assert.deepEqual(await rows(ben, 'contact_messages'), []);
});

test('providers are isolated from each other', async () => {
  assert.equal((await hostB.call('PATCH', `/provider/experiences/${expA.id}`, listing())).status, 404);
  assert.equal((await hostB.post(`/provider/experiences/${expA.id}/archive`)).data.error, 'INVALID_STATE');
  assert.equal((await hostB.post(`/provider/bookings/${bookingAna.id}`, { status: 'cancelled' })).status, 404);
  assert.equal((await hostB.post(`/provider/experiences/${expA.id}/slots`, { starts_at: [new Date(Date.now() + 9e8).toISOString()], capacity: 3 })).status, 403);
  assert.equal((await hostB.call('DELETE', `/provider/slots/${expA.slot}`)).status, 404);
  assert.deepEqual((await hostB.get('/provider/bookings')).data.items, []);
  assert.deepEqual((await hostB.get(`/provider/bookings?ref=${bookingAna.reference}`)).data.items, [], 'a ticket code opens nothing for another host');
  assert.equal((await hostA.get(`/provider/bookings?ref=${bookingAna.reference.toLowerCase()}`)).data.items[0].id, bookingAna.id);
  assert.equal((await hostA.get('/provider/bookings?ref=%27or1=1')).status, 400);
  assert.deepEqual(await rows(hostB, `bookings?provider_id=eq.${hostA.providerId}`), []);
  assert.equal((await rest(hostB, `providers?select=contact_phone&id=eq.${hostA.providerId}`)).status, 403, 'phone column is private');
  assert.equal((await hostB.call('PATCH', '/provider', { business_name: 'Mine', description: 'Changing only my own business page.', contact_phone: '+962 3 111 1111' })).status, 200);
  assert.equal(sql(`select business_name from public.providers where id = '${hostA.providerId}'`), 'host-a Boats');
});

test('new and edited listings need admin review; reef rules are enforced', async () => {
  const { data: e } = await hostA.post('/provider/experiences', listing({ title_en: 'Needs review first' }));
  assert.equal((await new Client().get(`/experiences/${e.slug}`)).status, 404);
  assert.equal((await rest(hostA, `experiences?id=eq.${e.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'published' }) })).status, 403);
  await hostA.post(`/provider/experiences/${e.id}/submit`);
  await admin.post(`/admin/experiences/${e.id}`, { status: 'published' });
  assert.equal((await new Client().get(`/experiences/${e.slug}`)).status, 200);
  assert.equal((await hostA.call('PATCH', `/provider/experiences/${e.id}`, listing({ price_jod: 999 }))).data.status, 'pending');
  const { data: bad } = await hostA.post('/provider/experiences', listing({ reef_practices: ['mooring'] }));
  await hostA.post(`/provider/experiences/${bad.id}/submit`);
  assert.equal((await admin.post(`/admin/experiences/${bad.id}`, { status: 'published' })).data.error, 'REEF_PRACTICES_REQUIRED');
});

const jpeg = (extra = []) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, ...extra, 0xff, 0xda, 0, 4, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 0xff, 0xd9]);
const upload = (c, kind, bytes, name, extra = {}) => {
  const f = new FormData();
  f.set('kind', kind); f.set('file', new Blob([bytes], { type: 'image/jpeg' }), name);
  for (const [k, x] of Object.entries(extra)) f.set(k, x);
  return c.call('POST', '/uploads', f);
};
test('uploads: type is read from the bytes, names are random, location data is removed, photos stay private until approved', async () => {
  assert.equal((await upload(ana, 'avatar', new TextEncoder().encode('<script>alert(1)</script>'), 'x.jpg')).data.error, 'UNSUPPORTED_IMAGE');
  assert.equal((await upload(ana, 'avatar', new Uint8Array(2 * 1024 * 1024 + 10), 'big.jpg')).status, 413);
  assert.equal((await upload(new Client(), 'avatar', jpeg(), 'a.jpg')).status, 401);
  const gps = [0xff, 0xe1, 0, 8, ...new TextEncoder().encode('GPSLOC')];
  const a = await upload(ana, 'avatar', jpeg(gps), '../../evil.php.jpg');
  assert.equal(a.status, 201);
  assert.match(a.data.path, new RegExp(`^${ana.id}/[0-9a-f-]{36}\\.jpg$`));
  const own = await ana.get(`/media/avatars/${a.data.path}`);
  assert.equal(own.status, 200);
  assert.doesNotMatch(Buffer.from(own.data).toString('latin1'), /GPSLOC/);
  assert.equal((await ben.get(`/media/avatars/${a.data.path}`)).status, 404);
  assert.equal((await upload(ana, 'experience', jpeg(), 'a.jpg', { experience_id: expA.id })).status, 403, 'not a provider');
  assert.equal((await upload(hostB, 'experience', jpeg(), 'a.jpg', { experience_id: expA.id })).status, 403, 'not their listing');
  const p = await upload(hostA, 'experience', jpeg(), 'a.jpg', { experience_id: expA.id });
  assert.equal(p.data.status, 'pending');
  assert.equal((await new Client().get(`/media/experience-images/${p.data.storage_path}`)).status, 401);
  await admin.post(`/admin/queue/image/${p.data.id}`, { status: 'approved' });
  assert.equal((await new Client().get(`/media/experience-images/${p.data.storage_path}`)).status, 200);
});

test('suspending a user ends their access; suspending a provider removes their listings', async () => {
  const eve = await member('eve'), host = await providerMember('host-c', admin), e = await liveListing(host, admin);
  assert.equal((await admin.post(`/admin/users/${eve.id}`, { role: 'user', suspended: true })).status, 200);
  assert.equal((await eve.get('/session')).data.user, null);
  assert.equal((await admin.post(`/admin/users/${admin.id}`, { role: 'user', suspended: false })).data.error, 'CANNOT_EDIT_SELF');
  await admin.post(`/admin/providers/${host.providerId}`, { status: 'suspended', note: 'Test' });
  assert.equal(sql(`select status from public.experiences where id = '${e.id}'`), 'archived');
  assert.equal((await host.get('/provider/stats')).status, 403);
  assert.ok((await admin.get('/admin/audit')).data.items.some((x) => x.action === 'provider.suspended'));
});

test('gateway functions need the server secret', async () => {
  for (const [fn, args] of [['gw_hit', { p_bucket: 'x', p_key: 'y', p_limit: 1, p_window: 60 }], ['gw_login_result', { p_email: 'e', p_ip: 'i', p_ok: true }], ['gw_login_wait', { p_email: 'e', p_ip: 'i' }], ['gw_contact', { p_name: 'Bot', p_email: 'a@b.co', p_message: 'spam spam spam' }], ['gw_auth_event', { p_event: 'x', p_email: 'e', p_ip: 'i' }]])
    assert.equal((await (await rest(null, `rpc/${fn}`, { method: 'POST', body: JSON.stringify({ p_secret: 'guess', ...args }) })).json()).message, 'GATEWAY_DENIED', fn);
});

test('every public table has row level security, and anon can read only the catalogue', async () => {
  assert.equal(sql(`select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`), '0');
  for (const t of ['profiles', 'bookings', 'payments', 'favorites', 'notifications', 'reef_reports', 'content_reports', 'contact_messages', 'audit_log', 'reef_pledges', 'environmental_participants'])
    assert.equal((await rest(null, `${t}?select=*`)).status, 401, t);
  assert.equal((await rest(null, 'reviews?select=user_id')).status, 401, 'reviewer ids are private');
});

test('rate limits answer 429 with Retry-After', async () => {
  const c = new Client();
  const body = { name: 'Rate Tester', email: 'rate@example.test', message: 'Testing the contact limit.' };
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push(await c.post('/contact', body));
  assert.deepEqual(codes.map((r) => r.status), [201, 201, 201, 201, 201, 429]);
  assert.equal(codes[5].headers.get('retry-after'), '3600');
});

test('errors never leak internals, and responses carry security headers', async () => {
  const r = await new Client().get('/nope');
  assert.deepEqual(r.data, { error: 'NOT_FOUND' });
  assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  const { handleApi } = await import('../server/app.js');
  const down = await handleApi(new Request('http://localhost:8788/api/home'), { ...env, SUPABASE_URL: 'http://127.0.0.1:1' });
  assert.deepEqual(await down.json(), { error: 'UPSTREAM_UNAVAILABLE' });
  const off = await handleApi(new Request('http://localhost:8788/api/home'), {});
  assert.deepEqual(await off.json(), { error: 'NOT_CONFIGURED' });
});
