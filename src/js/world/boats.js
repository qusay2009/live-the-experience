// Four boats with their own hulls, engines and manners, and the way they move: throttle, momentum, drift in turns, waves, and real contact with land, piles, rocks and other boats.
import { CatmullRomCurve3, Group, Matrix4, Quaternion, TubeGeometry, Vector3 } from 'three';
import { makeBoat } from '../3d/boat.js';
import { makeWake } from '../3d/wake.js';
import { height } from '../3d/water.js';
import { drum, Kit, ring, slab, turned } from './kit.js';
import { deck, loft, transom } from './hulls.js';
import { ground } from './ground.js';

// top: metres a second; pull: how fast it gathers way; glide: how long it runs on; turn: radians a second; grip: how little it drifts; lean: into turns
export const BOATS = {
  fishing: { name: ['قارب صيد', 'Fishing boat'], L: 6.6, half: 1.05, top: 7, pull: 0.5, glide: 0.35, turn: 0.75, grip: 1.6, lean: 0.1, bow: 0.05, tone: 0, helm: { x: 0.42, y: 0.05, z: 2.28, pose: 'tiller' }, seats: [[-0.35, 0.05, 0.55], [0.35, 0.05, 0.55], [0, 0.03, -1.25]], berth: { x: -73.4, z: -142, turn: Math.PI }, step: 0.62 },
  tourist: { name: ['قارب سياحي', 'Tour boat'], L: 10.4, half: 1.72, roof: 2.1, top: 5.4, pull: 0.3, glide: 0.22, turn: 0.42, grip: 1.9, lean: 0.035, bow: 0.02, tone: 1, helm: { x: 0, y: 0.34, z: -2.15, pose: 'helm' }, seats: [[-1.12, 0.34, 0.4, -Math.PI / 2], [1.12, 0.34, 0.4, Math.PI / 2], [-1.12, 0.34, 2, -Math.PI / 2], [1.12, 0.34, 2, Math.PI / 2], [-1.12, 0.34, 3.4, -Math.PI / 2]], berth: { x: 92.6, z: -122, turn: Math.PI }, step: 1.05 },
  speed: { name: ['قارب سريع', 'Speedboat'], L: 7, half: 1.16, top: 17, pull: 0.62, glide: 0.4, turn: 0.95, grip: 1.15, lean: 0.32, bow: 0.11, tone: 2, helm: { x: 0.42, y: 0.22, z: 0.62, pose: 'helm' }, seats: [[-0.42, 0.22, 0.62], [0, 0.22, 2.3]], berth: { x: 98.9, z: -114, turn: Math.PI }, step: 0.8 },
  yacht: { name: ['قارب ترفيهي', 'Leisure boat'], L: 13.2, half: 2.05, top: 10.5, pull: 0.32, glide: 0.24, turn: 0.4, grip: 1.7, lean: 0.07, bow: 0.05, tone: 3, helm: { x: 0.6, y: 0.62, z: 0.3, pose: 'helm' }, seats: [[-0.7, 0.62, 5], [0.7, 0.62, 5]], berth: { x: 99.9, z: -131, turn: Math.PI }, step: 1.3 },
};
const T = Math.PI * 2, V = (x, y, z) => new Vector3(x, y, z), tube = (pts, r, n = 40) => new TubeGeometry(new CatmullRomCurve3(pts), n, r, 8);
const railing = (S, y, r, u0, u1, inset = 0, side = [-1, 1]) => side.map((s) => tube(Array.from({ length: 21 }, (_, i) => { const u = u0 + ((u1 - u0) * i) / 20; return V(s * (S.beam(u) - inset), S.top(u) + y, S.L / 2 - u * S.L - (S.rake ?? 0) * u ** 3); }), r));
const wheel = (kit, x, y, z) => { kit.add('black', ring(0.19, 0.016, 28, 8), x, y, z, -0.5).add('steel', drum(0.045, 0.045, 0.04, 16), x, y, z, Math.PI / 2 - 0.5); for (let i = 0; i < 3; i++) kit.add('steel', slab(0.025, 0.18, 0.012).translate(0, 0.09, 0).rotateZ((i * T) / 3), x, y, z, -0.5); };
const outboard = (kit, x, y, z, k = 1) => kit.add('black', turned([[0, 0], [0.17, 0.02], [0.2, 0.2], [0.19, 0.42], [0.12, 0.56], [0, 0.6]].map(([a, b]) => [a * k, b * k]), 20).scale(1, 1, 1.45), x, y, z).add('steel', turned([[0.196, 0.24], [0.202, 0.26], [0.196, 0.28]].map(([a, b]) => [a * k, b * k]), 20).scale(1, 1, 1.46), x, y, z).add('black', slab(0.12 * k, 1 * k, 0.2 * k), x, y - 0.42 * k, z).add('black', turned([[0, -0.28], [0.06, -0.18], [0.06, 0.14], [0, 0.24]].map(([a, b]) => [a * k, b * k]), 12), x, y - 0.92 * k, z, Math.PI / 2).add('steel', slab(0.05, 0.34 * k, 0.02), x, y - 0.92 * k, z + 0.28 * k, 0, 0, 0.6);
const lifering = (kit, x, y, z, ry = 0) => { kit.add('orange', ring(0.27, 0.06, 26, 10), x, y, z, 0, ry); };

