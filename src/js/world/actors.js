// People that move. Every figure plays recorded human motion (Microsoft Rocketbox, MIT) and a few motions made here
// (jumping, swimming, steering), all through one mixer, so any motion melts into the next one.
import { AnimationClip, AnimationMixer, Group, LoopOnce, LoopRepeat, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { loadPerson, sit } from '../3d/people.js';

const V = (x, y, z) => new Vector3(x, y, z), SIDES = [['L', 1], ['R', -1]], HIP = 89.5, MID = 0.93;
let library;

const load = async () => {
  const [info, bin] = await Promise.all([fetch('/3d/world/moves.json').then((r) => r.json()), fetch('/3d/world/moves.bin').then((r) => r.arrayBuffer())]), clips = {};
  for (const [name, c] of Object.entries(info.clips)) {
    const B = info.bones.length, times = Float32Array.from({ length: c.n }, (_, i) => (i / (c.n - 1)) * c.d), move = new Float32Array(bin, c.at, c.n * 3), turn = new Int16Array(bin, c.at + c.n * 12, c.n * B * 4);
    clips[name] = { d: c.d, speed: c.speed, times, move, turns: info.bones.map((bone, b) => { const v = new Float32Array(c.n * 4); for (let i = 0; i < c.n; i++) for (let k = 0; k < 4; k++) v[i * 4 + k] = turn[(i * B + b) * 4 + k] / 32767; return [bone, v]; }) };
  }
  return { clips, bones: info.bones, hands: info.hands, built: new Map() };
};
// Writes a motion down frame by frame from a pose function.
function record(person, bones, seconds, frames, pose) {
  const times = new Float32Array(frames), move = new Float32Array(frames * 3), turns = bones.map((b) => [b, new Float32Array(frames * 4)]), names = bones.map((b) => person.space.getObjectByName(b)), last = [];
  for (let i = 0; i < frames; i++) { const k = i / (frames - 1); times[i] = k * seconds; person.reset(); pose(k * seconds, k); names[0].position.toArray(move, i * 3); names.forEach((b, j) => { const q = b.quaternion.clone(); if (last[j] && last[j].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); last[j] = q; q.toArray(turns[j][1], i * 4); }); }
  person.reset(); return { d: seconds, times, move, turns };
}
const lie = (p, tilt = 1.35, roll = 0) => { p.turn('Pelvis', tilt, 0, roll); p.turn('Spine', -0.06, 0, roll * 0.4); p.turn('Spine1', -0.1, 0, 0); p.turn('Neck', -0.4, 0, 0); p.turn('Head', -0.55, 0, 0); };
const flutter = (p, a, amp) => { SIDES.forEach(([s, k], i) => { const f = a + i * Math.PI, w = Math.sin(f), l = Math.sin(f - 0.9); p.leg(s, V(k * 0.07, w * amp + 0.02, -1), V(k * 0.04, l * amp * 1.1 + 0.12, -1), V(k * 0.06, l * amp * 1.2 - 0.12, -1)); }); };
const T = Math.PI * 2;
function invent(p, bones) {
  const c = {}, add = (n, d, f, pose) => { c[n] = record(p, bones, d, f, pose); };
  add('air', 0.6, 5, () => { p.lift(0.92); p.turn('Spine', 0.12, 0, 0); p.leg('L', V(0.1, -1, 0.75), V(0.04, -1, -0.5), V(0.1, -0.7, 0.6)); p.leg('R', V(-0.1, -1, 0.1), V(-0.04, -0.9, -0.9), V(-0.1, -0.8, 0.3)); for (const [s, k] of SIDES) { p.reach(s, V(k * 0.5, 1.12, 0.16), V(k * 0.3, -0.5, -1)); p.hand(s, V(k * 0.5, -0.4, 0.7), V(-k * 0.3, 0.6, 0.6)); } });
  add('tread', 2, 25, (t, k) => { const a = k * T; p.turn('Spine', 0.1, 0, 0); p.turn('Neck', -0.12, 0, 0); SIDES.forEach(([s, q], i) => { const w = Math.sin(a * 2 + i * Math.PI); p.leg(s, V(q * 0.16, -1, 0.35 + w * 0.3), V(q * 0.02, -1, -0.4 + Math.sin(a * 2 + i * Math.PI - 1.1) * 0.35), V(q * 0.1, -1, 0.2)); p.reach(s, V(q * (0.42 + Math.sin(a * 2) * 0.12), 1.14 + Math.cos(a * 2) * 0.05, 0.3), V(q, -0.8, -0.3)); p.hand(s, V(q * 0.3, 0.05, 1), V(-q, 0.1, 0.2)); }); });
  add('crawl', 1.7, 29, (t, k) => { const a = k * T, roll = Math.sin(a) * 0.42; lie(p, 1.42, roll); p.turn('Head', -0.35, 0, 0); flutter(p, a * 3, 0.2); SIDES.forEach(([s, q], i) => { const f = a + i * Math.PI, sh = p.at(`${s}_UpperArm`), x = Math.cos(f), up = Math.sin(f); p.reach(s, sh.add(V(q * (0.1 + Math.max(0, up) * 0.18), up > 0 ? up * 0.36 : up * 0.5, x * 0.52)), V(q * 0.6, up > 0 ? 1 : 0.3, -0.2)); }); });
  add('glide', 2.4, 25, (t, k) => { const a = k * T; lie(p, 1.4, Math.sin(a) * 0.05); flutter(p, a * 2, 0.26); for (const [s, q] of SIDES) { const h = p.at('Spine'); p.reach(s, h.add(V(q * 0.23, -0.06, 0.06)), V(q, 0.2, 0)); p.hand(s, V(-q * 0.1, -0.1, -1), V(-q * 0.2, -1, 0)); } });
  add('hover', 3.2, 25, (t, k) => { const a = k * T; lie(p, 1.05, Math.sin(a) * 0.04); flutter(p, a * 2, 0.1); for (const [s, q] of SIDES) { const h = p.at('Spine2'); p.reach(s, h.add(V(q * (0.3 + Math.sin(a) * 0.05), -0.28, 0.3)), V(q, -0.3, -0.3)); p.hand(s, V(q * 0.2, -0.2, 1), V(-q, 0.2, 0)); } });
  add('helm', 3, 13, (t, k) => { sit(p, 0.46, { lean: 0.04 }); for (const [s, q] of SIDES) { p.reach(s, V(q * 0.17, 0.93 + Math.sin(k * T) * 0.006, 0.44), V(q, -0.7, -0.2)); p.hand(s, V(-q * 0.3, 0.5, 0.8), V(-q * 0.6, 0.6, -0.4)); } });
  add('tiller', 3, 13, () => { sit(p, 0.46, { lean: 0.06 }); p.turn('Head', 0.02, 0.1, 0); p.reach('L', V(0.42, 0.96, -0.3), V(0.8, 0.2, -0.8)); p.hand('L', V(-0.5, -0.15, -0.8), V(-0.6, 0.6, 0.4)); p.reach('R', V(-0.2, 0.62, 0.36), V(-1, 0, -0.3)); p.hand('R', V(0.1, -0.35, 1), V(0.8, 0.4, 0)); });
  add('lounge', 5, 13, (t, k) => { const b = Math.sin(k * T) * 0.012; p.lift(0.47, -0.1); p.turn('Pelvis', -0.85, 0, 0); p.turn('Spine', -0.02 + b, 0, 0); p.turn('Neck', 0.35, 0, 0); for (const [s, q] of SIDES) p.leg(s, V(q * 0.1, 0.02, 1), V(q * 0.02, -0.06, 1), V(q * 0.2, 0.8, 0.5)); p.leg('L', V(0.1, 0.62, 1), V(0.03, -0.95, 0.5), V(0.1, -0.2, 1)); for (const [s, q] of SIDES) { p.reach(s, V(q * 0.3, 0.62, 0.05), V(q, 0.1, -0.5)); p.hand(s, V(-q * 0.4, -0.2, 1), V(-q * 0.7, 0.6, 0)); } });
  const rodPose = (lift, sway = 0) => { p.lift(0.9); p.turn('Spine', 0.06 - lift * 0.18, 0, 0); p.leg('L', V(0.14, -1, 0.18), V(0.05, -1, -0.12), V(0.2, -0.55, 0.85)); p.leg('R', V(-0.14, -1, -0.02), V(-0.05, -1, -0.1), V(-0.2, -0.55, 0.85)); p.reach('R', V(-0.12, 1.08 + lift * 0.28, 0.36 - lift * 0.1), V(-1, -0.7, -0.2)); p.hand('R', V(0.5, 0.2, 0.8), V(0.1, 0.9, 0.2)); p.reach('L', V(0.08 + sway * 0.05, 1.0 + lift * 0.22 + Math.abs(sway) * 0.05, 0.42), V(1, -0.8, -0.1)); p.hand('L', V(-0.6, 0.1, 0.7), V(0, 0.9, 0.2)); };
  add('rod', 3, 13, (t, k) => rodPose(0.05 + Math.sin(k * T) * 0.03)); add('reel', 0.8, 13, (t, k) => rodPose(0.55 + Math.sin(k * T) * 0.12, Math.sin(k * T))); add('cast', 0.9, 14, (t, k) => rodPose(k < 0.5 ? k * 3.2 : 1.6 - (k - 0.5) * 3.2));
  add('haul', 1.4, 15, (t, k) => { const w = Math.sin(k * T); p.lift(0.84); p.turn('Spine', 0.32 - w * 0.22, 0, 0); p.leg('L', V(0.16, -1, 0.5), V(0.05, -1, -0.2), V(0.2, -0.55, 0.85)); p.leg('R', V(-0.16, -1, -0.25), V(-0.05, -1, -0.35), V(-0.2, -0.6, 0.8)); SIDES.forEach(([s, q], i) => { const g = Math.sin(k * T + i * Math.PI); p.reach(s, V(q * 0.08, 0.98 + g * 0.05, 0.42 + g * 0.16), V(q, -0.6, -0.4)); p.hand(s, V(-q * 0.5, 0, 0.8), V(0, 0.9, 0.2)); }); });
  add('pick', 1.1, 13, (t, k) => { const w = Math.sin(k * Math.PI); p.lift(0.9 - w * 0.36, w * 0.06); p.turn('Spine', w * 0.6, 0, 0); p.turn('Neck', -w * 0.2, 0, 0); for (const [s, q] of SIDES) p.leg(s, V(q * 0.13, -1, 0.06 + w * 1.15), V(q * 0.05, -1, -w * 0.85), V(q * 0.2, -0.55, 0.85)); p.reach('R', V(-0.16, 0.86 - w * 0.62, 0.1 + w * 0.42), V(-1, 0, -0.5)); p.reach('L', V(0.26, 0.86 - w * 0.3, 0.08 + w * 0.2), V(1, 0, -0.5)); });
  return c;
}
export async function moves() {
  library ??= load(); const lib = await library;
  if (!lib.clips.air) { const p = await loadPerson('visitor'); Object.assign(lib.clips, invent(p, lib.bones)); }
  return lib;
}
const build = (lib, name, k) => { // one clip for each body height: only the hips' travel changes with it
  const id = `${name}|${k.toFixed(2)}`; if (lib.built.has(id)) return lib.built.get(id);
  const c = lib.clips[name], clip = new AnimationClip(name, c.d, [new VectorKeyframeTrack(`${lib.bones[0]}.position`, c.times, k === 1 ? c.move : c.move.map((v) => v * k)), ...c.turns.map(([b, v]) => new QuaternionKeyframeTrack(`${b}.quaternion`, c.times, v))]); lib.built.set(id, clip); return clip;
};
const ONCE = new Set(['wave', 'pick', 'cast', 'listen']);

export async function makeActor(name) {
  const [person, lib] = await Promise.all([loadPerson(name), moves()]), pivot = new Group(), mixer = new AnimationMixer(person.space), acts = new Map(), k = person.bones.Pelvis.parent.position.y / HIP, tall = Math.abs(k - 1) < 0.04 ? 1 : k, hands = new Map();
  for (const [b, q] of Object.entries(lib.hands)) { const o = person.space.getObjectByName(b); if (o) { hands.set(o, new Quaternion(...q)); o.quaternion.set(...q); } }
  person.root.position.y = -MID; pivot.add(person.root); pivot.rotation.order = 'YXZ';
  const act = (n) => { if (!acts.has(n)) { const a = mixer.clipAction(build(lib, n, tall)); a.setLoop(ONCE.has(n) ? LoopOnce : LoopRepeat, Infinity); a.clampWhenFinished = true; a.play(); a.enabled = false; acts.set(n, { a, w: 0, want: 0, clip: lib.clips[n] }); } return acts.get(n); };
  let main = 'idle', after = null, fade = 7, stride = 0;
  const actor = {
    name, person, pivot, tall, speed: 0, idle: 'idle', gait: 'walk', facing: 0, feet: new Vector3(), get motion() { return main; },
    // Changes what the body does. fade is how fast the old motion melts away; then is played after a single gesture.
    play(n, { quick = 7, rate = 1, then = null } = {}) { if (n === main && !ONCE.has(n)) { act(n).a.timeScale = rate; return; } const o = act(n); o.a.timeScale = rate; if (ONCE.has(n) || o.w < 0.02) { o.a.reset(); o.a.timeScale = rate; if (!ONCE.has(n) && !['air', 'tread', 'crawl', 'glide'].includes(n)) o.a.time = 0; } main = n; after = then; fade = quick; },
    // Standing, walking and running are one blend by speed; the steps of both gaits stay in time.
    go(speed) { actor.speed = speed; if (main !== 'move') { main = 'move'; after = null; fade = 8; } },
    place(x, y, z, turn = actor.facing, tilt = 0, roll = 0) { actor.feet.set(x, y, z); actor.facing = turn; pivot.position.set(x, y + MID, z); pivot.rotation.set(tilt, turn, roll); },
    rest() { person.reset(); }, relax() { for (const [o, q] of hands) o.quaternion.copy(q); },
    tick(dt) {
      for (const o of acts.values()) o.want = 0;
      if (main === 'move') {
        const s = actor.speed / tall, walk = act(actor.gait), run = act('run'), run01 = Math.min(1, Math.max(0, (s - 1.9) / 1.5)), go01 = Math.min(1, s / 0.9), pace = walk.clip.speed + (run.clip.speed - walk.clip.speed) * run01, cycle = walk.clip.d + (run.clip.d - walk.clip.d) * run01;
        stride = (stride + ((Math.max(s, 0.25) / pace) * dt) / cycle) % 1; walk.a.time = stride * walk.clip.d; run.a.time = stride * run.clip.d; walk.a.timeScale = run.a.timeScale = 0; actor.stride = stride;
        act(actor.idle).want = 1 - go01; walk.want = go01 * (1 - run01); run.want = go01 * run01;
      } else { const o = act(main); o.want = 1; if (ONCE.has(main) && o.a.time > o.clip.d - 0.25 && after) { const n = after; after = null; if (n === 'move') { main = 'move'; } else actor.play(n); } }
      const q = 1 - Math.exp(-dt * fade); let sum = 0; for (const o of acts.values()) { o.w += (o.want - o.w) * q; if (o.want === 0 && o.w < 0.004) o.w = 0; sum += o.w; }
      for (const o of acts.values()) { o.a.enabled = o.w > 0; o.a.setEffectiveWeight(sum ? o.w / sum : 0); }
      mixer.update(dt); if (person.regulator && actor.geared) person.joinHose();
    },
    weights: () => Object.fromEntries([...acts].filter(([, o]) => o.w > 0.01).map(([n, o]) => [n, +o.w.toFixed(2)])),
  };
  act('idle').w = 1; main = 'move'; actor.tick(0); return actor;
}
