// The visitor's own figure: walks, runs, jumps, swims, dives, sits, dances, boards boats. The physics decides where it can go.
import { gearUp } from '../3d/people.js';
import { makeActor } from './actors.js';
import { ground, onQuay, QUAY_Y } from './ground.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (k) => k * k * (3 - 2 * k);
export const WALK = 1.9, RUN = 4.4, JUMP = 5.3, FALL = 15, HIP = 0.93, BREATH = 40, TANK = 300, DANCES = ['dance', 'danceCool', 'danceSilly', 'clap'];

export async function makePlayer(stage, phys, boats, who = 'visitor') {
  const mover = phys.mover({ radius: 0.3, half: 0.55, step: 0.36, climb: 48 }), CENTER = 0.88, on = {};
  const P = { state: 'ground', x: 0, y: 0, z: 0, turn: 0, vx: 0, vz: 0, vy: 0, speed: 0, tilt: 0, roll: 0, boat: null, seat: null, geared: false, air: 1, mover, actor: null, on, dance: 0, busy: null, steps: 0, depth: 0, jumped: 0, touching: '' };
  const say = (n, ...a) => on[n]?.(...a), body = (small) => { mover.resize(small ? 0.32 : 0.3, small ? 0.12 : 0.55); mover.snap(!small); };
  P.become = async (name) => { const a = await makeActor(name), old = P.actor; stage.scene.add(a.pivot); P.actor = a; P.who = name; if (old) { P.geared = false; stage.scene.remove(old.pivot); } a.place(P.x, P.y, P.z, P.turn); return a; };
  P.gear = (is) => { const a = P.actor; if (is && !a.kit) { a.rest(); a.person.worn = []; gearUp(a.person); a.kit = a.person.worn; a.person.camera.visible = false; a.kit.splice(a.kit.indexOf(a.person.camera), 1); } if (a.kit) { for (const o of a.kit) o.visible = is; a.relax(); } a.geared = is; P.geared = is; P.air = 1; };
  const floorAt = (x, z, y) => { const d = phys.ray({ x, y: y + 1.2, z }, { x: 0, y: -1, z: 0 }, 6, { skip: mover.skip }); return d === null ? (onQuay(x, z) ? QUAY_Y : ground(x, z)) : y + 1.2 - d; };
  P.floorAt = floorAt; P.put = (x, z, turn = P.turn, y) => { P.x = x; P.z = z; P.y = y ?? floorAt(x, z, 6); P.vx = P.vz = P.vy = P.speed = 0; P.turn = turn; P.state = 'ground'; P.busy = P.boat = P.seat = null; P.tilt = P.roll = 0; body(false); mover.on(true); mover.put(P.x, P.y + CENTER, P.z); };
  // A short guided move (sitting down, climbing a ladder, stepping into a boat): the end point is checked before it starts.
  const guide = (to, seconds, arc, then, motion = 'move') => { P.busy = { from: { x: P.x, y: P.y, z: P.z, turn: P.turn }, to, t: 0, seconds, arc, then }; P.state = 'busy'; mover.on(false); if (motion !== 'move') P.actor.play(motion); };
  const water = (t) => boats.sea(P.x, P.z, t);

  // ---------- seats
  P.sit = (seat) => { P.seat = seat; if (seat.taken === undefined || !seat.taken) seat.taken = 'player'; guide({ x: seat.x, y: seat.y, z: seat.z, turn: seat.turn }, 0.55, 0, () => { P.state = 'sit'; P.actor.play(seat.pose ?? (seat.kind === 'lounge' ? 'lounge' : P.who === 'laila' ? 'sitF' : 'sit'), { quick: 5 }); say('sat', seat); }); };
  P.sitOnSand = () => { P.seat = { x: P.x, y: P.y - 0.36, z: P.z, turn: P.turn, kind: 'sand' }; guide({ ...P.seat }, 0.8, 0, () => { P.state = 'sit'; say('sat', P.seat); }, 'lounge'); };
  P.stand = () => { const s = P.seat; if (!s) return; for (const [f, r] of [[0.62, 0], [0.8, 0], [0.62, 0.6], [0.62, -0.6], [0, 0.85], [0, -0.85], [1.2, 0], [-0.8, 0]]) { const x = s.x - Math.sin(s.turn) * f + Math.cos(s.turn) * r, z = s.z - Math.cos(s.turn) * f - Math.sin(s.turn) * r, y = floorAt(x, z, s.y + (s.kind === 'sand' ? 0.36 : 0)); if (Math.abs(y - s.y) < 1 && phys.free(x, y + CENTER + 0.05, z, 0.28, 0.5, mover.skip)) { if (s.taken === 'player') s.taken = null; P.seat = null; guide({ x, y, z, turn: s.turn }, 0.5, 0, () => { P.state = 'ground'; body(false); mover.on(true); }); P.actor.go(0); return; } } };
  // ---------- boats
  P.board = (boat) => { P.boat = boat; P.boarding = true; const h = boat.spec.helm; guide({ boat, h }, P.y < 0.2 ? 1.5 : 1.0, 0.5, () => { P.state = 'boat'; P.boarding = false; boat.driven = true; boat.mover.skip.add(mover.collider.handle); P.actor.play(h.pose, { quick: 5 }); say('boarded', boat); }, 'air'); };
  P.exit = (boat) => { // solid ground beside the boat, or null
    const B = boat.spec, c = Math.cos(boat.turn), s = Math.sin(boat.turn), spots = []; for (const reach of [0.75, 1.15, 1.6]) for (const k of [1, -1]) { for (const z of [0, 0.15, -0.15, 0.3, -0.3]) spots.push([k * (B.half + reach), z * B.L]); for (const q of [0, 0.4, -0.4]) spots.push([q * B.half, k * (B.L / 2 + reach - 0.3)]); }
    for (const [a, b] of spots) { const x = boat.x + a * c + b * s, w = boat.z - a * s + b * c, d = phys.ray({ x, y: 3.2, z: w }, { x: 0, y: -1, z: 0 }, 3.0, { skip: boat.mover.skip }); if (d === null) continue; const y = 3.2 - d; if (y > 0.25 && y < 2.4 && phys.free(x, y + CENTER + 0.06, w, 0.27, 0.5, boat.mover.skip)) return { x, y, z: w }; }
    return null; };
  P.leave = () => { const b = P.boat, to = P.exit(b); if (!to || Math.abs(b.speed) > 1.2) return false; free(b); guide({ ...to, turn: P.turn }, 0.9, 0.5, () => { P.state = 'ground'; body(false); mover.on(true); say('ashore', b); }, 'air'); return true; };
  P.plunge = () => { const b = P.boat, c = Math.cos(b.turn), s = Math.sin(b.turn); for (const k of [1, -1]) for (const z of [0.1, 0.4, -0.2]) { const a = k * (b.spec.half + 1), q = z * b.spec.L, x = b.x + a * c + q * s, w = b.z - a * s + q * c; if (ground(x, w) < -1.5 && phys.free(x, -0.6, w, 0.3, 0.3, b.mover.skip)) { free(b); guide({ x, y: -1.5, z: w, turn: b.turn - (k * Math.PI) / 2 }, 0.85, 1.7, () => { P.state = 'swim'; body(true); mover.on(true); stage.splash(x, w, 1.5); say('splash', 1.4); say('plunged', b); }, 'air'); return true; } } return false; };
  const free = (b) => { b.driven = false; b.throttle = 0; b.steer = 0; b.engine = false; P.boat = null; };
  P.climb = (l) => { P.x = l.x; guide({ x: l.x, y: l.y, z: l.z - 0.7, turn: 0 }, 1.5, 0.25, () => { P.state = 'ground'; body(false); mover.on(true); say('climbed', l); }, 'air'); };

  P.tick = (dt, t, input, yaw) => {
    const a = P.actor; P.hold = Math.max(0, (P.hold ?? 0) - dt); let ix = input.x, iy = input.y; const push = Math.min(1, Math.hypot(ix, iy));
    if (P.hold && ['ground', 'dance'].includes(P.state)) ix = iy = 0;
    if (P.state === 'busy') {
      const b = P.busy; b.t += dt / b.seconds; const k = ease(Math.min(1, b.t)); let to = b.to; if (to.boat) { const w = to.boat.world(to.h.x, to.h.y, to.h.z); to = { x: w.x, y: w.y, z: w.z, turn: to.boat.turn }; }
      P.x = b.from.x + (to.x - b.from.x) * k; P.z = b.from.z + (to.z - b.from.z) * k; P.y = b.from.y + (to.y - b.from.y) * k + Math.sin(k * Math.PI) * b.arc; P.turn = b.from.turn + wrap(to.turn - b.from.turn) * k; P.speed = 0; P.tilt *= 1 - Math.min(1, dt * 8); P.roll = P.tilt; if (P.busy === b && b.t >= 1) { P.busy = null; mover.put(P.x, P.y + CENTER, P.z); P.vx = P.vz = P.vy = 0; b.then?.(); }
      a.place(P.x, P.y, P.z, P.turn, P.tilt, 0); a.tick(dt); return;
    }
    if (P.state === 'boat') {
      const b = P.boat, h = b.spec.helm; b.throttle += ((b.engine ? Math.max(-1, Math.min(1, iy * (input.run ? 1 : 0.72))) : 0) - b.throttle) * Math.min(1, dt * 1.8); b.steer += (ix - b.steer) * Math.min(1, dt * 4); const w = b.world(h.x, h.y, h.z); P.x = w.x; P.y = w.y; P.z = w.z; P.turn = b.turn; P.speed = Math.abs(b.speed); P.tilt = b.pitch; P.roll = b.roll; a.place(P.x, P.y, P.z, b.turn, b.pitch, b.roll); a.tick(dt); return;
    }
    if (P.state === 'sit') { const s = P.seat; if (push > 0.4 || input.jump) { if (!P.sitWait) P.stand(); } else P.sitWait = false; P.speed = 0; if (P.state !== 'sit') return P.tick(dt, t, input, yaw); a.place(s.x, s.y, s.z, s.turn); a.tick(dt); P.x = s.x; P.y = s.y; P.z = s.z; return; }

    // which way the stick points, seen from the camera
    const mx = ix * Math.cos(yaw) - iy * Math.sin(yaw), mz = -ix * Math.sin(yaw) - iy * Math.cos(yaw), sea = water(t), len = Math.min(1, Math.hypot(mx, mz)); if (P.state === 'dance' && len > 0.3) P.state = 'ground';
    const wetness = sea - P.y; P.depth = Math.max(0, wetness);
    const steer = (to, rate) => { if (len > 0.05) { const w = Math.atan2(-mx, -mz); const d = wrap(w - P.turn); P.turn += d * (1 - Math.exp(-dt * rate)); P.roll += (Math.max(-0.25, Math.min(0.25, d * 0.4)) * (to ? 1 : 0.25) - P.roll) * Math.min(1, dt * 5); } else P.roll *= 1 - Math.min(1, dt * 5); };
    if (P.state === 'ground' || P.state === 'air' || P.state === 'dance') {
      if (wetness > 1.28 && (P.state !== 'air' || P.vy < 1)) { const fast = P.vy < -3; if (fast) { stage.splash(P.x, P.z, Math.min(1.6, -P.vy / 5)); say('splash', Math.min(1.5, -P.vy / 6)); } P.state = 'swim'; body(true); P.sinkFast = fast ? P.vy * 0.4 : 0; say('swim'); return P.tick(dt, t, input, yaw); }
      const wade = 1 - Math.min(0.62, Math.max(0, wetness) * 0.5), top = (input.run ? RUN : WALK) * wade * len, grip = P.state === 'air' ? 1.6 : 9, k = 1 - Math.exp(-dt * grip); P.vx += ((len ? (mx / Math.max(len, 1e-3)) * top : 0) - P.vx) * k; P.vz += ((len ? (mz / Math.max(len, 1e-3)) * top : 0) - P.vz) * k; steer(false, P.state === 'air' ? 3 : 11);
      if (P.state !== 'air' && input.jump && !P.jumped && !P.hold) { P.vy = JUMP; P.state = 'air'; P.jumped = 1; mover.snap(false); say('jump'); } if (!input.jump) P.jumped = 0;
      P.vy = P.state === 'air' ? Math.max(-24, P.vy - FALL * dt) : -2; mover.put(P.x, P.y + CENTER, P.z); const got = mover.go(P.vx * dt, P.vy * dt, P.vz * dt); P.touching = got.hits.find((h) => Math.abs(h.ny) < 0.5)?.name ?? '';
      const slow = Math.hypot(got.x, got.z) / dt; P.x += got.x; P.y += got.y; P.z += got.z; if (P.vy > 0 && got.y < P.vy * dt * 0.5) P.vy = 0;
      if (P.state === 'air') { if (got.grounded && P.vy <= 0) { P.state = 'ground'; mover.snap(true); say('land', P.vy); P.fallen = 0; } } else if (!got.grounded) { P.fallen = (P.fallen ?? 0) + dt; if (P.fallen > 0.12) { P.state = 'air'; P.vy = 0; mover.snap(false); } } else P.fallen = 0;
      // what the wall took away is really lost: the figure stops walking on the spot
      if (P.state !== 'air') { P.speed = slow; if (slow < Math.hypot(P.vx, P.vz) - 0.2) { const kk = slow / Math.max(0.01, Math.hypot(P.vx, P.vz)); P.vx *= 0.4 + 0.6 * kk; P.vz *= 0.4 + 0.6 * kk; } } else P.speed = slow;
      const floor = onQuay(P.x, P.z) ? QUAY_Y - 0.6 : ground(P.x, P.z); if (P.y < floor - 0.4) { P.y = floor + 0.1; P.vy = 0; P.rescued = (P.rescued ?? 0) + 1; } // a safety net that should never be needed; the tests check it is not
      P.tilt *= 1 - Math.min(1, dt * 8);
      if (P.state === 'air') { if (!a.motion.startsWith('air')) a.play('air', { quick: 9 }); } else if (P.state === 'ground') { if (!P.hold) a.go(P.speed); }
      if (P.state === 'ground' && P.speed > 0.4) { const s = Math.floor((a.stride ?? 0) * 2); if (s !== P.steps) { P.steps = s; say('step', P.speed, wetness > 0.05 ? 'water' : P.y > ground(P.x, P.z) + 0.1 || onQuay(P.x, P.z) ? 'stone' : 'sand'); if (wetness > 0.05) stage.ring(P.x, P.z, 0.5); else if (P.speed > 2.4 && P.y < ground(P.x, P.z) + 0.1 && !onQuay(P.x, P.z)) stage.puff(P.x, P.y, P.z, 2); } }
      if (P.state === 'dance') a.play(DANCES[P.dance]);
    } else if (P.state === 'swim' || P.state === 'dive') {
      const dive = P.state === 'dive', fins = P.geared ? 1.35 : 1, pitch = P.lookPitch ?? 0, top = (input.run ? 2.5 : 1.55) * fins * len, k = 1 - Math.exp(-dt * 2.6); let up = (input.jump ? 1 : 0) - (input.sink ? 1 : 0);
      const along = dive && iy !== 0 ? -Math.sin(pitch) * iy : 0, flat = dive ? Math.sqrt(Math.max(0.15, 1 - along * along)) : 1; P.vx += (mx * (len ? top / Math.max(len, 1e-3) : 0) * flat - P.vx) * k; P.vz += (mz * (len ? top / Math.max(len, 1e-3) : 0) * flat - P.vz) * k; steer(true, dive ? 3.6 : 4.5);
      const hip = P.y + HIP; let vy;
      if (dive) { if (P.air <= 0) up = 1; vy = along * top + up * 1.5 * fins; P.vy += (vy - P.vy) * k; if (hip > sea - 0.3 && P.vy >= -0.05 && !input.sink) { P.state = 'swim'; say('surface'); } }
      else { const lie = Math.min(1, P.speed / 1.1), want = sea - 0.52 + lie * 0.34; P.sinkFast = (P.sinkFast ?? 0) * Math.exp(-dt * 2.2); P.vy = Math.max(-3, Math.min(2.5, (want - hip) * 5)) + P.sinkFast; if (input.sink && sea - ground(P.x, P.z) > 1.7) { P.state = 'dive'; P.vy = -1.4; stage.ring(P.x, P.z, 1.2); say('dive'); } if (input.jump && !P.jumped) { P.jumped = 1; say('hop'); } if (!input.jump) P.jumped = 0; }
      mover.put(P.x, hip, P.z); const got = mover.go(P.vx * dt, P.vy * dt, P.vz * dt); P.x += got.x; P.y += got.y; P.z += got.z; P.speed = Math.hypot(got.x, got.y * (dive ? 1 : 0), got.z) / dt; P.touching = got.hits[0]?.name ?? ''; if (P.touching === 'coral') say('coral', got.hits[0]); const now = P.y + HIP; if (dive && now > sea - 0.16) P.y = sea - 0.16 - HIP;
      const floor = (onQuay(P.x, P.z) ? -5 : ground(P.x, P.z)); if (now < floor + 0.2) P.y = floor + 0.35 - HIP;
      if (P.state === 'swim') { a.play(P.speed > 0.35 ? 'crawl' : 'tread', { quick: 3.5, rate: P.speed > 0.35 ? 0.75 + P.speed * 0.22 : 1 }); P.tilt *= 1 - Math.min(1, dt * 4); if (sea - ground(P.x, P.z) < 1.12 && !onQuay(P.x, P.z)) { const y = floorAt(P.x, P.z, P.y); if (sea - y < 1.15 && phys.free(P.x, y + CENTER + 0.05, P.z, 0.28, 0.5, mover.skip)) { P.state = 'ground'; P.y = Math.max(y, P.y); body(false); P.vy = 0; say('beach'); } } }
      else { const moving = P.speed > 0.3, want = moving ? Math.max(-1.1, Math.min(1.1, Math.atan2(P.vy, Math.hypot(P.vx, P.vz) + 0.05))) : 0; P.tilt += (want - P.tilt) * (1 - Math.exp(-dt * 4)); a.play(moving ? 'glide' : 'hover', { quick: 3, rate: moving ? 0.7 + P.speed * 0.35 : 1 }); }
      // breath
      const deep = P.y + HIP < sea - 0.55; if (P.state === 'dive' && deep) { P.air = Math.max(0, P.air - dt / (P.geared ? TANK : BREATH)); if (P.air < 0.2 && !P.warned) { P.warned = true; say('lowair'); } if (Math.floor(t / (P.geared ? 3.2 : 7)) !== P.puffs) { P.puffs = Math.floor(t / (P.geared ? 3.2 : 7)); stage.bubbles({ x: P.x - Math.sin(P.turn) * 0.75, y: P.y + HIP + 0.2, z: P.z - Math.cos(P.turn) * 0.75 }, P.geared ? 9 : 4); say('breath'); } } else { P.air = Math.min(1, P.air + dt / 5); if (P.air > 0.5) P.warned = false; }
      if (P.state === 'swim' && P.speed > 1 && Math.random() < dt * 5) { stage.splash(P.x - Math.sin(P.turn) * 0.7, P.z - Math.cos(P.turn) * 0.7, 0.14); }
    }
    a.place(P.x, P.y, P.z, P.turn, P.tilt, P.state === 'dive' ? P.roll : 0); a.tick(dt);
  };
  // A single gesture on the spot (picking something up, waving), then back to normal.
  P.act = (n, seconds) => { if (!['ground'].includes(P.state)) return false; P.hold = seconds; P.vx = P.vz = 0; P.actor.play(n, { quick: 8 }); return true; };
  P.toggleDance = () => { if (P.state === 'dance') { P.dance = (P.dance + 1) % DANCES.length; if (P.dance === 0) { P.state = 'ground'; return false; } return true; } if (P.state !== 'ground' || P.depth > 0.3) return false; P.dance = 0; P.state = 'dance'; say('dance'); return true; };
  await P.become(who); body(false); return P;
}
