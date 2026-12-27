import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shoreZ, solid, wet } from './water.js';
import { fbm, noise, paint, random } from './textures.js';

// The Great Arab Revolt Plaza as you meet it from the sea: quay, paved square, two curved arcades, the 130 m flagpole,
// the beach and its palms to the left, a jetty and a breakwater to the right, and the town behind.
// Modelled from photographs. Distances are close to life, but this is a drawn scene, not a survey.
export const POLE = new Vector3(6, 0, -186), JETTY = { x: 96, tip: -106, z: -150 }, QUAY = { x0: -50, x1: 62, z: -150, top: 1.7 }, BERTH = new Vector3(JETTY.x - 3.6, 0, JETTY.tip - 6);
const T = 1000, up = new Vector3(0, 1, 0), m4 = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), c = new Color();
const rep = (t, x = 1, y = 1) => { t.wrapS = t.wrapT = T; t.repeat.set(x, y); return t; };
const skin = (map, props) => wet(new MeshStandardMaterial({ map, roughness: 0.9, envMapIntensity: 0.35, ...props }));
export const ground = (z) => 1.7 + Math.max(0, -z - 240) * 0.034;

const many = (g, mat, list, tones) => { // list of [x, y, z, sx, sy, sz, turn]
  const mesh = new InstancedMesh(g, mat, list.length);
  list.forEach(([x, y, z, a, b, d, t = 0], i) => { mesh.setMatrixAt(i, m4.compose(p.set(x, y, z), q.setFromAxisAngle(up, t), s.set(a, b, d))); if (tones) mesh.setColorAt(i, c.set(tones[i % tones.length])); });
  mesh.frustumCulled = false; return mesh;
};
const speckle = (g, w, h, n, tones, r, big = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = tones[i % tones.length]; const k = 0.5 + r() * big; g.fillRect(r() * w, r() * h, k, k); } };

function facade(r, floors, bays, wall) {
  return paint(256, 256, (g) => {
    g.fillStyle = wall; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, 1600, ['rgba(90,70,50,.07)', 'rgba(255,255,255,.10)'], r, 5);
    const H = 256 / floors, W = 256 / bays;
    for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
      const x = b * W + W * 0.22, y = f * H + H * 0.26, w = W * 0.56, h = H * 0.5, balcony = (b * 7 + floors) % 3 === 0;
      g.fillStyle = 'rgba(60,45,35,.25)'; g.fillRect(x - 2, y - 3, w + 5, h + 5); g.fillStyle = r() > 0.35 ? '#2d3a42' : '#4c5a60'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(190,215,225,.28)'; g.fillRect(x, y, w * 0.45, h * 0.5);
      if (balcony) { g.fillStyle = 'rgba(40,30,25,.45)'; g.fillRect(x - 5, y + h, w + 10, 4); g.fillStyle = 'rgba(250,246,236,.95)'; g.fillRect(x - 6, y + h * 0.55, w + 12, h * 0.42); }
      if (r() > 0.75) { g.fillStyle = '#d9d8d2'; g.fillRect(x + w + 1, y + h * 0.6, 7, 6); }
    }
    g.fillStyle = 'rgba(70,55,40,.35)'; g.fillRect(0, 0, 256, 3);
  });
}
// Buildings use the photo-like wall on their four sides and a plain roof.
function block() { const g = new BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); const uv = g.attributes.uv; for (let i = 8; i < 16; i++) uv.setXY(i, 0.02, 0.02); return g; }

