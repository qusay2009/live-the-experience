import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { env, member, sql } from './helpers.mjs';
import { readVars } from '../scripts/lib-local.mjs';

const secret = readVars('supabase/functions/.env').PAYMENT_WEBHOOK_SECRET;
const url = `${env.SUPABASE_URL}/functions/v1/payment-webhook`;
async function send(event, { key = secret, at = Math.floor(Date.now() / 1000) } = {}) {
  const raw = JSON.stringify(event);
  const r = await fetch(url, { method: 'POST', body: raw, headers: { 'x-lte-timestamp': String(at), 'x-lte-signature': createHmac('sha256', key).update(`${at}.${raw}`).digest('hex') } });
  return r.status;
}

test('payment webhook: only a signed, fresh, exact event changes a booking', async () => {
  assert.ok(secret, 'run npm run setup:local, then restart the stack');
  const c = await member('payer');
  const { data: slots } = await c.get('/experiences/coral-reef-dive/slots');
  const slot = slots.find((s) => s.seats_left > 3), { data: e } = await c.get('/experiences/coral-reef-dive');
  const booked = await c.post('/bookings', { slot_id: slot.id, participants: 1, expected_total: Number(e.price_jod), key: randomUUID(), reef_pledge: true });
  assert.ok([200, 201].includes(booked.status), JSON.stringify(booked.data));
  const ref = booked.data.reference, status = () => sql(`select p.status from public.payments p join public.bookings b on b.id = p.booking_id where b.reference = '${ref}'`);
  const event = { event_id: randomUUID(), booking_reference: ref, status: 'paid', amount_jod: Number(e.price_jod), external_ref: 'test-1', gateway: 'test' };

  assert.equal(await send(event, { key: 'x'.repeat(64) }), 401, 'wrong signature');
  assert.equal(await send(event, { at: Math.floor(Date.now() / 1000) - 3600 }), 401, 'old message');
  assert.equal(await send({ ...event, event_id: randomUUID(), amount_jod: 1 }), 422, 'wrong amount');
  assert.equal(await status(), 'unpaid');
  assert.equal(await send(event), 200);
  assert.equal(await status(), 'paid');
  await send({ ...event, status: 'failed' }); // the same event id again
  assert.equal(await status(), 'paid', 'a repeated event is ignored');
});
