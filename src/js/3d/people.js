import { BoxGeometry, BufferAttribute, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Euler, Group, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SkinnedMesh, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { solid, wet } from './water.js';

// Real human figures (Microsoft Rocketbox avatars, MIT licence, see /3d/people/LICENSE.txt) and the poses they take here.
// Poses are given in the person's own space, in metres: x to their left, y up, z the way they face.
const HAIR = ['visitor', 'merchant', 'shopkeeper', 'cook', 'tourist', 'laila'], CLOTH = ['elder', 'fahd'];
const V = (x, y, z) => new Vector3(x, y, z), CM = 100, SIDES = { L: 1, R: -1 };
const known = new Map(), shared = (file, color) => { const id = file; if (!known.has(id)) known.set(id, texture(file, color)); return known.get(id); }; // two people with the same face share one set of pictures
const texture = async (file, color = true) => { const m = await new TextureLoader().loadAsync(`/3d/people/${file}.webp`); if (color) m.colorSpace = SRGBColorSpace; m.anisotropy = 4; return m; };

export async function loadPerson(name) {
  const [gltf, body, head, bumps, hair, cloth] = await Promise.all([new GLTFLoader().loadAsync(`/3d/people/${name}.glb`), shared(`${name}-body`), shared(`${name}-head`), shared(`${name}-normal`, false), HAIR.includes(name) && shared(`${name}-hair`), CLOTH.includes(name) && shared(`${name}-cloth`)]);
  const root = new Group(), space = new Group(), bones = {}, byLook = new Map(); let first;
  gltf.scene.traverse((o) => { if (o.isBone) bones[o.name.replace('Bip01_', '')] = o; if (o.isSkinnedMesh) { first ??= o; const k = o.material.name.split('_').pop(); byLook.set(k, [...(byLook.get(k) ?? []), o.geometry]); } });
  const holder = first.parent.isGroup && first.parent.children.every((o) => o.isSkinnedMesh) ? first.parent : null, looks = {
    body: new MeshStandardMaterial({ color: new Color().setScalar(name === 'diver' ? 1.9 : 1), map: body, normalMap: bumps, roughness: name === 'diver' ? 0.55 : 0.82, envMapIntensity: 0.6 }),
    head: new MeshStandardMaterial({ map: head, roughness: 0.62, envMapIntensity: 0.5 }),
    opacity: new MeshStandardMaterial({ map: hair || null, alphaTest: 0.4, side: DoubleSide, roughness: 0.7 }),
    keffiyeh: new MeshStandardMaterial({ map: cloth || null, side: DoubleSide, roughness: 0.9, envMapIntensity: 0.4 }) };
  const skins = [...byLook].map(([k, list]) => { const m = new SkinnedMesh(list.length > 1 ? mergeGeometries(list) : list[0], wet(looks[k], { caustic: 0.6 })); m.bind(first.skeleton, first.bindMatrix); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.name = k; return m; });
  if (holder) { holder.clear(); holder.add(...skins); } else { const p = first.parent; p.remove(first); skins.forEach((m) => { m.position.copy(first.position); m.quaternion.copy(first.quaternion); m.scale.copy(first.scale); p.add(m); }); }
  space.add(gltf.scene); space.scale.setScalar(1 / CM); space.rotation.y = Math.PI; root.add(space);
  const rest = new Map(Object.values(bones).map((b) => [b, b.quaternion.clone()])), hipRest = bones.Pelvis.parent.position.clone();

  // ---------- where a bone is, and how it is turned, in the person's space
  const chain = (b) => { const list = []; for (let o = b; o && o !== space; o = o.parent) list.unshift(o); return list; };
  const turnOf = (b) => chain(b).reduce((q, o) => q.multiply(o.quaternion), new Quaternion());
  const frame = (b) => chain(b).reduce((m, o) => m.multiply(new Matrix4().compose(o.position, o.quaternion, o.scale)), new Matrix4());
  const at = (n) => V(0, 0, 0).setFromMatrixPosition(frame(bones[n])).divideScalar(CM);
  const setTurn = (b, q) => b.quaternion.copy(turnOf(b.parent).invert().multiply(q));
  const person = { root, bones, skins, at, name };
  person.reset = () => { for (const [b, q] of rest) b.quaternion.copy(q); bones.Pelvis.parent.position.copy(hipRest); };
  person.aim = (n, child, dir) => { const b = bones[n]; b.quaternion.copy(rest.get(b)); const q = turnOf(b), now = bones[child].position.clone().normalize().applyQuaternion(q); setTurn(b, new Quaternion().setFromUnitVectors(now, dir.clone().normalize()).multiply(q)); };
  person.turn = (n, x = 0, y = 0, z = 0) => { const b = bones[n]; b.quaternion.copy(rest.get(b)); setTurn(b, new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ')).multiply(turnOf(b))); };
  person.leg = (s, thigh, shin, foot) => { person.aim(`${s}_Thigh`, `${s}_Calf`, thigh); person.aim(`${s}_Calf`, `${s}_Foot`, shin); if (foot) person.aim(`${s}_Foot`, `${s}_Toe0`, foot); };
  // Two-bone reach: the hand goes to `goal`, the elbow bends towards `hint`.
  person.reach = (s, goal, hint) => {
    const from = at(`${s}_UpperArm`), a = bones[`${s}_Forearm`].position.length() / CM, b = bones[`${s}_Hand`].position.length() / CM, to = goal.clone().sub(from), d = Math.min(to.length(), (a + b) * 0.995); to.normalize();
    const along = (a * a - b * b + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along)), side = hint.clone().addScaledVector(to, -hint.dot(to)).normalize(), elbow = to.clone().multiplyScalar(along).addScaledVector(side, out);
    person.aim(`${s}_UpperArm`, `${s}_Forearm`, elbow); person.aim(`${s}_Forearm`, `${s}_Hand`, to.multiplyScalar(d).sub(elbow));
  };
  const basis = (f, t) => { const F = f.clone().normalize(), T = t.clone().addScaledVector(F, -t.dot(F)).normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(F, T, F.clone().cross(T))); };
  const handRest = Object.fromEntries(['L', 'R'].map((s) => [s, basis(bones[`${s}_Finger2`].position, bones[`${s}_Finger0`].position)]));
  person.hand = (s, fingers, thumb) => setTurn(bones[`${s}_Hand`], basis(fingers, thumb).multiply(handRest[s].clone().invert()));
  const hinges = {}; for (const s of ['L', 'R']) { const q = turnOf(bones[`${s}_Hand`]), T = V(0, 1, 0).applyQuaternion(handRest[s]).applyQuaternion(q).multiplyScalar(-SIDES[s]); for (const f of [1, 2, 3, 4]) for (const j of ['', '1', '2']) { const n = `${s}_Finger${f}${j}`; hinges[n] = T.clone().applyQuaternion(turnOf(bones[n]).invert()).normalize(); } const F = V(1, 0, 0).applyQuaternion(handRest[s]).applyQuaternion(q).multiplyScalar(-SIDES[s]); for (const j of ['', '1', '2']) hinges[`${s}_Finger0${j}`] = F.clone().applyQuaternion(turnOf(bones[`${s}_Finger0${j}`]).invert()).normalize(); }
  person.curl = (s, k, thumb = k * 0.5) => { for (const [n, axis] of Object.entries(hinges)) if (n[0] === s) { const b = bones[n], t = n.includes('Finger0'); b.quaternion.copy(rest.get(b)).multiply(new Quaternion().setFromAxisAngle(axis, t ? thumb * (n.endsWith('0') ? 0.5 : 0.35) : k * (n.length === 9 ? 1.05 : 1.2))); } };
  person.lift = (y, z = 0, x = 0) => { const p = V(x, y, z).multiplyScalar(CM); bones.Pelvis.parent.position.copy(hipRest); const b = bones.Pelvis.parent, m = b.parent === space ? new Matrix4() : frame(b.parent); b.position.copy(p.applyMatrix4(m.invert())); };
  // Gear placed on the standing figure stays with that bone from then on.
  person.wear = (n, o) => { o.updateMatrix(); const m = new Matrix4().makeScale(CM, CM, CM).multiply(o.matrix).premultiply(frame(bones[n]).invert()); m.decompose(o.position, o.quaternion, o.scale); bones[n].add(o); person.worn = [...(person.worn ?? []), o]; o.traverse((k) => { if (k.isMesh) { k.castShadow = true; k.frustumCulled = false; } }); return o; };
  person.space = space;
  return person;
}

// Sitting on something `seat` metres high, feet on the floor.
export function sit(p, seat, { lean = 0.08, open = 0.12 } = {}) {
  p.reset(); p.lift(seat + 0.09); p.turn('Spine', lean, 0, 0); p.turn('Spine1', lean * 0.5, 0, 0); p.turn('Neck', -lean, 0, 0);
  const thigh = p.bones.L_Calf.position.length() / CM, shin = p.bones.L_Foot.position.length() / CM, drop = Math.max(-0.5, Math.min(0.9, (seat + 0.09 - shin - 0.1) / thigh));
  for (const s of ['L', 'R']) p.leg(s, V(SIDES[s] * open, -drop, Math.sqrt(1 - drop * drop)), V(SIDES[s] * 0.03, -1, -0.02), V(SIDES[s] * 0.15, -0.55, 0.85));
}
export function stand(p, { sway = 0, bend = 0.1, wide = 0.12 } = {}) {
  p.reset(); p.lift(0.9 - bend * 0.1, 0); p.turn('Spine', 0.05 + bend * 0.3, 0, sway * -0.5); p.turn('Neck', -0.05, 0, 0);
  for (const s of ['L', 'R']) p.leg(s, V(SIDES[s] * wide - sway * 0.2, -1, bend * 1.2), V(SIDES[s] * wide * 0.4 - sway * 0.2, -1, -bend * 1.5), V(SIDES[s] * 0.25, -0.55, 0.85));
}

// Walking: `phase` runs with the distance covered, `k` 0..1 is how fast.
export function walk(p, phase, k, t = 0) {
  if (k < 0.04) { stand(p, { bend: 0.06, wide: 0.1, sway: Math.sin(t * 0.9) * 0.03 }); arms(p, Math.sin(t * 1.1) * 0.02); return; }
  p.reset(); p.lift(0.9 - 0.035 * k + Math.abs(Math.cos(phase)) * 0.03 * k); p.turn('Spine', 0.07 * k + 0.03, 0, 0); p.turn('Spine1', 0, Math.sin(phase) * 0.12 * k, 0); p.turn('Neck', -0.05, 0, 0);
  for (const s of ['L', 'R']) { const a = phase + (s === 'L' ? 0 : Math.PI), swing = Math.sin(a) * 0.52 * k, up = Math.max(0, Math.cos(a)) * k; p.leg(s, V(SIDES[s] * 0.05, -1, swing + up * 0.25), V(SIDES[s] * 0.02, -1, swing - up * 1.0 - 0.08), V(SIDES[s] * 0.15, -0.55 - up * 0.3, 0.85)); }
  arms(p, 0, Math.sin(phase) * 0.34 * k);
}
export function arms(p, sway = 0, swing = 0) { for (const s of ['L', 'R']) { const k = SIDES[s]; p.reach(s, V(k * (0.27 + sway), 0.86, 0.06 - swing * k), V(k * 0.6, 0, -1)); p.hand(s, V(k * -0.05, -1, 0.12), V(-k * 0.4, 0, 1)); p.curl(s, 0.35); } }
export function clap(p, t, base = 1.22) { const beat = Math.abs(Math.sin(t * 5.6)) * 0.13 + 0.035; for (const s of ['L', 'R']) { const k = SIDES[s]; p.reach(s, V(k * beat, base, 0.36), V(k, -0.7, 0)); p.hand(s, V(-k * 0.3, 0.6, 0.8), V(-k * 0.3, 0.9, -0.4)); p.curl(s, 0.08); } p.turn('Head', Math.sin(t * 5.6) * 0.06, Math.sin(t * 0.8) * 0.2, 0); }
// Our own simple celebration dance: knees on the beat, shoulders rolling, arms raised or clapping. It does not copy one traditional dance.
export function dance(p, t) {
  const b = t * 5.6, dip = Math.abs(Math.sin(b / 2)), side = Math.sin(b / 2), part = Math.floor(t / 4) % 3; p.reset(); p.lift(0.86 - dip * 0.055, 0, side * 0.045); p.turn('Pelvis', 0, side * 0.16, side * 0.05); p.turn('Spine', 0.05, -side * 0.12, -side * 0.10); p.turn('Spine2', 0, Math.sin(b) * 0.12, side * 0.06); p.turn('Neck', -0.04, 0, side * 0.06);
  for (const s of ['L', 'R']) { const k = SIDES[s], kick = Math.max(0, k * side) * 0.42; p.leg(s, V(k * 0.12 - side * 0.05, -1, 0.2 + dip * 0.2 + kick), V(k * 0.04 - side * 0.05, -1, -0.22 - dip * 0.24 - kick * 0.9), V(k * 0.3, -0.55, 0.85)); }
  if (part === 1) { clap(p, t, 1.42); return; }
  for (const s of ['L', 'R']) { const k = SIDES[s], w = Math.sin(b + (k > 0 ? 0 : 1.6)); if (part === 0) { p.reach(s, V(k * (0.46 + w * 0.05), 1.62 + w * 0.10, 0.2), V(k, -0.8, -0.1)); p.hand(s, V(-k * (0.3 + w * 0.3), 1, 0.2), V(-k * 0.5, 0.2, -0.8)); } else { p.reach(s, k > 0 ? V(0.5, 1.72 + w * 0.08, 0.12) : V(-0.24, 1.02, 0.1), V(k, -0.5, -0.4)); p.hand(s, k > 0 ? V(-0.2 + w * 0.3, 1, 0.1) : V(0.7, -0.4, 0.5), V(-k * 0.4, 0.3, -0.8)); } p.curl(s, 0.12); }
}

// The captain at the tiller and, if wanted, the visitor on the middle bench. Both ride with the boat.
export async function makeCrew(boat, floor, { visitor = true } = {}) {
  const [captain, guest] = await Promise.all([loadPerson('captain'), visitor && loadPerson('visitor')]), crew = { captain, guest };
  captain.root.position.set(0.47, floor, 2.16); boat.add(captain.root); if (guest) { guest.root.position.set(-0.3, floor, 0.5); boat.add(guest.root); }
  // turn: -1..1 steering, lean: how hard the boat pulls, look: where the visitor's head points
  crew.tick = (t, { turn = 0, lean = 0, look = 0, wave = 0, alone = false, music = 0 } = {}) => {
    sit(captain, 0.36, { lean: 0.1 + lean * 0.1 }); captain.turn('Spine2', 0, 0.12, 0); captain.turn('Head', 0.02, turn * 0.5 + Math.sin(t * 0.4) * 0.12, 0); captain.reach('L', V(0.42 - turn * 0.1, 0.9, -0.36), V(0.8, 0.2, -0.8)); captain.hand('L', V(-0.5, -0.15, -0.8), V(-0.6, 0.6, 0.4)); captain.curl('L', 1.15); captain.reach('R', V(-0.2, 0.55, 0.36), V(-1, 0, -0.3)); captain.hand('R', V(0.1, -0.35, 1), V(0.8, 0.4, 0)); captain.curl('R', 0.35);
    if (music) clap(captain, t, 0.98); if (!guest || alone) return; sit(guest, 0.38, { lean: 0.05 + lean * 0.12 + Math.sin(t * 1.3) * 0.01 }); guest.turn('Head', 0, look, 0); guest.reach('L', V(0.24, 0.56, 0.36), V(1, 0, -0.3)); guest.hand('L', V(-0.1, -0.35, 1), V(-0.8, 0.4, 0)); guest.curl('L', 0.35);
    if (wave) { guest.reach('R', V(-0.42 + Math.sin(t * 7) * 0.09, 1.62, 0.22), V(-1, -0.6, 0)); guest.hand('R', V(Math.sin(t * 7) * 0.35, 1, 0.1), V(0.9, 0, -0.3)); guest.curl('R', 0.08); } else { guest.reach('R', V(-0.24, 0.56, 0.36), V(-1, 0, -0.3)); guest.hand('R', V(0.1, -0.35, 1), V(0.8, 0.4, 0)); guest.curl('R', 0.35); }
  };
  crew.tick(0); return crew;
}

// ---------- scuba gear
const tube = (pts, r, m, n = 28) => new Mesh(new TubeGeometry(new CatmullRomCurve3(pts), n, r, 8), m);
function vest(p) { // the buoyancy jacket is the diver's own chest, grown outwards by two centimetres
  const src = p.skins.find((s) => s.name === 'body'), g = src.geometry.clone(), pos = g.attributes.position, nor = g.attributes.normal, J = g.attributes.skinIndex, W = g.attributes.skinWeight, list = src.skeleton.bones.map((b) => b.name), torso = (i) => { let s = 0; for (let k = 0; k < 4; k++) if (/Spine1|Spine2|Spine$/.test(list[J.getComponent(i, k)])) s += W.getComponent(i, k); return s; };
  const keep = [], idx = g.index; for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (t.every((j) => torso(j) > 0.62)) keep.push(...t); }
  const out = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { const k = 2.6 * Math.min(1, Math.max(0, (torso(i) - 0.55) * 3)); out[i * 3] = pos.getX(i) + nor.getX(i) * k; out[i * 3 + 1] = pos.getY(i) + nor.getY(i) * k; out[i * 3 + 2] = pos.getZ(i) + nor.getZ(i) * k; }
  g.setAttribute('position', new BufferAttribute(out, 3)); g.setIndex(keep);
  const m = new SkinnedMesh(g, wet(new MeshStandardMaterial({ color: new Color('#20424d'), roughness: 0.75, side: DoubleSide, normalMap: src.material.normalMap }), { caustic: 0.6 })); m.bind(src.skeleton, src.bindMatrix); m.position.copy(src.position); m.quaternion.copy(src.quaternion); m.scale.copy(src.scale); m.frustumCulled = false; m.castShadow = true; src.parent.add(m); return m;
}
function fin(side) {
  const L = 14, W = 6, pos = [], idx = [];
  for (let i = 0; i <= L; i++) for (let j = 0; j <= W; j++) { const u = i / L, k = (j / W) * 2 - 1, w = u < 0.25 ? 0.05 + u * 0.05 : 0.0625 + (u - 0.25) * 0.075 + (u > 0.9 ? -(u - 0.9) * 0.18 : 0); pos.push(k * w, 0.012 * Math.cos(k * 9.4) * (0.4 + u) - 0.01, u * 0.62 - (u > 0.9 ? Math.abs(k) * 0.02 : 0)); }
  for (let i = 0; i < L; i++) for (let j = 0; j < W; j++) { const a = i * (W + 1) + j, b = a + W + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new SphereGeometry(1, 4, 4).clone(); g.setIndex(idx); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.computeVertexNormals();
  const o = new Group(), teal = solid('#f2b705', { roughness: 0.5, side: DoubleSide }), black = solid('#15181b', { roughness: 0.6 }), pocket = new Mesh(new SphereGeometry(1, 16, 10), black);
  pocket.scale.set(0.076, 0.07, 0.19); pocket.position.set(0, 0.022, -0.055); const blade = new Group(); blade.add(new Mesh(g, teal)); blade.position.z = 0.02; blade.scale.setScalar(0.86); o.add(blade, pocket);
  for (const s of [-1, 1]) blade.add(tube([V(s * 0.05, 0, 0), V(s * 0.066, 0.004, 0.2), V(s * 0.1, 0, 0.56)], 0.007, black, 10));
  o.userData.blade = blade; o.position.set(side * 0.14, 0.035, 0.13); o.rotation.y = side * 0.24; return o;
}
export function housing() { // a small camera in a dive case with one lamp on an arm
  const o = new Group(), black = solid('#14181c', { roughness: 0.4 }), grey = solid('#9aa6ad', { roughness: 0.3, metalness: 0.6 }), red = solid('#d8402c', { roughness: 0.4 }), box = new Mesh(new BoxGeometry(0.15, 0.1, 0.075), black), port = new Mesh(new CylinderGeometry(0.042, 0.046, 0.06, 24), black), glass = new Mesh(new SphereGeometry(0.036, 20, 12, 0, 6.3, 0, 1.2), solid('#0b2b3a', { roughness: 0.05, metalness: 0.2 }));
  port.rotation.x = glass.rotation.x = Math.PI / 2; port.position.z = 0.062; glass.position.z = 0.072;
  const back = new Mesh(new BoxGeometry(0.1, 0.07, 0.004), solid('#3fb6d8', { roughness: 0.2, emissive: new Color('#0c4a60') })); back.position.z = -0.04;
  const knob = new Mesh(new CylinderGeometry(0.012, 0.012, 0.02, 12), red); knob.position.set(-0.05, 0.058, 0);
  const lamp = new Mesh(new CylinderGeometry(0.034, 0.026, 0.09, 18), grey); lamp.rotation.x = Math.PI / 2; lamp.position.set(0.17, 0.14, 0.03); const bulb = new Mesh(new CylinderGeometry(0.03, 0.03, 0.006, 18), solid('#fff8e0', { emissive: new Color('#ffe9b0'), emissiveIntensity: 0.7 })); bulb.rotation.x = Math.PI / 2; bulb.position.set(0.17, 0.14, 0.076);
  const grips = [-1, 1].map((s) => tube([V(s * 0.075, -0.045, -0.01), V(s * 0.115, -0.03, -0.015), V(s * 0.115, 0.04, -0.015), V(s * 0.075, 0.05, -0.01)], 0.011, black, 12));
  o.add(box, port, glass, back, knob, lamp, bulb, ...grips, tube([V(0.11, 0.045, -0.01), V(0.18, 0.08, -0.02), V(0.17, 0.13, 0.01)], 0.007, grey, 12)); o.userData.bulb = bulb; return o;
}
export const makeDiver = async () => gearUp(await loadPerson('diver'));
// Dresses any figure for a dive. The figure must stand in its rest pose.
export function gearUp(p) {
  const black = solid('#121517', { roughness: 0.55 }), steel = solid('#c4ccd0', { roughness: 0.25, metalness: 0.8 }), yellow = solid('#f2c21a', { roughness: 0.38 });
  (p.worn ??= []).push(vest(p));
  const tank = new Group(), body = new Mesh(new LatheGeometry([[0, 0], [0.07, 0.004], [0.088, 0.03], [0.09, 0.08], [0.09, 0.48], [0.075, 0.545], [0.03, 0.575], [0.02, 0.6], [0, 0.6]].map(([x, y]) => new Vector2(x, y)), 26), yellow), boot = new Mesh(new CylinderGeometry(0.093, 0.093, 0.09, 24), black), valve = new Mesh(new CylinderGeometry(0.018, 0.018, 0.12, 12), steel), first = new Mesh(new CylinderGeometry(0.03, 0.03, 0.06, 16), steel);
  boot.position.y = 0.05; valve.rotation.z = Math.PI / 2; valve.position.y = 0.62; first.position.set(0, 0.63, 0.04); tank.add(body, boot, valve, first);
  for (const y of [0.2, 0.42]) { const s = new Mesh(new TorusGeometry(0.093, 0.008, 6, 26), black); s.scale.z = 3; s.rotation.x = Math.PI / 2; s.position.y = y; tank.add(s); }
  tank.position.set(0, 0.92, -0.235); tank.rotation.x = -0.05; p.wear('Spine1', tank);
  // mask, strap and mouthpiece, fitted to the face
  const eye = p.at('LEye').add(p.at('REye')).multiplyScalar(0.5), mouth = p.at('MBottomLip'), mask = new Group(), skirt = new Mesh(new TorusGeometry(0.058, 0.012, 10, 34), black), glass = new Mesh(new SphereGeometry(0.057, 26, 12, 0, 6.3, 0, 1.57), wet(new MeshStandardMaterial({ color: new Color('#7fd3e6'), roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.34, envMapIntensity: 2.4 })));
  skirt.scale.set(1.28, 0.78, 2.1); glass.scale.set(1.27, 0.2, 0.77); glass.rotation.x = Math.PI / 2; glass.position.z = 0.02; mask.add(skirt, glass); const nose = new Mesh(new SphereGeometry(0.021, 14, 10), black); nose.scale.set(1, 1.3, 1.1); nose.position.set(0, -0.034, 0.018); mask.add(nose); mask.position.copy(eye).add(V(0, -0.006, 0.036)); p.wear('Head', mask);
  const strap = new Mesh(new TorusGeometry(0.1, 0.009, 6, 40), black); strap.scale.set(0.86, 1.14, 2.2); strap.rotation.x = Math.PI / 2 - 0.08; strap.position.copy(eye).add(V(0, 0.006, -0.078)); p.wear('Head', strap);
  const reg = new Group(), puck = new Mesh(new CylinderGeometry(0.034, 0.038, 0.03, 24), black), ring = new Mesh(new TorusGeometry(0.034, 0.004, 8, 24), yellow); puck.rotation.x = Math.PI / 2; ring.position.z = 0.016; reg.add(puck, ring); reg.position.copy(mouth).add(V(0, -0.004, 0.034)); p.wear('Head', reg);
  // hoses follow the bones every frame, so they stay joined when the head turns
  const hose = tube([V(0, 0, 0), V(0, 1, 0), V(0, 2, 0)], 0.009, black, 20); p.space.add(hose); p.worn.push(hose); hose.frustumCulled = false; p.regulator = reg; p.tank = tank;
  p.fins = ['L', 'R'].map((s) => p.wear(`${s}_Foot`, fin(SIDES[s])));
  p.camera = housing(); p.space.add(p.camera); p.worn.push(p.camera); p.camera.scale.setScalar(CM); p.camera.traverse((o) => { o.frustumCulled = false; });
  const inSpace = (o, v) => { let q = v.clone(); for (let n = o; n && n !== p.space; n = n.parent) { n.updateMatrix(); q = q.applyMatrix4(n.matrix); } return q; };
  p.joinHose = () => { const a = inSpace(p.tank, V(0.02, 0.63, 0.05)), b = inSpace(p.regulator, V(-0.034, 0, 0)), chestR = p.at('R_Clavicle').multiplyScalar(CM); hose.geometry.dispose(); hose.geometry = new TubeGeometry(new CatmullRomCurve3([a, a.clone().lerp(chestR, 0.7).add(V(-13, 9, 0)), chestR.clone().add(V(-14, 6, 10)), b.clone().add(V(-9, -3, 0)), b]), 22, 0.95, 7); };
  // Swimming: body flat, slow flutter kicks from the hip, camera held out in front. `kick` 0..1 is effort, `look` tips the head.
  p.swim = (t, { kick = 0.4, roll = 0, bend = 0, shoot = 0 } = {}) => {
    p.reset(); p.turn('Pelvis', 1.35, 0, roll); p.turn('Spine', -0.08 - bend * 0.25, 0, roll * 0.4); p.turn('Spine1', -0.12 - bend * 0.2, 0, 0); p.turn('Neck', -0.42, 0, 0); p.turn('Head', -0.62, 0, 0);
    // the figure stands upright in its rest pose, so "forward while lying" is +z and "down" is -y
    [['L', 0], ['R', Math.PI]].forEach(([s, f], i) => { const w = Math.sin(t * (2.2 + kick * 3.2) + f), lag = Math.sin(t * (2.2 + kick * 3.2) + f - 0.9), a = 0.1 + kick * 0.3; p.leg(s, V(SIDES[s] * 0.07, w * a + 0.02, -1), V(SIDES[s] * 0.04, lag * a * 1.1 + 0.16 * (1 - kick * 0.4), -1), V(SIDES[s] * 0.06, lag * a * 1.2 - 0.12, -1)); p.fins[i].userData.blade.rotation.x = -Math.cos(t * (2.2 + kick * 3.2) + f - 0.9) * a * 0.9; });
    const chest = p.at('Spine2'), c = V(0, chest.y - 0.12 + shoot * 0.09, chest.z + 0.66 - shoot * 0.1); p.camera.position.copy(c).multiplyScalar(CM); p.camera.rotation.x = shoot * -0.1;
    for (const s of ['L', 'R']) { const k = SIDES[s]; p.reach(s, c.clone().add(V(k * 0.15, -0.025, -0.085)), V(k * 0.75, -0.7, 0)); p.hand(s, V(-k * 0.25, 0.1, 1), V(-k * 0.35, 1, 0)); p.curl(s, 0.95); }
    p.joinHose();
  };
  return p;
}