function frondMap() {
  return paint(512, 128, (g) => {
    g.lineCap = 'round';
    for (const side of [-1, 1]) for (let i = 0; i < 92; i++) { const x = 26 + i * 5.1, L = 60 * Math.sin(Math.PI * Math.min(1, 0.18 + (i / 92) * 0.86)) ** 0.6; g.strokeStyle = ['#5d7434', '#6f8740', '#4b6230', '#86984f'][(i * 3 + (side > 0 ? 1 : 0)) % 4]; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + 14, 64 + side * L * 0.55, x + 32, 64 + side * L); g.stroke(); }
    g.strokeStyle = '#a39a5a'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 64); g.lineTo(505, 64); g.stroke();
  });
}
// A date palm: ringed trunk, some forty arching fronds, the oldest ones dry and hanging.
function palm(r, low) {
  const trunk = new CylinderGeometry(0.17, 0.25, 1, low ? 7 : 10, 14); trunk.translate(0, 0.5, 0); const P = trunk.attributes.position;
  for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = 1 + 0.13 * Math.sin(y * 95) + 0.05 * noise(y * 40, P.getX(i) * 9, 1); P.setX(i, P.getX(i) * k + 0.25 * y * y); P.setZ(i, P.getZ(i) * k); } trunk.computeVertexNormals();
  const parts = [], n = low ? 24 : 42;
  for (let i = 0; i < n; i++) {
    const lift = 1.25 - (i / n) * 1.95 + (r() - 0.5) * 0.2, len = 3.1 + r() * 0.8, seg = 7, g = new PlaneGeometry(1, 1, seg, 2), a = g.attributes.position, uv = g.attributes.uv; let x = 0, y = 0, ang = lift, prev = 0;
    const path = Array.from({ length: seg + 1 }, (_, k) => { const d = (k / seg - prev) * len; prev = k / seg; if (k) { x += Math.cos(ang) * d; y += Math.sin(ang) * d; ang -= 0.21 + (k / seg) * 0.16; } return [x, y]; });
    for (let j = 0; j < a.count; j++) { const k = Math.round(uv.getX(j) * seg), v = uv.getY(j) - 0.5; a.setXYZ(j, path[k][0], path[k][1] - Math.abs(v) * 0.34, v * 1.05); }
    g.rotateY(i * 2.39996 + r() * 0.3); g.computeVertexNormals(); const N = g.attributes.normal; for (let j = 0; j < N.count; j++) { p.set(N.getX(j), Math.abs(N.getY(j)) + 0.7, N.getZ(j)).normalize(); N.setXYZ(j, p.x, p.y, p.z); }
    const dry = lift < -0.45, col = new Float32Array(a.count * 3); for (let j = 0; j < a.count; j++) { c.set(dry ? '#b28f58' : lift > 0.7 ? '#e6f0b8' : '#ffffff').multiplyScalar(0.65 + 0.35 * uv.getX(j)); c.toArray(col, j * 3); } g.setAttribute('color', new BufferAttribute(col, 3)); parts.push(g);
  }
  return [trunk, mergeGeometries(parts)];
}
function bush(r, low) { // round shade tree: cards of leaves standing on a ball
  const parts = [], n = low ? 40 : 80; for (let i = 0; i < n; i++) { const g = new PlaneGeometry(0.62, 0.62), y = 1 - (i / n) * 1.7, R = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4; p.set(Math.cos(a) * R, y, Math.sin(a) * R); q.setFromUnitVectors(new Vector3(0, 0, 1), p.clone().add(new Vector3(r() - 0.5, r() - 0.5, r() - 0.5)).normalize()); g.applyQuaternion(q); g.translate(p.x * 0.78, p.y * 0.62 + 1.5, p.z * 0.78); const N = g.attributes.normal; for (let j = 0; j < 4; j++) N.setXYZ(j, p.x * 0.7, 0.75, p.z * 0.7); parts.push(g); }
  return mergeGeometries(parts);
}
function rock(seed) { const g = new IcosahedronGeometry(1, 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const k = 0.8 + 0.42 * noise(p.x * 1.5 + seed, p.y * 1.5, p.z * 1.5) + 0.1 * noise(p.x * 5, p.y * 5 + seed, p.z * 5); P.setXYZ(i, p.x * k, p.y * k * 0.72, p.z * k); } g.computeVertexNormals(); return g; }