function tourist(kit) {
  const S = { L: 10.4, beam: (u) => 1.72 * Math.min(1, 0.9 + u * 0.4) * (1 - Math.max(0, (u - 0.58) / 0.42) ** 2.3), top: (u) => 0.96 + 0.45 * Math.max(0, u - 0.55) ** 1.5 * 2, keel: (u) => -0.5 + 1.1 * Math.max(0, (u - 0.75) / 0.25) ** 2, full: 0.42, flare: 0.1, rake: 0.5 };
  kit.add('gel', loft(S)).add('gel', transom(S)).add('gel', loft({ ...S, inset: 0.09, floor: 0.32 })).add('planks', deck(S.L, (u) => (S.beam(u) - 0.26) * (1 - 0.35 * Math.max(0, u - 0.4)), 0.34, 0.01, 0.8)).add('planks', deck(S.L, (u) => S.beam(u) - 0.05, 0.98, 0.76, 0.985, 12, (u) => S.top(u) - 0.97)).add('gel', slab(2.6, 0.7, 0.06), 0, 0.68, -2.72); for (const g of railing(S, 0.02, 0.055, 0, 0.99)) kit.add('blue', g); for (const g of railing({ ...S, top: (u) => S.top(u) * 0.62 }, 0, 0.03, 0, 0.98, -0.01)) kit.add('blue', g); for (const g of railing(S, 0.42, 0.018, 0.72, 0.985, 0.08)) kit.add('steel', g); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const u = 0.73 + i * 0.048; kit.add('steel', drum(0.014, 0.014, 0.42, 7), s * (S.beam(u) - 0.08), S.top(u) + 0.21, S.L / 2 - u * S.L - 0.5 * u ** 3); }
  for (const s of [-1, 1]) { kit.add('gel', slab(0.46, 0.42, 5.4), s * 1.24, 0.55, 1.9).add('blue', slab(0.48, 0.08, 5.36), s * 1.24, 0.79, 1.9).add('blue', slab(0.08, 0.36, 5.36), s * 1.5, 1.05, 1.9); for (const z of [-2.5, -0.6, 1.3, 3.2, 4.9]) kit.add('steel', drum(0.028, 0.028, 1.75, 10), s * 1.56, 1.75, z); lifering(kit, s * 1.63, 1.35, 0.3, Math.PI / 2); }
  kit.add('gel', slab(3.6, 0.07, 8.1), 0, 2.64, 1.2).add('blue', slab(3.66, 0.2, 8.16), 0, 2.58, 1.2).add('steel', drum(0.03, 0.03, 1.1, 8), 0, 3.2, 2); for (let i = 0; i < 3; i++) kit.add('orange', slab(0.5, 0.12, 0.7), -0.8 + i * 0.8, 2.74, 3 + (i % 2) * 0.3);
  // the glass well in the floor: look at the reef, never touch it
  kit.add('steel', slab(1.1, 0.05, 2.9), 0, 0.36, 1.9).add('tint', slab(0.94, 0.06, 2.74), 0, 0.375, 1.9); for (const [w, d, x, z] of [[1.3, 0.1, 0, 0.42], [1.3, 0.1, 0, 3.38], [0.1, 3, -0.6, 1.9], [0.1, 3, 0.6, 1.9]]) kit.add('wood', slab(w, 0.34, d), x, 0.5, z);
  kit.add('gel', slab(1.1, 0.92, 0.4), 0, 0.8, -2.9 + 0.12).add('black', slab(1, 0.03, 0.3), 0, 1.27, -2.76, 0.3); wheel(kit, 0, 1.24, -2.54); kit.add('gel', slab(0.6, 0.38, 0.5), 0, 0.55, -2.1).add('blue', slab(0.6, 0.08, 0.5), 0, 0.77, -2.1); outboard(kit, -0.45, 0.75, 5.42, 1.05); outboard(kit, 0.45, 0.75, 5.42, 1.05);
}
function speed(kit) {
  const S = { L: 7, beam: (u) => 1.16 * Math.min(1, 0.93 + u * 0.3) * (1 - Math.max(0, (u - 0.45) / 0.55) ** 2.6), top: (u) => 0.74 + 0.24 * Math.sin(Math.max(0, u - 0.3) * 2), keel: (u) => -0.42 + 1.0 * Math.max(0, (u - 0.6) / 0.4) ** 2.2, full: 0.62, flare: 0.2, rake: 0.9 };
  kit.add('navy', loft(S)).add('navy', transom(S)).add('gel', loft({ ...S, inset: 0.1, floor: 0.2, rake: 0.8 })).add('planks', deck(S.L, (u) => (S.beam(u) - 0.3) * (1 - 0.8 * Math.max(0, u - 0.25)), 0.22, 0.02, 0.62)).add('gel', deck(S.L, (u) => S.beam(u) - 0.02, 0, 0.56, 0.985, 20, (u) => S.top(u) + 0.01 + 0.1 * Math.sin((u - 0.56) * 5))).add('gel', slab(2.1, 0.62, 0.06), 0, 0.5, -0.42); for (const g of railing(S, 0.01, 0.04, 0, 0.985)) kit.add('gel', g); for (const g of railing({ ...S, top: (u) => S.top(u) * 0.55 }, 0.06, 0.02, 0, 0.9, 0.05)) kit.add('orange', g); for (const g of railing(S, 0.2, 0.014, 0.68, 0.97, 0.16)) kit.add('steel', g);
  // raked windscreen
  for (const [w, x, ry] of [[1.24, 0, 0], [0.86, 0.86, -0.75], [0.86, -0.86, 0.75]]) kit.add('tint', slab(w, 0.46, 0.025), x, 1.13, -0.5 + Math.abs(x) * 0.36, 0.65, ry).add('steel', slab(w, 0.03, 0.035), x, 1.32, -0.35 + Math.abs(x) * 0.36, 0.65, ry);
  for (const x of [-0.42, 0.42]) { kit.add('gel', slab(0.52, 0.34, 0.5), x, 0.4, 0.68).add('cream2', slab(0.52, 0.12, 0.52), x, 0.62, 0.66).add('cream2', slab(0.52, 0.56, 0.13), x, 0.9, 0.96, 0.14).add('orange', slab(0.16, 0.565, 0.135), x, 0.9, 0.957, 0.14); } kit.add('gel', slab(1.7, 0.34, 0.6), 0, 0.4, 2.35).add('cream2', slab(1.7, 0.12, 0.62), 0, 0.62, 2.35).add('cream2', slab(1.7, 0.44, 0.13), 0, 0.86, 2.68, 0.1).add('gel', slab(0.62, 0.62, 0.3), 0.42, 0.62, -0.3).add('black', slab(0.56, 0.02, 0.24), 0.42, 0.95, -0.24, 0.5); wheel(kit, 0.42, 1.08, 0.13);
  for (const s of [-1, 1]) kit.add('steel', tube([V(s * 1.05, 0.75, 1.6), V(s * 1.0, 1.7, 1.5), V(s * 0.7, 2.02, 1.42), V(0, 2.08, 1.4)], 0.032)); kit.add('orange', slab(0.4, 0.07, 0.12), 0, 2.13, 1.4); outboard(kit, 0, 0.72, 3.72, 1.25); lifering(kit, 0, 0.98, 2.98);
}
function yacht(kit) {
  const S = { L: 13.2, beam: (u) => 2.05 * Math.min(1, 0.92 + u * 0.3) * (1 - Math.max(0, (u - 0.5) / 0.5) ** 2.4), top: (u) => 1.28 + 0.62 * Math.max(0, u - 0.25) ** 1.3, keel: (u) => -0.62 + 1.5 * Math.max(0, (u - 0.7) / 0.3) ** 2, full: 0.45, flare: 0.16, rake: 1.3 };
  kit.add('gel', loft({ ...S, n: 70 })).add('gel', transom(S)).add('gel', loft({ ...S, inset: 0.12, floor: 0.6, rake: 1.2 })).add('planks', deck(S.L, (u) => S.beam(u) - 0.36, 0.62, 0.01, 0.6)).add('gel', deck(S.L, (u) => S.beam(u) - 0.03, 0, 0.5, 0.99, 26, (u) => S.top(u))).add('planks', slab(3.4, 0.09, 1.0), 0, 0.3, 7.05); for (const g of railing(S, 0.01, 0.05, 0, 0.99)) kit.add('steel', g); for (const g of railing({ ...S, top: (u) => 0.62 + 0.5 * Math.max(0, u - 0.3) }, 0, 0.045, 0.02, 0.95, 0.035)) kit.add('navy', g); for (const h of [0.35, 0.68]) for (const g of railing(S, h, 0.018, 0.5, 0.975, 0.14)) kit.add('steel', g); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const u = 0.51 + i * 0.057; kit.add('steel', drum(0.016, 0.016, 0.68, 7), s * (S.beam(u) - 0.13), S.top(u) + 0.34, S.L / 2 - u * S.L - 1.3 * u ** 3); }
  // cabin with dark glass all round, hard top on slanting posts
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) if (i % 3 === 1) kit.add('dark', slab(0.05, 0.2, 0.7), s * (S.beam(0.35 + i * 0.045) - 0.03), 1.02, 6.6 - (0.35 + i * 0.045) * 13.2);
  kit.add('gel', slab(2.7, 0.75, 2.8), 0, 1.9, -2.3).add('dark', slab(2.74, 0.4, 2.5), 0, 1.98, -2.2).add('gel', slab(2.4, 0.09, 2.6), 0, 2.29, -2.2); kit.add('tint', slab(2.62, 0.95, 0.03), 0, 2.55, -0.62, 0.62).add('steel', slab(2.66, 0.05, 0.05), 0, 2.96, -0.32); for (const s of [-1, 1]) kit.add('tint', slab(0.03, 0.72, 1.7), s * 1.36, 2.0, 0.55).add('steel', slab(0.05, 0.05, 3.9), s * 1.38, 2.96, 1.55).add('steel', drum(0.035, 0.035, 2.35, 10), s * 1.38, 1.8, 3.4, -0.1).add('steel', drum(0.03, 0.03, 1.4, 10), s * 1.38, 2.3, 1.4); kit.add('gel', slab(3.1, 0.12, 4.6), 0, 3.05, 1.6).add('navy', slab(3.14, 0.05, 4.64), 0, 3.0, 1.6).add('gel', drum(0.28, 0.24, 0.24, 20), 0, 3.28, 1).add('steel', drum(0.02, 0.01, 1.6, 8), 0.7, 3.9, 2.6);
  kit.add('gel', slab(1.1, 1.05, 0.5), 0.6, 1.14, -0.62).add('black', slab(1, 0.03, 0.36), 0.6, 1.7, -0.56, 0.4); wheel(kit, 0.6, 1.56, -0.18); kit.add('gel', slab(0.62, 0.4, 0.5), 0.6, 0.82, 0.36).add('cream2', slab(0.64, 0.12, 0.54), 0.6, 1.03, 0.34).add('cream2', slab(0.64, 0.7, 0.14), 0.6, 1.4, 0.66, 0.1);
  kit.add('gel', slab(3, 0.4, 0.7), 0, 0.82, 5.3).add('cream2', slab(3, 0.12, 0.72), 0, 1.03, 5.3).add('cream2', slab(3, 0.5, 0.16), 0, 1.32, 5.7, 0.1).add('wood', slab(1.3, 0.05, 0.7), 0, 1.24, 4.2).add('steel', drum(0.05, 0.05, 0.6, 12), 0, 0.92, 4.2).add('cream2', slab(1.8, 0.1, 1.9), 0, 2.0 - 0.05, -4.35, 0.02); lifering(kit, 1.42, 1.5, 3.4, Math.PI / 2);
}
const MAKE = { tourist, speed, yacht };

