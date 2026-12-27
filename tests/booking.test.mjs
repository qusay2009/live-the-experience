import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { Client, adminMember, liveListing, member, providerMember, rest, sql, uuid } from './helpers.mjs';

let admin, host, guest;
before(async () => {
  [admin, guest] = await Promise.all([adminMember('bk-admin'), member('bk-guest')]);
  host = await providerMember('bk-host', admin);
});
const order = (slot, over = {}) => ({ slot_id: slot, participants: 2, expected_total: 25, key: uuid(), reef_pledge: true, ...over });

test('books, computes the price on the server and takes seats', async () => {
  const e = await liveListing(host, admin);
  const r = await guest.post('/bookings', order(e.slot, { notes: '<img src=x onerror=alert(1)>' }));
  assert.equal(r.status, 201);
  assert.equal(r.data.total_jod, 25);
  assert.match(r.data.reference, /^LTE-[0-9A-F]{10}$/);
  assert.equal((await guest.get(`/experiences/${e.slug}/slots`)).data[0].seats_left, 2);
  const mine = (await guest.get('/bookings')).data.items;
  assert.ok(mine.some((b) => b.reference === r.data.reference && b.payment.status === 'unpaid'));
  assert.equal((await host.get('/provider/bookings')).data.items[0].customer, 'bk-guest Tester');
});

test('a tampered price is refused', async () => {
  const e = await liveListing(host, admin);
  assert.equal((await guest.post('/bookings', order(e.slot, { expected_total: 0.02 }))).data.error, 'PRICE_CHANGED');
  assert.equal((await guest.post('/bookings', order(e.slot, { participants: -2, expected_total: -25 }))).status, 400);
});

test('the last seats are sold once, even when 8 people book at the same moment', async () => {
  const e = await liveListing(host, admin, {}, 4);
  const people = await Promise.all(Array.from({ length: 4 }, (_, i) => member(`crowd${i}`)));
  const results = await Promise.all([...people, ...people].map((p) => p.post('/bookings', order(e.slot))));
  assert.equal(results.filter((r) => r.status === 201).length, 2);
  assert.ok(results.filter((r) => r.status !== 201).every((r) => r.data.error === 'NOT_ENOUGH_SEATS'));
  assert.equal(sql(`select seats_booked from public.availability where id = '${e.slot}'`), '4');
});

test('double-clicking confirm makes one booking', async () => {
  const e = await liveListing(host, admin), o = order(e.slot);
  const [a, b] = await Promise.all([guest.post('/bookings', o), guest.post('/bookings', o)]);
  const again = await guest.post('/bookings', o);
  const refs = new Set([a, b, again].filter((r) => r.status === 201).map((r) => r.data.reference));
  assert.equal(refs.size, 1);
  assert.equal(sql(`select count(*) from public.bookings where availability_id = '${e.slot}'`), '1');
});

test('sea experiences need the reef promise; group limits hold; hosts cannot book themselves', async () => {
  const e = await liveListing(host, admin);
  assert.equal((await guest.post('/bookings', order(e.slot, { reef_pledge: false }))).data.error, 'REEF_PLEDGE_REQUIRED');
  assert.equal((await guest.post('/bookings', order(e.slot, { participants: 5, expected_total: 62.5 }))).data.error, 'PARTICIPANTS_RANGE');
  assert.equal((await host.post('/bookings', order(e.slot))).data.error, 'OWN_EXPERIENCE');
  assert.equal((await new Client().post('/bookings', order(e.slot))).status, 401);
});

test('cancelling frees seats, refunds the demo payment, and respects the time window', async () => {
  const e = await liveListing(host, admin);
  const { data: b } = await guest.post('/bookings', order(e.slot));
  assert.equal((await guest.post(`/bookings/${b.id}/pay-demo`)).status, 200);
  assert.equal((await guest.post(`/bookings/${b.id}/cancel`)).status, 200);
  assert.equal(sql(`select seats_booked from public.availability where id = '${e.slot}'`), '0');
  assert.equal(sql(`select status from public.payments where booking_id = '${b.id}'`), 'refunded');
  assert.equal((await guest.post(`/bookings/${b.id}/cancel`)).data.error, 'INVALID_STATE');
  const { data: late } = await guest.post('/bookings', order(e.slot));
  sql(`update public.bookings set starts_at = now() + interval '5 hours' where id = '${late.id}'`);
  assert.equal((await guest.post(`/bookings/${late.id}/cancel`)).data.error, 'TOO_LATE_TO_CANCEL');
});

