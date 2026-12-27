// The rules of the Aqaba Fisher game, without any drawing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as G from '../src/js/lib/game-data.js';

const seeded = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;

test('young fish, reef cleaners and fish out of season go back to the sea', () => {
  const s = G.fresh();
  assert.equal(G.refuse({ key: 'emperor', cm: 30 }, s), 'young');
  assert.equal(G.refuse({ key: 'emperor', cm: 45 }, s), '');
  assert.equal(G.refuse({ key: 'parrot', cm: 50 }, s), 'keeper');
  s.day = 5; assert.ok(G.closed(5));
  assert.equal(G.refuse({ key: 'emperor', cm: 45 }, s), 'closed');
  assert.equal(G.refuse({ key: 'tuna', cm: 60 }, s), '');
});
test('the basket has a limit and grows with a better one', () => {
  const s = G.fresh(); s.basket = Array.from({ length: G.BASKETS[0].room }, () => ({ key: 'goat', cm: 25 }));
  assert.equal(G.refuse({ key: 'goat', cm: 25 }, s), 'full'); s.room = 1; assert.equal(G.refuse({ key: 'goat', cm: 25 }, s), '');
});
test('each kind of water gives only its own fish, in sizes that exist', () => {
  const r = seeded(7); let litter = 0, small = 0, fish = 0;
  for (const where of Object.keys(G.WHERE)) for (let i = 0; i < 600; i++) { const f = G.bite(where, r); if (f.litter) { litter++; continue; } fish++; assert.ok(G.FISH[f.key].where.includes(where)); assert.ok(f.cm >= G.FISH[f.key].cm[0] && f.cm <= G.FISH[f.key].cm[1]); if (G.isYoung(f)) small++; }
  assert.ok(litter > 90 && litter < 290); assert.ok(small / fish > 0.25 && small / fish < 0.5);
  assert.deepEqual(Object.keys(G.FISH).filter((k) => !Object.keys(G.WHERE).some((w) => G.FISH[k].where.includes(w))), []);
});
test('bigger fish are worth more', () => { for (const key of Object.keys(G.FISH)) assert.ok(G.worth({ key, cm: G.FISH[key].cm[1] }) >= G.worth({ key, cm: G.FISH[key].young })); });
test('missions pay once, and all of them can be reached', () => {
  const s = G.fresh(); s.stats.caught = 1; assert.deepEqual(G.settle(s).map((m) => m.id), ['catch']); assert.equal(s.money, 5); assert.equal(G.settle(s).length, 0);
  for (const k of Object.keys(s.stats)) s.stats[k] = 99; for (const k of Object.keys(G.FISH)) s.fish[k] = { n: 1, best: 30 }; for (const k of G.CORAL_KEYS) s.corals[k] = 1; s.stories = G.STORIES.map((x) => x.id);
  G.settle(s); assert.equal(G.mission(s), undefined);
});
test('a damaged or edited save never breaks the game', () => {
  for (const raw of [null, '', '{', '[]', '{"v":9}', '{"v":1,"money":"x","basket":[{"key":"__proto__","cm":5},{"key":"goat","cm":9999},null],"room":99,"rod":-3,"stories":7,"stats":null}']) { const s = G.read(raw); assert.ok(Number.isInteger(s.money)); assert.ok(G.BASKETS[s.room] && G.RODS[s.rod]); for (const f of s.basket) assert.ok(f.cm <= G.FISH[f.key].cm[1]); }
  const s = G.fresh(); s.money = 12; s.basket = [{ key: 'tuna', cm: 60 }]; s.stories = ['flag']; assert.deepEqual(G.read(JSON.stringify(s)), s);
});
test('every text has both languages, and every coral says how touching harms it', () => {
  const walk = (x) => { if (Array.isArray(x)) { if (x.length === 2 && x.every((y) => typeof y === 'string')) { assert.match(x[0], /[\u0600-\u06FF]/); assert.doesNotMatch(x[1], /[\u0600-\u06FF]/); } x.forEach(walk); } else if (x && typeof x === 'object') Object.values(x).forEach(walk); };
  [G.PEOPLE, G.PLACES, G.STORIES.map((s) => [s.title, s.text, s.ask[0]]), G.LORE, G.MISSIONS.map((m) => m.text), G.CORALS].forEach(walk); for (const c of Object.values(G.CORALS)) assert.ok(c.harm[0].length > 40);
});
