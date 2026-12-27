// The host area: each host sees only their own guests, sees as little as needed, and two-step verification really holds.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { Client, PASSWORD, adminMember, liveListing, mailLink, member, providerMember, rest, sql, totp, uuid } from './helpers.mjs';

let admin, hostA, hostB, ana, exp, booking;
before(async () => {
  [admin, ana] = await Promise.all([adminMember('ho-admin'), member('ho-ana')]);
  [hostA, hostB] = await Promise.all([providerMember('ho-a', admin), providerMember('ho-b', admin)]);
  exp = await liveListing(hostA, admin);
  booking = (await ana.post('/bookings', { slot_id: exp.slot, participants: 2, expected_total: 25, key: uuid(), reef_pledge: true, phone: '+962 3 111 1111', notes: 'Window seat' })).data;
});

test('a host sees who booked: list, booking, calendar and guest list', async () => {
  const row = (await hostA.get('/provider/bookings?when=upcoming')).data.items[0];
  assert.equal(row.customer, 'ho-ana Tester'); assert.equal(row.participants, 2);
  assert.equal('phone' in row || 'notes' in row, false, 'lists carry no phone or notes');
  const one = (await hostA.get(`/provider/bookings/${booking.id}`)).data;
  assert.equal(one.phone, '+962 3 111 1111'); assert.equal(one.notes, 'Window seat'); assert.equal(one.slot_id, exp.slot);
  const from = new Date(Date.now() - 864e5).toISOString().slice(0, 10), day = (await hostA.get(`/provider/departures?from=${from}&days=7`)).data;
  assert.equal(day.find((s) => s.id === exp.slot).booked, 2);
  assert.equal((await hostA.get(`/provider/departures/${exp.slot}`)).data.guests[0].customer, 'ho-ana Tester');
});

test('another host, a customer and a visitor reach none of it', async () => {
  for (const c of [hostB, ana, new Client()]) for (const p of [`/provider/bookings/${booking.id}`, `/provider/departures/${exp.slot}`]) {
    const r = await c.get(p);
    assert.ok([401, 403, 404].includes(r.status), `${p} ${r.status}`); assert.doesNotMatch(JSON.stringify(r.data), /111 1111|ho-ana/);
  }
  assert.deepEqual((await hostB.get('/provider/bookings')).data.items, []);
  assert.deepEqual((await hostB.get(`/provider/bookings?experience=${exp.id}`)).data.items, []);
  assert.equal((await hostB.post(`/provider/bookings/${booking.id}/arrival`, { arrived: true })).status, 404);
  assert.deepEqual((await hostB.get('/provider/activity')).data.filter((x) => x.reference), []);
});

test('even with their own token, a host cannot read guests straight from the database', async () => {
  assert.deepEqual(await (await rest(hostA, `bookings?id=eq.${booking.id}`)).json(), []);
  assert.deepEqual(await (await rest(hostA, `profiles?id=eq.${ana.id}`)).json(), []);
  assert.equal((await rest(null, 'rpc/provider_booking', { method: 'POST', body: JSON.stringify({ p_id: booking.id }) })).ok, false);
});

test('opening a guest’s details is recorded, and the host can see it', async () => {
  const log = (await hostA.get('/provider/activity')).data;
  assert.ok(log.some((x) => x.action === 'host.view_guest' && x.reference === booking.reference));
});

test('contact details disappear 7 days after the experience and on cancellation', async () => {
  const view = async () => (await hostA.get(`/provider/bookings/${booking.id}`)).data;
  sql(`update public.bookings set starts_at = now() - interval '8 days' where id = '${booking.id}'`);
  const late = await view(); assert.equal(late.contact_open, false); assert.equal(late.phone, null); assert.equal(late.notes, '');
  sql(`update public.bookings set starts_at = now() + interval '3 days', status = 'cancelled' where id = '${booking.id}'`);
  assert.equal((await view()).phone, null);
  sql(`update public.bookings set status = 'confirmed' where id = '${booking.id}'`);
});