function arcade(stone, plain) { // half a ring of columns with a heavy cornice, open towards the square
  const o = new Group(), arc = 3.6, from = -arc / 2, lathe = (pts, mat) => { const m = new Mesh(new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 40, from, arc), mat); o.add(m); return m; };
  lathe([[9.2, 0], [9.2, 9.6]], skin(rep(paint(512, 256, (g) => { g.fillStyle = '#d8c39a'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 9; i++) { const x = i * 57 + 8; g.fillStyle = '#54432f'; g.beginPath(); g.moveTo(x, 256); g.lineTo(x, 110); g.arc(x + 20, 110, 20, Math.PI, 0); g.lineTo(x + 40, 256); g.fill(); g.fillStyle = '#3b3127'; g.fillRect(x + 8, 28, 24, 34); } })), { side: DoubleSide }));
  lathe([[9, 8.2], [13.2, 8.2], [13.2, 8.8], [13.6, 9], [13.6, 9.7], [13.1, 9.9], [13.1, 10.9], [12.6, 10.9], [12.6, 9.9], [9, 9.9]], stone).material.side = DoubleSide;
  lathe([[9, 0], [14, 0], [14, 0.35], [9, 0.35]], stone);
  const cols = [], caps = [], n = 13; for (let i = 0; i < n; i++) { const a = from + (arc * (i + 0.5)) / n, x = Math.sin(a) * 12.5, z = Math.cos(a) * 12.5; cols.push([x, 0.35, z, 1, 7.4, 1, a]); caps.push([x, 7.75, z, 1.25, 0.5, 1.25, a], [x, 0.35, z, 1.25, 0.45, 1.25, a]); }
  const shaft = new CylinderGeometry(0.42, 0.5, 1, 14); shaft.translate(0, 0.5, 0); const cap = new BoxGeometry(1, 1, 1); cap.translate(0, 0.5, 0); o.add(many(shaft, plain, cols), many(cap, plain, caps));
  return o;
}