test('reviews: only after a completed booking, once, moderated, and with a shortened name', async () => {
  const e = await liveListing(host, admin);
  const { data: b } = await guest.post('/bookings', order(e.slot));
  assert.equal((await guest.post('/reviews', { booking_id: b.id, rating: 5 })).data.error, 'REVIEW_NOT_ALLOWED');
  assert.equal((await host.post(`/provider/bookings/${b.id}`, { status: 'completed' })).data.error, 'INVALID_STATE', 'cannot complete before it starts');
  sql(`update public.bookings set starts_at = now() - interval '2 hours' where id = '${b.id}'`);
  assert.equal((await host.post(`/provider/bookings/${b.id}`, { status: 'completed' })).status, 200);
  const r = await guest.post('/reviews', { booking_id: b.id, rating: 4, reef_rating: 5, comment: 'Great <b>crew</b>' });
  assert.equal(r.status, 201);
  assert.equal((await guest.post('/reviews', { booking_id: b.id, rating: 1 })).data.error, 'ALREADY_REVIEWED');
  assert.equal((await new Client().get(`/experiences/${e.slug}/reviews`)).data.items.length, 0, 'hidden until approved');
  await admin.post(`/admin/queue/review/${r.data.id}`, { status: 'approved' });
  const shown = (await new Client().get(`/experiences/${e.slug}/reviews`)).data.items[0];
  assert.equal(shown.author_name, 'bk-guest T.');
  assert.equal(sql(`select rating_avg from public.experiences where id = '${e.id}'`), '4.00');
});

test('search: Arabic spelling variants, word order, filters, paging and wildcard safety', async () => {
  const c = new Client();
  const find = async (q) => (await c.get(`/experiences?${new URLSearchParams(q)}`)).data;
  assert.ok((await find({ q: 'مرجانيه غوص' })).items.some((x) => x.slug === 'coral-reef-dive'));
  assert.equal((await find({ q: '%' })).total, 0);
  const p1 = await find({ size: '5' }), p2 = await find({ size: '5', page: '2' });
  assert.equal(p1.items.length, 5);
  assert.equal(new Set([...p1.items, ...p2.items].map((x) => x.id)).size, 10);
  const cheap = await find({ max_price: '10', sort: 'price_desc' });
  assert.ok(cheap.items.length && cheap.items.every((x, i, a) => x.price_jod <= 10 && (!i || a[i - 1].price_jod >= x.price_jod)));
  assert.equal((await c.get('/experiences?sort=;drop')).status, 400);
  assert.equal((await find({ q: "' or 1=1 --" })).total, 0);
  const day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  assert.ok((await find({ date: day })).total > 0);
});

test('reef pledge, initiatives and reef reports', async () => {
  await guest.post('/pledge'); await guest.post('/pledge');
  assert.equal((await guest.get('/session')).data.pledged, true);
  const [a] = (await guest.get('/activities')).data;
  const n = (await guest.post(`/activities/${a.id}/join`, { join: true })).data.joined_count;
  assert.equal((await guest.post(`/activities/${a.id}/join`, { join: true })).data.joined_count, n, 'joining twice counts once');
  assert.equal((await guest.post(`/activities/${a.id}/join`, { join: false })).data.joined_count, n - 1);
  const r = await guest.post('/reef-reports', { type: 'litter', description: 'Fishing line around a coral head.', place: 'South Beach', seen_on: new Date().toISOString().slice(0, 10), depth_m: 6 });
  assert.equal(r.status, 201);
  await admin.post(`/admin/queue/reef_report/${r.data.id}`, { status: 'resolved', note: 'Removed by the team' });
  assert.equal((await guest.get('/reef-reports')).data[0].status, 'resolved');
  assert.ok((await guest.get('/notifications')).data.some((x) => x.type === 'reef_report_resolved'));
});

test('direct database writes to bookings and payments are impossible for a signed-in user', async () => {
  const e = await liveListing(host, admin), { data: b } = await guest.post('/bookings', order(e.slot));
  for (const [path, body] of [[`bookings?id=eq.${b.id}`, { total_jod: 1 }], [`payments?booking_id=eq.${b.id}`, { status: 'paid' }], [`availability?id=eq.${e.slot}`, { capacity: 100 }]])
    assert.equal((await rest(guest, path, { method: 'PATCH', body: JSON.stringify(body) })).status, 403, path);
  assert.equal((await rest(guest, 'rpc/apply_payment_event', { method: 'POST', body: '{}' })).ok, false);
});
