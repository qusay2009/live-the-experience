import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BADGES, fresh, further, have, level, lose, PEOPLE, progress, read, record, SETS, STAGES, stageOf, taskNow } from '../src/js/lib/world-data.js';
import { STORIES, CORAL_KEYS } from '../src/js/lib/game-data.js';

const finish = (s) => { const id = stageOf(s).id; for (const k of stageOf(s).tasks) { let i = 0; while (stageOf(s)?.id === id && have(s, k.key) < k.need) record(s, k.key, { kind: SETS[k.key]?.[i++] }); } };
test('the eight stages follow the order of the brief, each with a goal, tasks, points and a reward', () => {
  assert.deepEqual(STAGES.map((s) => s.title[0]), ['اكتشف العقبة', 'تعلّم أساسيات الغوص', 'نظّف البيئة البحرية', 'تعرّف على حياة الصيادين', 'جرّب الصيد المحلي', 'تعلّم قيادة القوارب', 'استكشف البحر بالقارب', 'أكمل التحديات البيئية']);
  for (const s of STAGES) { assert.ok(s.goal[0] && s.goal[1] && s.xp > 0 && s.reward[0] && s.tasks.length >= 3); for (const k of s.tasks) assert.ok(k.need > 0 && k.text[0] && k.text[1] && k.go); }
});
test('playing through every stage unlocks boats, the wreck and badges one after the other', () => {
  const s = fresh(); assert.deepEqual(s.boats, []); assert.equal(progress(s), 0);
  const boats = []; for (let i = 0; i < 8; i++) { assert.equal(s.stage, i); boats.push([...s.boats]); finish(s); assert.equal(s.stage, i + 1); }
  assert.deepEqual(boats[4], []); assert.deepEqual(boats[5].sort(), ['fishing', 'tourist']); assert.ok(boats[6].includes('speed') && !boats[6].includes('yacht')); assert.ok(boats[7].includes('yacht'));
  assert.equal(stageOf(s), null); assert.equal(taskNow(s), null); assert.equal(progress(s), 1); for (const b of ['protector', 'heritage', 'captain', 'guardian']) assert.ok(s.badges.includes(b)); assert.ok(s.areas.includes('wreck')); assert.equal(level(s).title[0], 'حارس المرجان');
});
test('one event gives points once per kind and reports finished tasks and stages', () => {
  const s = fresh(); assert.equal(record(s, 'coral', { kind: 'brain' }).points, 8); assert.equal(record(s, 'coral', { kind: 'brain' }).fresh, false); assert.equal(record(s, 'coral', { kind: 'nothing' }).fresh, false); assert.equal(have(s, 'coral'), 1);
  record(s, 'visit:plaza'); record(s, 'visit:fort'); const r = record(s, 'talk:omar'); assert.equal(r.tasks.length, 1); assert.equal(r.stages[0].id, 'discover'); assert.ok(s.wear.includes('hat')); assert.equal(s.xp, 68);
});
test('work done early counts when its stage comes', () => { const s = fresh(); record(s, 'litter:sea', { n: 9 }); assert.equal(s.stage, 0); finish(s); finish(s); assert.equal(stageOf(s).id, 'cleanup'); assert.equal(taskNow(s).key, 'litter:beach'); });
test('harming the reef costs points but never below zero', () => { const s = fresh(); assert.equal(lose(s, 'touch'), 0); record(s, 'plant'); assert.equal(lose(s, 'touch'), 4); assert.equal(s.xp, 11); });
test('broken or invented saves are cleaned', () => {
  for (const bad of ['', 'x', '[]', 'null', '{"v":2}', null, 7]) assert.deepEqual(read(bad), fresh());
  const s = read(JSON.stringify({ v: 1, stage: 99, xp: -5, n: { binned: 1e99, 'talk:omar': '7', hack: 5, __proto__: { a: 1 } }, sets: { coral: ['brain', 'x', 'brain'] }, badges: ['protector', 'zzz'], who: '<b>', on: ['hat', 'crown'], wear: [] }));
  assert.equal(s.stage, 8); assert.equal(s.xp, 0); assert.deepEqual(s.n, { binned: 1e6 }); assert.deepEqual(s.sets.coral, ['brain']); assert.ok(!s.badges.includes('zzz')); assert.equal(s.who, 'visitor'); assert.deepEqual(read(JSON.stringify(s)), s);
});
test('of two saves the further one wins', () => { const a = fresh(), b = fresh(); b.xp = 5; assert.equal(further(a, b), b); a.stage = 1; assert.equal(further(a, b), a); });
test('stories and corals match the shared game data, and every person speaks both languages', () => {
  assert.deepEqual(SETS.story, STORIES.map((x) => x.id)); assert.deepEqual(SETS.coral, CORAL_KEYS); for (const p of Object.values(PEOPLE)) for (const line of [p.name, p.job, ...p.hello, ...p.tips]) assert.ok(line[0] && line[1]); for (const b of Object.values(BADGES)) assert.ok(b.name[0] && b.how[1]);
});
