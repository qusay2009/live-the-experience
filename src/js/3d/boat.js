import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { solid, wet } from './water.js';
import { paint } from './textures.js';

// The open wooden boats in Aqaba's harbour: red hull, turquoise rail and inside, outboard motor, name painted by hand. Bow points to -z. 6.6 m long.
export const LENGTH = 6.6, FLOOR = 0.12;
const half = (u) => 1.02 * Math.min(1, 0.80 + 0.35 * Math.sin(Math.PI * Math.min(u * 1.15, 1))) * (1 - Math.max(0, (u - 0.42) / 0.58) ** 2.4); // u: 0 stern, 1 bow
const sheer = (u) => 0.62 + 0.10 * (1 - u) ** 2 + 0.55 * Math.max(0, u - 0.35) ** 1.7;
const keel = (u) => -0.34 + 0.80 * Math.max(0, (u - 0.66) / 0.34) ** 2.3;

function shell(inset, floor) {
  const L = 64, S = 20, pos = [], uv = [], index = [];
  for (let i = 0; i <= L; i++) {
    const u = i / L, b = Math.max(0.012, half(u) - inset), top = sheer(u), bot = Math.max(floor ?? -9, keel(u) + inset);
    for (let j = 0; j <= S; j++) { const s = (j / S) * 2 - 1, q = Math.abs(s), y = bot + (top - bot) * q ** 2.3; pos.push(Math.sign(s) * b * Math.min(1, q ** 0.62) * (0.86 + 0.14 * q), Math.min(y, top), LENGTH / 2 - u * (LENGTH - inset * 2) - inset); uv.push(u * 4, (y + 0.34) / 1.3); }
  }
  for (let i = 0; i < L; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
const rail = (dy, r, color, from = 0, to = 1, out = 0.02) => {
  const side = (s) => { const pts = []; for (let i = 0; i <= 20; i++) { const u = from + (to - from) * (i / 20); pts.push(new Vector3(s * (half(u) + out), sheer(u) + dy, LENGTH / 2 - u * LENGTH)); } return new Mesh(new TubeGeometry(new CatmullRomCurve3(pts), 40, r, 7), solid(color, { roughness: 0.45 })); };
  return [side(1), side(-1)];
};
// Lettering that lies on the curved side of the hull. side: 1 = starboard (+x), -1 = port.
function lettering(side, u0, u1, y0, y1) {
  const N = 24, pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= 3; j++) {
    const u = u0 + (u1 - u0) * (i / N), y = y0 + (y1 - y0) * (j / 3) + (sheer(u) - sheer(u0)) * 0.9, top = sheer(u), bot = keel(u), q = Math.max(0, Math.min(1, (y - bot) / (top - bot))) ** (1 / 2.3), x = half(u) * Math.min(1, q ** 0.62) * (0.86 + 0.14 * q) + 0.006;
    pos.push(side * x, y, LENGTH / 2 - u * LENGTH); uv.push(side > 0 ? i / N : 1 - i / N, j / 3);
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const sign = (lines, w = 1024, h = 200) => paint(w, h, (g) => { // brush lettering: a dark drop shadow, white paint, a few worn spots
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
  lines.forEach(([text, x, y, size, fill]) => { g.font = `900 ${size}px "Cairo Variable", Cairo, Tahoma, sans-serif`; g.fillStyle = 'rgba(30,5,0,.75)'; g.fillText(text, x + 5, y + 5); g.fillStyle = fill; g.fillText(text, x, y); });
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.globalAlpha = 0.35; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 1.5); }
});
export const NAMES = ['أبو الليل', 'قصي الرياطي'];

export function makeBoat({ named = true, hull: hullColor = '#8f2c22', trim = '#0f9aa0' } = {}) {
  const boat = new Group(), byMat = new Map(), at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };
  const put = (mat, ...list) => byMat.set(mat, [...(byMat.get(mat) ?? []), ...list.map((g) => { const k = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(k.attributes)) if (!['position', 'normal', 'uv'].includes(n)) k.deleteAttribute(n); return k; })]);
  const mat = (color, props) => solid(color, { envMapIntensity: 0.7, ...props });
  const planks = (base, line, step = 32) => paint(512, 512, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '40,15,0'},${0.03 + Math.random() * 0.05})`; g.fillRect(Math.random() * 512, Math.random() * 512, 30 + Math.random() * 120, 1); }
    for (let y = 0; y < 512; y += step) { g.fillStyle = line; g.fillRect(0, y, 512, 2.5); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, y + 3, 512, 1.5); }
  });
  const hull = paint(1024, 512, (g) => { // painted from the keel (bottom) up to the rail: weathered paint over planks
    g.fillStyle = hullColor; g.fillRect(0, 0, 1024, 512); const wet0 = g.createLinearGradient(0, 512, 0, 300); wet0.addColorStop(0, 'rgba(10,20,18,.75)'); wet0.addColorStop(1, 'rgba(10,20,18,0)'); g.fillStyle = wet0; g.fillRect(0, 300, 1024, 212);
    g.fillStyle = trim; g.fillRect(0, 0, 1024, 92); g.fillStyle = '#efe8d8'; g.fillRect(0, 92, 1024, 13);
    for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(${i % 3 ? '20,5,0' : '255,235,215'},${0.02 + Math.random() * 0.06})`; g.fillRect(Math.random() * 1024, Math.random() * 512, 20 + Math.random() * 130, 1 + Math.random()); }
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(214,190,160,${0.1 + Math.random() * 0.25})`; g.beginPath(); g.ellipse(Math.random() * 1024, 110 + Math.random() * 260, 2 + Math.random() * 12, 1 + Math.random() * 3, 0, 0, 7); g.fill(); }
    for (let y = 50; y < 512; y += 46) { g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(0, y, 1024, 2.5); g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(0, y + 3, 1024, 2); }
  });
  hull.wrapS = 1000; hull.repeat.set(0.5, 1);
  put(wet(new MeshStandardMaterial({ map: hull, bumpMap: hull, bumpScale: 0.6, roughness: 0.34, envMapIntensity: 0.9, side: DoubleSide })), shell(0));
  const inside = planks('#4fb3b2', 'rgba(10,60,65,.55)', 42); inside.wrapS = 1000; put(wet(new MeshStandardMaterial({ map: inside, roughness: 0.62, envMapIntensity: 0.5, side: DoubleSide })), shell(0.075, FLOOR - 0.06));
  const wood = wet(new MeshStandardMaterial({ map: planks('#a87a48', 'rgba(45,22,5,.6)', 64), roughness: 0.55, envMapIntensity: 0.5, side: DoubleSide })), white = mat('#f1eee6', { roughness: 0.35 }), black = mat('#16191c', { roughness: 0.28 }), steel = mat('#c2cad0', { metalness: 0.85, roughness: 0.25 }), teal = mat(trim, { roughness: 0.36 }), rope = mat('#d3c096', { roughness: 1 }), blue = mat('#1f5f9c', { roughness: 0.5 }), orange = mat('#f0652b', { roughness: 0.7 });
  put(teal, ...rail(0.012, 0.052, trim).map((o) => o.geometry)); put(white, ...rail(-0.17, 0.02, '#fff', 0, 1, 0.004).map((o) => o.geometry)); put(steel, ...rail(0.075, 0.013, '#fff', 0.62, 0.96, -0.05).map((o) => o.geometry));
  // ribs, floor boards, benches with cushions
  for (let i = 0; i < 9; i++) { const u = 0.08 + i * 0.09, b = half(u) - 0.085, pts = []; for (let k = -8; k <= 8; k++) { const s = k / 8, qv = Math.abs(s); pts.push(new Vector3(Math.sign(s) * b * Math.min(1, qv ** 0.62) * (0.86 + 0.14 * qv), Math.max(FLOOR - 0.02, keel(u) + (sheer(u) - keel(u)) * qv ** 2.3) - 0.005, LENGTH / 2 - u * LENGTH)); } put(teal, new TubeGeometry(new CatmullRomCurve3(pts), 26, 0.02, 5)); }
  { const N = 20, P = [], I = [], U = [], b = half(0), top = sheer(0), bot = keel(0); for (let j = 0; j <= N; j++) { const s = (j / N) * 2 - 1, qv = Math.abs(s); P.push(Math.sign(s) * b * Math.min(1, qv ** 0.62) * (0.86 + 0.14 * qv), bot + (top - bot) * qv ** 2.3, LENGTH / 2 - 0.01, Math.sign(s) * b * Math.min(1, qv ** 0.62) * (0.86 + 0.14 * qv), top, LENGTH / 2 - 0.01); U.push(0, 0, 0, 1); if (j) I.push(j * 2 - 2, j * 2, j * 2 - 1, j * 2 - 1, j * 2, j * 2 + 1); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(U), 2)); g.setIndex(I); g.computeVertexNormals(); put(mat(trim, { roughness: 0.36, side: DoubleSide }), g); } put(wood, at(new BoxGeometry(1.12, 0.035, 4.1), 0, FLOOR, 0.8), at(new BoxGeometry(1.7, 0.05, 0.12), 0, sheer(0) + 0.01, LENGTH / 2 - 0.04));
  for (const [z, w] of [[2.2, 1.62], [0.55, 1.72], [-1.25, 1.36]]) { put(wood, at(new RoundedBoxGeometry(w, 0.055, 0.4, 2, 0.015), 0, 0.445, z), at(new BoxGeometry(0.05, 0.3, 0.3), 0, 0.28, z)); if (z > -1) put(blue, at(new RoundedBoxGeometry(w * 0.9, 0.05, 0.36, 3, 0.022), 0, 0.49, z)); }
  // small deck that closes the bow
  const deck = new BufferGeometry(), tipZ = -LENGTH / 2, backZ = LENGTH / 2 - 0.8 * LENGTH, w = half(0.8) - 0.03;
  deck.setAttribute('position', new BufferAttribute(new Float32Array([-w, sheer(0.8) + 0.01, backZ, w, sheer(0.8) + 0.01, backZ, 0, sheer(0.9) + 0.09, (tipZ + backZ) / 2, -half(0.9), sheer(0.9), (tipZ + backZ) / 2, half(0.9), sheer(0.9), (tipZ + backZ) / 2, 0, sheer(1) + 0.02, tipZ - 0.02]), 3));
  deck.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0.5, 0.5, 0.1, 0.5, 0.9, 0.5, 0.5, 1]), 2)); deck.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 3, 2, 5, 2, 4, 5]); deck.computeVertexNormals(); put(wood, deck);
  put(steel, at(new CylinderGeometry(0.03, 0.035, 0.16, 12), 0, sheer(0.9) + 0.15, (tipZ + backZ) / 2), at(new CylinderGeometry(0.018, 0.018, 0.22, 10), 0, sheer(0.9) + 0.18, (tipZ + backZ) / 2, 0, 0, Math.PI / 2));
  // outboard motor: cowl, shaft, bracket, propeller, tiller
  const M = LENGTH / 2 + 0.24; put(black, at(new RoundedBoxGeometry(0.34, 0.42, 0.56, 6, 0.12), 0, 1.02, M, 0.06), at(new CylinderGeometry(0.15, 0.12, 0.2, 18), 0, 0.76, M), at(new BoxGeometry(0.11, 0.9, 0.19), 0, 0.3, M + 0.02), at(new LatheGeometry([[0, -0.3], [0.05, -0.24], [0.062, 0], [0.045, 0.2], [0, 0.28]].map(([x, y]) => new Vector2(x, y)), 14), 0, -0.2, M + 0.04, Math.PI / 2));
  put(steel, at(new RoundedBoxGeometry(0.345, 0.05, 0.565, 2, 0.02), 0, 0.93, M, 0.06), at(new BoxGeometry(0.24, 0.34, 0.12), 0, 0.62, LENGTH / 2 + 0.06), ...[0, 1, 2].map((i) => at(new BoxGeometry(0.045, 0.15, 0.012), 0, 0.08, 0).rotateZ(i * 2.094).translate(0, -0.2, M + 0.33)));
  put(black, at(new CylinderGeometry(0.02, 0.026, 0.9, 12), 0, 0.97, 2.98, 1.5), at(new CylinderGeometry(0.03, 0.03, 0.16, 14), 0, 1.0, 2.58, 1.5));
  // what a real boat carries: fuel tank, cooler, life jackets, fenders, rope, life ring
  put(mat('#c22a1e', { roughness: 0.4 }), at(new RoundedBoxGeometry(0.42, 0.24, 0.3, 4, 0.05), -0.42, 0.26, 1.6)); put(black, at(new CylinderGeometry(0.045, 0.045, 0.05, 14), -0.42, 0.4, 1.6), new TubeGeometry(new CatmullRomCurve3([new Vector3(-0.3, 0.39, 1.65), new Vector3(-0.15, 0.2, 2.1), new Vector3(-0.1, 0.4, 2.9), new Vector3(0, 0.8, M - 0.1)]), 20, 0.012, 6));
  put(blue, at(new RoundedBoxGeometry(0.62, 0.34, 0.42, 4, 0.03), 0.42, 0.31, -0.35)); put(white, at(new RoundedBoxGeometry(0.65, 0.08, 0.45, 4, 0.03), 0.42, 0.52, -0.35));
  for (const [x, z, r] of [[-0.42, -0.5, 0.2], [-0.45, -0.72, -0.1]]) put(orange, at(new RoundedBoxGeometry(0.36, 0.1, 0.5, 4, 0.045), x, 0.21 + (z < -0.6 ? 0.09 : 0), z, 0.08, r)); for (const x of [-0.5, -0.36]) put(black, at(new BoxGeometry(0.03, 0.104, 0.505), x, 0.212, -0.5, 0.08, 0.2));
  for (const [s, u] of [[1, 0.51], [-1, 0.51], [1, 0.055], [-1, 0.055]]) { const x = s * (half(u) + 0.1), z = LENGTH / 2 - u * LENGTH; put(white, at(new LatheGeometry([[0, 0], [0.05, 0.015], [0.075, 0.07], [0.075, 0.36], [0.05, 0.42], [0, 0.44]].map(([a, b]) => new Vector2(a, b)), 16), x, 0.12, z)); put(rope, at(new CylinderGeometry(0.008, 0.008, 0.2, 5), x - s * 0.02, 0.62, z)); }
  for (let i = 0; i < 6; i++) put(rope, at(new TorusGeometry(0.22 - (i % 3) * 0.03, 0.017, 7, 30), 0, FLOOR + 0.04 + i * 0.026, -2.05, Math.PI / 2)); put(orange, at(new TorusGeometry(0.26, 0.058, 12, 32), 0, 0.5, -1.78, 0.35)); put(white, ...[0, 1, 2, 3].map((i) => at(new BoxGeometry(0.13, 0.13, 0.13), 0, 0.26, 0).rotateZ(i * Math.PI / 2 + 0.785).rotateX(0.35).translate(0, 0.5, -1.78)));
  // the flag of Jordan on a short staff at the stern
  put(steel, at(new CylinderGeometry(0.012, 0.014, 1.25, 8), -0.72, 1.2, LENGTH / 2 - 0.12)); const cloth = paint(256, 128, (x) => { ['#111', '#fff', '#0a7a3d'].forEach((f, i) => { x.fillStyle = f; x.fillRect(0, i * 42.7, 256, 43); }); x.fillStyle = '#ce1126'; x.beginPath(); x.moveTo(0, 0); x.lineTo(128, 64); x.lineTo(0, 128); x.fill(); x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 - 1.57, r = i % 2 ? 5 : 12; x.lineTo(42 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.fill(); });
  const flag = new Mesh(new PlaneGeometry(0.62, 0.31, 12, 3).translate(0.31, 0, 0), wet(new MeshStandardMaterial({ map: cloth, side: DoubleSide, roughness: 0.8 }))); flag.position.set(-0.72, 1.66, LENGTH / 2 - 0.12); flag.rotation.y = -1.3; boat.add(flag); const flat = flag.geometry.attributes.position.array.slice();

  for (const [m, list] of byMat) { const o = new Mesh(mergeGeometries(list), m); o.castShadow = o.receiveShadow = true; boat.add(o); }
  if (named) {
    const paintOn = (map) => wet(new MeshStandardMaterial({ map, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, side: DoubleSide })), first = paintOn(sign([[NAMES[0], 512, 100, 168, '#fff8e8']])), second = paintOn(sign([[NAMES[1], 512, 100, 150, '#ffe08a']]));
    for (const s of [1, -1]) { boat.add(new Mesh(lettering(s, 0.56, 0.86, 0.2, 0.5), first), new Mesh(lettering(s, 0.1, 0.46, 0.13, 0.43), second)); }
    NAMES[0].split(' ').forEach((word, i) => { const back = new Mesh(new PlaneGeometry(0.52, 0.26), paintOn(sign([[word, 256, 128, 190, '#fff8e8']], 512, 256))); back.position.set(i ? -0.47 : 0.47, 0.42, LENGTH / 2 + 0.012); boat.add(back); }); // either side of the motor
  }
  boat.userData.wave = (t, wind = 1) => { const p = flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = flat[i * 3]; p.setZ(i, Math.sin(x * 11 - t * (6 + wind * 3)) * x * 0.11); p.setY(i, flat[i * 3 + 1] - x * 0.12 / wind); } p.needsUpdate = true; };
  return boat;
}
// A light copy for the boats lying at the beach: same shape, one draw call for each of a few materials.
export const mooredBoats = (scene, list) => { const kinds = [makeBoat({ named: false }), makeBoat({ named: false, hull: '#e9e6dd', trim: '#1f6fb0' }), makeBoat({ named: false, hull: '#1d6f86', trim: '#f0c14b' })]; return list.map(([x, z, turn], i) => { const b = kinds[i % 3].clone(); b.position.set(x, 0, z); b.rotation.y = turn; b.traverse((o) => { o.castShadow = false; }); scene.add(b); return b; }); };
// Rides the waves: height from the middle, pitch and roll from the slope along and across.
export function float(boat, height, t, dt, { heel = 0, trim = 0, sink = 0 } = {}) {
  const a = boat.rotation.y, s = Math.sin(a), c = Math.cos(a), { x, z } = boat.position, k = 1 - Math.exp(-dt * 5);
  const bow = height(x - s * 2.4, z - c * 2.4, t), stern = height(x + s * 2.4, z + c * 2.4, t), right = height(x + c * 0.9, z - s * 0.9, t), left = height(x - c * 0.9, z + s * 0.9, t);
  boat.rotation.order = 'YXZ';
  boat.position.y += ((bow + stern + right + left) / 4 - sink - boat.position.y) * k;
  boat.rotation.x += (Math.atan2(bow - stern, 4.8) + trim - boat.rotation.x) * k; boat.rotation.z += (Math.atan2(right - left, 1.8) * 0.75 + heel - boat.rotation.z) * k;
}