test('check-in opens near the start only, and can be undone', async () => {
  const mark = (arrived) => hostA.post(`/provider/bookings/${booking.id}/arrival`, { arrived });
  assert.equal((await mark(true)).data.error, 'CHECK_IN_CLOSED');
  sql(`update public.bookings set starts_at = now() + interval '1 hour' where id = '${booking.id}'`);
  assert.equal((await mark(true)).status, 200);
  assert.ok((await hostA.get(`/provider/bookings/${booking.id}`)).data.checked_in_at);
  assert.equal((await mark(false)).status, 200);
  assert.equal((await hostA.get(`/provider/bookings/${booking.id}`)).data.checked_in_at, null);
});

test('two-step verification: the password alone opens no guest data, through the site or around it', async () => {
  assert.equal((await hostB.post('/auth/mfa/start', { password: 'Wrong-Reef-2026!' })).status, 401);
  const { data: { secret } } = await hostB.post('/auth/mfa/start', { password: PASSWORD });
  assert.equal((await hostB.post('/auth/mfa/verify', { code: '000000' })).data.error, 'WRONG_CODE');
  assert.equal((await hostB.post('/auth/mfa/verify', { code: totp(secret) })).status, 200);
  assert.equal((await hostB.get('/provider/bookings')).status, 200);
  assert.equal((await hostB.get('/session')).data.mfa, 'on');

  const thief = new Client();
  assert.equal((await thief.post('/auth/login', { email: hostB.email, password: PASSWORD })).status, 200);
  assert.equal((await thief.get('/session')).data.mfa, 'needed');
  for (const p of ['/provider/bookings', '/provider/stats', '/provider/activity', '/provider/experiences']) assert.equal((await thief.get(p)).status, 403, p);
  assert.equal((await rest(thief, 'rpc/provider_bookings', { method: 'POST', body: '{}' })).ok, false, 'the database refuses too');
  assert.notEqual((await thief.post('/auth/mfa/start', { password: PASSWORD })).status, 200, 'cannot enrol another phone');
  assert.equal((await thief.post('/auth/mfa/off', { code: '000000' })).data.error, 'WRONG_CODE');
  assert.equal((await thief.post('/auth/password', { current: PASSWORD, password: 'Stolen-Reef-2026!' })).status, 403);

  // An emailed reset link alone is not enough either.
  await thief.post('/auth/forgot', { email: hostB.email });
  const viaMail = new Client(), token_hash = await mailLink(hostB.email, 'recovery');
  assert.deepEqual((await viaMail.post('/auth/reset', { token_hash, password: 'Stolen-Reef-2026!' })).data, { code_needed: true });
  assert.equal((await viaMail.get('/provider/bookings')).status, 403);
  assert.equal((await thief.post('/auth/reset-code', { code: '000000', password: 'Stolen-Reef-2026!' })).status, 403, 'only the emailed session may reset');
  assert.equal((await new Client().post('/auth/login', { email: hostB.email, password: PASSWORD })).status, 200, 'the password did not change');
});

test('guessing codes is stopped after a few tries', async () => {
  const c = await member('ho-guess');
  await c.post('/auth/mfa/start', { password: PASSWORD });
  const seen = [];
  for (let i = 0; i < 7; i++) seen.push((await c.post('/auth/mfa/verify', { code: String(100000 + i) })).status);
  assert.equal(seen.at(-1), 429);
});

test('an administrator with two-step verification needs the code as well', async () => {
  const { data: { secret } } = await admin.post('/auth/mfa/start', { password: PASSWORD });
  await admin.post('/auth/mfa/verify', { code: totp(secret) });
  const c = new Client(); await c.post('/auth/login', { email: admin.email, password: PASSWORD });
  assert.equal((await c.get('/admin/users')).status, 403);
  assert.deepEqual((await (await rest(c, 'bookings?limit=1')).json()), []);
  assert.equal((await c.post('/auth/mfa/verify', { code: totp(secret, 1) })).status, 200);
  assert.equal((await c.get('/admin/users')).status, 200);
});

test('copying the guest list in bulk is slowed down', async () => {
  sql(`delete from private.rate_limits where bucket = 'host-view'`);
  sql(`insert into private.rate_limits (bucket, key, window_start, hits) values ('host-view', '${hostA.id}', to_timestamp(floor(extract(epoch from now()) / 3600) * 3600), 150)`);
  assert.equal((await hostA.get(`/provider/bookings/${booking.id}`)).status, 429);
});