export function makeShore(low, photo) {
  const shore = new Group(), r = random(77), add = (g, mat, x = 0, y = 0, z = 0) => { const o = new Mesh(g, mat); o.position.set(x, y, z); shore.add(o); return o; };
  const stone = skin(rep(paint(256, 256, (g) => { g.fillStyle = '#dcc9a2'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, 2400, ['rgba(120,90,50,.13)', 'rgba(255,250,235,.22)'], r, 3); g.strokeStyle = 'rgba(110,84,50,.22)'; for (let y = 0; y < 256; y += 32) { g.strokeRect(-1, y, 260, 32); for (let x = (y / 32) % 2 ? 32 : 0; x < 256; x += 64) g.strokeRect(x, y, 0.5, 32); } }), 2, 2)), plain = solid('#e6d7b4', { roughness: 0.85 }), white = solid('#f2efe8', { roughness: 0.5 });

  // ---------- quay, square and the stepped round base of the pole
  const rubble = rep(paint(512, 256, (g) => { g.fillStyle = '#8d7c66'; g.fillRect(0, 0, 512, 256); for (let y = 0; y < 8; y++) for (let x = 0; x < 13; x++) { const X = x * 40 + (y % 2) * 20 + r() * 8, Y = y * 32 + 14 + r() * 6; for (const d of [0, 512, -512]) { g.fillStyle = ['#c9ab84', '#b59572', '#d6bd97', '#a88a6a', '#c0a07a'][(x * 3 + y) % 5]; g.beginPath(); g.ellipse(X + d, Y, 20, 15, r() - 0.5, 0, 7); g.fill(); g.strokeStyle = 'rgba(50,38,28,.5)'; g.lineWidth = 2; g.stroke(); } } g.fillStyle = 'rgba(30,60,50,.45)'; g.fillRect(0, 196, 512, 60); }), 9, 1), W = QUAY.x1 - QUAY.x0, mid = (QUAY.x0 + QUAY.x1) / 2;
  const pave = rep(paint(512, 512, (g) => { g.fillStyle = '#e9e6de'; g.fillRect(0, 0, 512, 512); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = ['rgba(255,255,255,.35)', 'rgba(190,178,158,.28)', 'rgba(214,206,190,.25)'][(x * 5 + y * 3 + ((x * y) % 3)) % 3]; g.fillRect(x * 64, y * 64, 63, 63); } g.strokeStyle = 'rgba(120,108,90,.35)'; for (let i = 0; i <= 512; i += 64) { g.strokeRect(i, -1, 0.5, 514); g.strokeRect(-1, i, 514, 0.5); } g.fillStyle = 'rgba(150,110,80,.5)'; g.fillRect(0, 0, 512, 10); g.fillRect(0, 0, 10, 512); }), 12, 9);
  const wall = skin(rubble); add(new BoxGeometry(W, 5, 1), skin(rep(paint(512, 256, (g) => { g.fillStyle = '#cdbb98'; g.fillRect(0, 0, 512, 256); speckle(g, 512, 256, 5000, ['rgba(90,70,45,.14)', 'rgba(255,248,230,.18)'], r, 5); g.fillStyle = 'rgba(70,50,30,.35)'; for (let y = 0; y < 256; y += 51) { g.fillRect(0, y, 512, 2); for (let x = (y / 51) % 2 ? 64 : 0; x < 512; x += 128) g.fillRect(x, y, 2, 51); } const k = g.createLinearGradient(0, 100, 0, 256); k.addColorStop(0, 'rgba(40,55,40,0)'); k.addColorStop(0.35, 'rgba(38,52,40,.75)'); k.addColorStop(1, 'rgba(20,34,30,.95)'); g.fillStyle = k; g.fillRect(0, 100, 512, 156); }), 14, 1)), mid, QUAY.top - 2.5, QUAY.z - 0.5); add(new BoxGeometry(W + 0.6, 0.28, 1.5), stone, mid, QUAY.top + 0.08, QUAY.z - 0.6);
  const top = add(new PlaneGeometry(W, 90), skin(pave, { roughness: 0.75 }), mid, QUAY.top, QUAY.z - 45); top.rotation.x = -Math.PI / 2;
  [[15, 0.25], [12.4, 0.6], [9.8, 0.95], [7.2, 1.3]].forEach(([R, h]) => add(new CylinderGeometry(R, R, h, 64), h > 1 ? white : stone, POLE.x, QUAY.top + h / 2, POLE.z)); add(new CylinderGeometry(1.5, 2.6, 2.6, 28), stone, POLE.x, QUAY.top + 2.5, POLE.z);
  const pole = add(new CylinderGeometry(0.55, 1.15, 130, 24), solid('#f4f4f0', { roughness: 0.35, envMapIntensity: 0.8 }), POLE.x, 66 + QUAY.top, POLE.z), knob = add(new SphereGeometry(1.05, 20, 14), solid('#c9a24a', { metalness: 0.7, roughness: 0.3 }), POLE.x, 131.8 + QUAY.top, POLE.z); pole.name = 'flagpole'; knob.scale.y = 0.8;
  for (const [x, turn] of [[-31, Math.PI / 2 + 0.5], [44, -Math.PI / 2 - 0.5]]) { const a = arcade(stone, plain); a.position.set(x, QUAY.top, -184); a.rotation.y = turn + Math.PI; shore.add(a); const hall = add(new BoxGeometry(17, 7.6, 12), stone, x + Math.sign(x - 6) * 9, QUAY.top + 3.8, -193); hall.name = 'hall'; }
  const lamp = mergeGeometries([new CylinderGeometry(0.06, 0.1, 5, 8).translate(0, 2.5, 0), new SphereGeometry(0.26, 10, 8).translate(0, 5.2, 0)]); shore.add(many(lamp, white, [-46, -30, -14, 26, 42, 58].flatMap((x) => [[x, QUAY.top, -152.5, 1, 1, 1], [x, QUAY.top, -232, 1, 1, 1]])));
  shore.add(many(new BoxGeometry(1, 1, 1), stone, Array.from({ length: 14 }, (_, i) => [-44 + i * 7.6, QUAY.top + 0.24, -154.6, 2.4, 0.48, 0.6]).filter(([x]) => Math.abs(x - 6) > 5)));

  // ---------- beach on the left with thatched shades, rocks along the edge, boats pulled close
  const far = -620, nx = low ? 90 : 170, nz = 16, sand = new BufferGeometry(), sp = [], su = [], si = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = QUAY.x0 + 1 + (far - QUAY.x0) * (i / nx) ** 1.35, k = j / nz, z = shoreZ(x) + 14 - k * 100, d = shoreZ(x) - z; sp.push(x, d < 0 ? d * 0.17 : Math.min(1.7, d * 0.085) + 0.14 * noise(x * 0.3, 0, z * 0.3) * Math.min(1, d * 0.1), z); su.push(x * 0.12, z * 0.12); if (i && j) { const a = i * (nz + 1) + j; si.push(a, a - nz - 2, a - 1, a, a - nz - 1, a - nz - 2); } }
  sand.setAttribute('position', new BufferAttribute(new Float32Array(sp), 3)); sand.setAttribute('uv', new BufferAttribute(new Float32Array(su), 2)); sand.setIndex(si); sand.computeVertexNormals();
  add(sand, skin(rep(paint(256, 256, (g) => { g.fillStyle = '#d9bd92'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, 9000, ['rgba(120,85,50,.25)', 'rgba(255,245,220,.35)', 'rgba(90,70,55,.2)'], r, 1.6); })), { side: DoubleSide }));
  const rocks = [], breakwater = []; for (let i = 0; i < 130; i++) { const x = -52 - r() ** 1.6 * 190, k = 0.35 + r() * 0.9; rocks.push([x, -0.15 + r() * 0.3, shoreZ(x) + 2.5 - r() * 5, k * 1.3, k, k, r() * 6]); }
  for (let i = 0; i < (low ? 240 : 420); i++) { const x = 132 + r() * 260, d = r() * 2 - 1, k = 0.7 + r() * 0.9; breakwater.push([x, 1.9 * (1 - Math.abs(d)) - 0.3 + r() * 0.3, -158 + d * 6.5 + Math.sin(x * 0.02) * 8, k * 1.2, k, k, r() * 6]); }
  const rockSkin = skin(rep(paint(256, 256, (g) => { g.fillStyle = '#b89f80'; g.fillRect(0, 0, 256, 256); speckle(g, 256, 256, 5000, ['rgba(70,50,35,.25)', 'rgba(245,225,195,.3)', 'rgba(130,100,75,.3)'], r, 7); }))); shore.add(many(rock(3), rockSkin, rocks, ['#fff', '#d9c8b4', '#c9b49c']), many(rock(9), rockSkin, breakwater, ['#fff', '#e7dccb', '#cdbba4']));
  const shades = [], poles = [], beds = []; for (let i = 0; i < 46; i++) { const x = -74 - (i % 23) * 13 - r() * 4, z = shoreZ(x) - 14 - Math.floor(i / 23) * 11 - r() * 2; shades.push([x, 3.35, z, 1, 1, 1, r() * 6]); poles.push([x, 2.2, z, 1, 1, 1]); beds.push([x + 1.3, 1.65, z + 0.6, 0.65, 0.14, 1.9, 0.1], [x - 1.2, 1.65, z + 0.6, 0.65, 0.14, 1.9, -0.1]); }
  const thatch = skin(rep(paint(256, 128, (g) => { g.fillStyle = '#a98a55'; g.fillRect(0, 0, 256, 128); for (let i = 0; i < 900; i++) { g.strokeStyle = ['rgba(70,50,25,.5)', 'rgba(225,200,140,.5)'][i % 2]; const x = r() * 256, y = r() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 4 - 2, y + 22); g.stroke(); } }), 3, 1), { side: DoubleSide });
  const cone = new ConeGeometry(1.75, 0.95, 18, 2, true); shore.add(many(cone, thatch, shades), many(new CylinderGeometry(0.06, 0.07, 2.6, 7), solid('#7d5c39'), poles), many(new BoxGeometry(1, 1, 1), white, beds));

  // ---------- promenade, restaurants, jetty
  add(new BoxGeometry(78, 5, 1), wall, 101, QUAY.top - 2.5, QUAY.z - 0.5); const walk = add(new PlaneGeometry(700, 90), skin(rep(pave.clone(), 70, 9)), 412, QUAY.top - 0.02, QUAY.z - 45); walk.rotation.x = -Math.PI / 2;
  const planks = rep(paint(256, 256, (g) => { g.fillStyle = '#a27a50'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 16) { g.fillStyle = `rgba(${y % 48 ? '60,35,15' : '225,190,140'},${0.08 + r() * 0.2})`; g.fillRect(0, y, 256, 15); g.fillStyle = 'rgba(25,14,6,.75)'; g.fillRect(0, y + 14, 256, 2); } for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(40,24,10,.16)'; g.fillRect(r() * 256, r() * 256, 26, 1); } }), 1, 14), len = JETTY.tip - JETTY.z, timber = skin(planks, { roughness: 0.8 });
  add(new BoxGeometry(3.4, 0.16, len + 1), timber, JETTY.x, 1.15, JETTY.z + len / 2).receiveShadow = true; for (const d of [-1.62, 1.62]) add(new BoxGeometry(0.16, 0.26, len + 1), solid('#6d4c2e'), JETTY.x + d, 0.98, JETTY.z + len / 2);
  const piles = []; for (let z = JETTY.z; z <= JETTY.tip; z += 4.4) for (const d of [-1.62, 1.62]) piles.push([JETTY.x + d, 0.2, z, 1, 1, 1]); shore.add(many(new CylinderGeometry(0.13, 0.15, 4, 10), solid('#6a5039'), piles)); shore.add(many(new CylinderGeometry(0.06, 0.09, 0.36, 10), solid('#2a2f33', { metalness: 0.6, roughness: 0.4 }), [0, 1, 2, 3].map((i) => [JETTY.x - 1.45, 1.4, JETTY.tip - 1.5 - i * 3.6, 1, 1, 1])));
  add(new BoxGeometry(34, 4.4, 12), stone, 96, QUAY.top + 2.2, -172); const awning = add(new BoxGeometry(36, 0.3, 6), solid('#b8402f'), 96, QUAY.top + 4.2, -164); awning.rotation.x = 0.12; add(new BoxGeometry(40, 6.4, 14), skin(facade(r, 2, 9, '#c9573c')), 160, QUAY.top + 3.2, -190);

  // ---------- trees
  const [trunk, crown] = palm(r, low), palms = [], P = (x, z, h = 6 + r() * 5) => palms.push([x, z < -238 ? ground(z) : 1.5, z, 1, h, 1, r() * 6.28]);
  for (let i = 0; i < 62; i++) P(-58 - r() ** 0.9 * 480, -196 - r() * 40); for (let i = 0; i < 26; i++) P(68 + r() * 380, -200 - r() * 36); for (let i = 0; i < 12; i++) P(-46 + i * 9.6, -236, 9 + r() * 2); [[-54, -176], [-60, -184], [-52, -192], [66, -178], [70, -190], [64, -204], [120, -160], [128, -164]].forEach(([x, z]) => P(x, z, 9 + r() * 3)); for (let i = 0; i < 40; i++) P(-500 + r() * 1000, -250 - r() * 160);
  const bark = skin(rep(paint(64, 256, (g) => { g.fillStyle = '#8b7355'; g.fillRect(0, 0, 64, 256); for (let y = 0; y < 256; y += 9) { g.fillStyle = 'rgba(45,32,20,.55)'; g.fillRect(0, y, 64, 3); g.fillStyle = 'rgba(200,175,135,.35)'; g.fillRect(0, y + 4, 64, 2); } }), 2, 2)), leaf = wet(new MeshStandardMaterial({ map: frondMap(), vertexColors: true, alphaTest: 0.35, side: DoubleSide, roughness: 0.75, envMapIntensity: 0.3 }));
  shore.add(many(trunk, bark, palms.map(([x, y, z, , h, , t]) => [x, y, z, 1.15, h, 1.15, t])), many(crown, leaf, palms.map(([x, y, z, , h, , t]) => [x + Math.cos(t) * 0.29, y + h, z - Math.sin(t) * 0.29, 0.95 + (h - 6) * 0.03, 1, 0.95 + (h - 6) * 0.03, t])));
  const leaves = wet(new MeshStandardMaterial({ alphaTest: 0.4, side: DoubleSide, roughness: 0.85, envMapIntensity: 0.25, map: paint(128, 128, (g) => { for (let i = 0; i < 150; i++) { g.fillStyle = ['#4d6a35', '#617f40', '#3d5629', '#7a9550'][i % 4]; const a = r() * 6.28, R = Math.sqrt(r()) * 52; g.beginPath(); g.ellipse(64 + Math.cos(a) * R, 64 + Math.sin(a) * R, 8, 4, r() * 3, 0, 7); g.fill(); } }) })), trees = []; for (let i = 0; i < 150; i++) { const z = -238 - r() ** 1.5 * 380, k = 2.2 + r() * 2.6; trees.push([(r() - 0.5) * 1100, ground(z) - 1, z, k, k, k, r() * 6]); } for (let i = 0; i < 30; i++) { const x = -70 - r() * 420; trees.push([x, 1, -216 - r() * 18, 2 + r() * 1.6, 2 + r() * 1.4, 2 + r() * 1.6, r() * 6]); } shore.add(many(bush(r, low), leaves, trees, ['#fff', '#dfe8cf', '#f3efd2']));

  // ---------- the town: low cream blocks climbing gently, a white mosque, water tanks on every roof
  const land = new PlaneGeometry(3600, 1100, 24, 22); land.rotateX(-Math.PI / 2); land.translate(0, 0, -790); const L = land.attributes.position; for (let i = 0; i < L.count; i++) L.setY(i, ground(L.getZ(i)) - 0.1 + Math.max(0, -L.getZ(i) - 1000) * 0.1); land.computeVertexNormals(); add(land, solid('#c5ab88', { roughness: 1 }));
  const walls = ['#efe5cf', '#e0cba6', '#f7f2e6', '#cfb58d', '#e9d9bd', '#c9a880', '#ddd3c4'], sets = [[facade(r, 3, 4, '#efe6d2')], [facade(r, 5, 5, '#e8dabd')], [facade(r, 4, 3, '#f5f0e4')], [facade(r, 9, 6, '#dfd2ba')]].map(([map]) => ({ mat: skin(map), list: [] })), tanks = [];
  for (let i = 0, n = low ? 700 : 1500; i < n; i++) { const z = -258 - r() ** 1.15 * 900, x = (r() - 0.5) * (900 + -z * 1.5), tall = r() > 0.955, kind = tall ? 3 : Math.floor(r() * 3), w = 9 + r() * 11, d = 9 + r() * 8, hh = tall ? 27 + r() * 14 : [8, 14, 11][kind] + r() * 3, y = ground(z) - 0.5; if (Math.abs(x - 215) < 32 && z > -420) continue; sets[kind].list.push([x, y, z, w, hh, d, (r() - 0.5) * 0.5]); if (z > -520) for (let k = 0; k < 2; k++) tanks.push([x + (r() - 0.5) * w * 0.6, y + hh + 0.7, z + (r() - 0.5) * d * 0.5, 1, 1, 1]); }
  for (const k of sets) shore.add(many(block(), k.mat, k.list, walls)); shore.add(many(new CylinderGeometry(0.8, 0.8, 1.5, 8), white, tanks));
  const mosque = new Group(), pearl = solid('#f7f3ea', { roughness: 0.6 }), put = (g, x, y, z) => { const o = new Mesh(g, pearl); o.position.set(x, y, z); mosque.add(o); }; put(new BoxGeometry(34, 11, 26), 0, 5.5, 0); put(new SphereGeometry(8, 28, 16, 0, 6.3, 0, 1.6), 0, 12, 0); put(new CylinderGeometry(8.1, 8.1, 3, 28), 0, 11.6, 0); for (const x of [-14, 14]) { put(new SphereGeometry(3, 18, 12, 0, 6.3, 0, 1.6), x, 11, 6); } for (const x of [-19, 19]) { put(new CylinderGeometry(1.5, 1.9, 34, 14), x, 17, 10); put(new CylinderGeometry(2.4, 2, 1.4, 14), x, 25, 10); put(new CylinderGeometry(1.1, 1.3, 6, 12), x, 36, 10); put(new ConeGeometry(1.3, 4, 12), x, 41, 10); } mosque.position.set(215, ground(-370), -370); shore.add(mosque);

  // ---------- mountains: carved ridges wearing the rock from a real photograph of Aqaba's mountains
  const gx = low ? 130 : 240, gz = low ? 26 : 44, mg = new PlaneGeometry(1, 1, gx, gz), M = mg.attributes.position, U = mg.attributes.uv, peak = (x) => 0.42 + 0.62 * Math.exp(-(((x - 950) / 620) ** 2)) + 0.30 * Math.exp(-(((x + 1500) / 900) ** 2)) + 0.2 * Math.exp(-(((x + 420) / 420) ** 2));
  for (let i = 0; i < M.count; i++) { const x = (U.getX(i) - 0.5) * 6400, k = 1 - U.getY(i), z = -1060 - k * 1500, rise = Math.min(1, k * 2.1), rg = 1 - Math.abs(noise(x * 0.0032, 1, z * 0.0032)), r2 = 1 - Math.abs(noise(x * 0.0085 + 9, 2, z * 0.0085)), y = 24 + rise ** 1.25 * 330 * peak(x) * (0.42 + 0.44 * rg + 0.2 * r2) + fbm(x * 0.02, 3, z * 0.02, 4) * 34 * rise; M.setXYZ(i, x, k > 0.98 ? 0 : y, z); const f = Math.abs(((x / 1500 + 100.3) % 2) - 1); U.setXY(i, 0.02 + f * 0.96, 0.46 + Math.min(1, y / 430) * 0.5); }
  mg.computeVertexNormals(); const hills = add(mg, wet(new MeshStandardMaterial({ map: photo, color: new Color('#f3cdb8'), roughness: 1, envMapIntensity: 0.2, emissiveMap: photo, emissive: new Color('#3a2c28'), side: DoubleSide }))); hills.frustumCulled = false; hills.name = 'mountains';
  shore.traverse((o) => { if (o.isMesh) { o.receiveShadow = !o.isInstancedMesh; } });
  return shore;
}
