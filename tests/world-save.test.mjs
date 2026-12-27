// Progress of the virtual world in the account: whose it is, what is accepted, what is refused.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fresh, record } from '../src/js/lib/world-data.js';
import { Client, member, sql } from './helpers.mjs';

test('a visitor can play without an account, and cannot write', async () => {
  const c = new Client(), r = await c.get('/world');
  assert.equal(r.status, 200); assert.deepEqual(r.data, { signed: false, save: null });
  assert.equal((await c.call('PUT', '/world', { save: fresh() })).status, 401);
});
test('progress is kept per member, and nobody sees or changes another member’s', async () => {
  const a = await member('Diver'), b = await member('Other'), s = fresh(); record(s, 'talk:omar'); record(s, 'visit:plaza'); record(s, 'visit:fort'); record(s, 'coral', { kind: 'brain' });
  assert.deepEqual((await a.get('/world')).data, { signed: true, save: null });
  assert.equal((await a.call('PUT', '/world', { save: s })).status, 200);
  const back = (await a.get('/world')).data.save; assert.equal(back.stage, 1); assert.deepEqual(back.sets.coral, ['brain']); assert.equal(back.xp, s.xp);
  assert.equal((await b.get('/world')).data.save, null, 'another member starts empty');
  assert.equal((await b.call('PUT', '/world', { save: fresh(), user_id: 'x' })).status, 200);
  assert.equal((await a.get('/world')).data.save.stage, 1, 'and writing theirs leaves mine alone');
});
test('made-up fields, wrong shapes and huge saves do not get in', async () => {
  const c = await member('Tamper'), put = (save) => c.call('PUT', '/world', { save });
  assert.equal((await put({ ...fresh(), role: 'admin', badges: ['guardian', 'king'], n: { hack: 5 }, sets: { coral: ['gold'] }, xp: 1e12 })).status, 200);
  const s = (await c.get('/world')).data.save; assert.equal(s.role, undefined); assert.deepEqual(s.badges, ['guardian']); assert.deepEqual(s.n, {}); assert.deepEqual(s.sets, {}); assert.equal(s.xp, 1e5);
  for (const bad of [null, 'x', 5, [], { v: 2 }]) assert.equal((await put(bad)).status, 400);
  assert.equal((await put({ ...fresh(), pad: 'x'.repeat(40_000) })).status, 413);
  assert.match(String(sql("select relrowsecurity from pg_class where oid = 'public.world_progress'::regclass")), /t/);
  assert.equal((await c.call('PUT', '/world', { save: fresh() }, { Origin: 'https://evil.example' })).status, 403, 'another site cannot write it');
});