export function makeBoats(stage, phys, mats) {
  const { scene } = stage, list = new Map(), fwd = new Vector3(), tmp = new Vector3(), stern = new Vector3(), level = new Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2), m4 = new Matrix4(), quat = new Quaternion();
  const sea = (x, z, t) => height(x, z, t) * Math.min(1, Math.max(0.12, -ground(x, z) * 0.4));
  for (const [id, B] of Object.entries(BOATS)) {
    let body; if (id === 'fishing') body = makeBoat(); else { body = new Group(); const kit = new Kit(mats, null, body); MAKE[id](kit); kit.build(); }
    const g = new Group(); g.rotation.order = 'YXZ'; body.position.y = id === 'fishing' ? -0.02 : -0.06; g.add(body); scene.add(g);
    const hull = phys.vessel(B.L / 2, B.half, 1.5, 'boat'), R = B.half * 0.82, mover = phys.mover({ radius: R, half: B.L / 2 - R - 0.15, lying: true, step: 0 }); hull.colliders.forEach((c) => mover.skip.add(c.handle)); mover.on(false);
    const boat = { id, spec: B, group: g, hull, mover, x: B.berth.x, z: B.berth.z, turn: B.berth.turn, vx: 0, vz: 0, spin: 0, throttle: 0, steer: 0, engine: false, rev: 0, y: 0, pitch: 0, roll: 0, lift: 0, driven: false, hit: 0, speed: 0, wave: body.userData.wave, wake: null };
    boat.home = () => { Object.assign(boat, { x: B.berth.x, z: B.berth.z, turn: B.berth.turn, vx: 0, vz: 0, spin: 0, throttle: 0, engine: false }); };
    boat.local = (x, z) => { const c = Math.cos(boat.turn), s = Math.sin(boat.turn), a = x - boat.x, b = z - boat.z; return { x: a * c - b * s, z: a * s + b * c }; };
    boat.world = (x, y, z, out = tmp) => out.set(x, y, z).applyMatrix4(m4.compose(g.position, quat.setFromEuler(g.rotation), fwd.set(1, 1, 1)));
    // metres between a point and the side of the boat
    boat.gap = (x, z) => { const p = boat.local(x, z); return Math.hypot(Math.max(0, Math.abs(p.x) - B.half), Math.max(0, Math.abs(p.z) - B.L / 2)); };
    list.set(id, boat);
  }
  const wake = makeWake(scene); let wakeOf = null;
  const move = (b, dt) => {
    const B = b.spec, s = Math.sin(b.turn), c = Math.cos(b.turn); let f = -(b.vx * s + b.vz * c), side = b.vx * c - b.vz * s; // the bow points to -z
    const want = b.engine ? b.throttle * B.top * (b.throttle < 0 ? 0.35 : 1) : 0, k = Math.abs(want) > Math.abs(f) ? B.pull : B.glide; b.rev += ((b.engine ? 0.12 + Math.abs(b.throttle) * 0.88 : 0) - b.rev) * Math.min(1, dt * 3); f += (want - f) * (1 - Math.exp(-dt * k * (want * f < 0 ? 2.2 : 1))); side *= Math.exp(-dt * B.grip);
    const flow = Math.min(1, Math.abs(f) / (B.top * 0.3)); b.spin += (-b.steer * B.turn * flow * Math.sign(f || 1) * (1 - 0.35 * Math.min(1, Math.abs(f) / B.top)) - b.spin) * (1 - Math.exp(-dt * 2.4));
    // turning also has to fit between the things around the boat
    const turn = b.turn + b.spin * dt, skip = b.mover.skip; if (Math.abs(b.spin) > 1e-4) { if (phys.boxFree(b.x, 0.35, b.z, B.half * 0.7, 0.3, B.L / 2 - 0.25, turn, skip) || !phys.boxFree(b.x, 0.35, b.z, B.half * 0.7, 0.3, B.L / 2 - 0.25, b.turn, skip)) b.turn = turn; else b.spin *= -0.2; }
    const s2 = Math.sin(b.turn), c2 = Math.cos(b.turn), dx = (-f * s2 + side * c2) * dt, dz = (-f * c2 - side * s2) * dt; b.vx = dx / dt; b.vz = dz / dt; b.speed = f; if (Math.hypot(dx, dz) < 1e-5) return;
    const y = -0.42 + B.half * 0.82; b.mover.on(true); b.mover.put(b.x, y, b.z, b.turn); b.mover.collider.setRotation(quat.set(0, Math.sin(b.turn / 2), 0, Math.cos(b.turn / 2)).multiply(level)); const got = b.mover.go(dx, 0, dz); b.x += got.x; b.z += got.z; b.mover.on(false);
    const lost = Math.hypot(dx - got.x, dz - got.z) / dt; if (lost > 0.25) { const n = got.hits[0]; if (lost > 1.2 && stage.time - b.hit > 1.2) { b.hit = stage.time; api.onHit?.(b, lost, n?.name ?? ''); } b.vx = got.x / dt; b.vz = got.z / dt; if (n) { b.vx += n.nx * Math.min(1.2, lost * 0.18); b.vz += n.nz * Math.min(1.2, lost * 0.18); } }
  };
  const api = { list, get: (id) => list.get(id), onHit: null, sea,
    tick(dt, t, near) {
      for (const b of list.values()) {
        const far = Math.hypot(b.x - near.x, b.z - near.z), B = b.spec; if (!b.driven) { b.throttle = 0; b.steer = 0; } if (b.driven || Math.hypot(b.vx, b.vz) > 0.03) move(b, dt); else { b.vx = b.vz = b.speed = 0; b.rev *= 0.95; }
        const s = Math.sin(b.turn), c = Math.cos(b.turn), l = B.L * 0.36, w = B.half * 0.7, bow = sea(b.x - s * l, b.z - c * l, t), stern = sea(b.x + s * l, b.z + c * l, t), star = sea(b.x + c * w, b.z - s * w, t), port = sea(b.x - c * w, b.z + s * w, t), fast = Math.min(1, Math.abs(b.speed) / B.top), q = 1 - Math.exp(-dt * 4);
        b.y += ((bow + stern + star + port) / 4 + fast * B.bow * 1.6 - b.y) * q; b.pitch += (Math.atan2(bow - stern, l * 2) + Math.max(0, b.speed / B.top) * B.bow * (1.5 - fast * 0.6) + (b.engine ? b.throttle - b.speed / B.top : 0) * B.bow * 0.7 - b.pitch) * q; b.roll += (Math.atan2(star - port, w * 2) + (b.spin / B.turn) * B.lean * fast - b.roll) * q;
        b.group.position.set(b.x, b.y, b.z); b.group.rotation.set(b.pitch, b.turn, b.roll); b.hull.set(b.x, b.y + 0.2, b.z, b.turn); b.group.visible = far < 330; if (far < 60) b.wave?.(t, 1 + fast * 2);
        if (b.driven && Math.abs(b.speed) > 2.4 && dt > 0) { const n = stage.quality.coarse ? 1 : 2 + Math.round(fast * 3); for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const z = -B.L * (0.12 + Math.random() * 0.2), p = b.world(e * B.half * 0.86, 0.05, z); stage.spray(p.x, p.y + 0.05, p.z, b.vx * 0.55 + e * c * (0.8 + fast * 2.4) * Math.random(), 0.7 + fast * 2.2 * Math.random(), b.vz * 0.55 - e * s * (0.8 + fast * 2.4) * Math.random(), 0.35 + Math.random() * 0.4); } }
        if (b.driven && wakeOf !== b) { wakeOf = b; wake.clear(); }
      }
      if (wakeOf) { const s = Math.sin(wakeOf.turn), c = Math.cos(wakeOf.turn); wake.mesh.visible = !stage.under; wake.tick(dt, t, stern.set(wakeOf.x + s * wakeOf.spec.L * 0.5, 0, wakeOf.z + c * wakeOf.spec.L * 0.5), s, c, Math.max(0, wakeOf.speed)); }
    }, wake };
  return api;
}
