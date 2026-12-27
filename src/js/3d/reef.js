import { BufferAttribute, Color, CylinderGeometry, DoubleSide, FrontSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { uniforms, wet } from './water.js';
import { fbm, noise, paint, random } from './textures.js';

export const REEF = new Vector3(0, 0, -9); // middle of the reef on the map
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export function bed(x, z) { // depth of the sand
  const d = Math.hypot(x - REEF.x, z - REEF.z);
  return -7.6 - smooth(20, 75, d) * 24 + fbm(x * 0.09, 0, z * 0.09, 3) * 1.1 + 0.9 * (1 - smooth(4, 20, d));
}
const v = new Vector3(), n = new Vector3(), c = new Color();
const tint = (g, fn) => { const p = g.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { fn(v.fromBufferAttribute(p, i), c, i); c.toArray(col, i * 3); } g.setAttribute('color', new BufferAttribute(col, 3)); return g; };
const displace = (g, fn) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); n.copy(v).normalize(); v.addScaledVector(n, fn(v)); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
const ball = (r, d) => { const g = new IcosahedronGeometry(r, d); g.deleteAttribute('uv'); g.deleteAttribute('normal'); const m = mergeVertices(g); m.computeVertexNormals(); return m; };

// ---------- coral shapes, each about 1 m, base at y = 0. White paint here; every colony gets its own colour.
function brain(r, low) { const seed = r() * 90; const g = ball(0.5, low ? 9 : 14); const f = (q) => Math.abs(noise(q.x * 9 + 0.9 * noise(q.x * 4, q.y * 4, q.z * 4) * 3 + seed, q.y * 9, q.z * 9)); displace(g, (q) => 0.05 * smooth(0, 0.35, f(q)) + 0.06 * noise(q.x * 2.4, q.y * 2.4 + seed, q.z * 2.4)); tint(g, (q, k) => { const s = 0.42 + 0.58 * smooth(0.02, 0.3, f(q)); k.setScalar(s * (0.5 + 0.5 * smooth(-0.3, 0.3, q.y))); }); g.scale(1, 0.78, 1); g.translate(0, 0.26, 0); return g; }
function limb(from, dir, len, r0, r1, parts, seg = 6) {
  const g = new CylinderGeometry(r1, r0, len, seg, 1, true); g.deleteAttribute('uv'); g.translate(0, len / 2, 0);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const w = 1 + 0.22 * noise(v.x * 40, v.y * 30, v.z * 40); p.setX(i, v.x * w); p.setZ(i, v.z * w); }
  g.computeVertexNormals(); g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir)); g.translate(from.x, from.y, from.z); parts.push(g);
  return from.clone().addScaledVector(dir, len);
}
function staghorn(r, low) {
  const parts = [], grow = (from, dir, len, rad, depth) => {
    const end = limb(from, dir, len, rad, rad * 0.74, parts, depth > 1 ? 6 : 4);
    if (!depth) { const tip = new SphereGeometry(rad * 0.76, 4, 3); tip.deleteAttribute('uv'); tip.translate(end.x, end.y, end.z); parts.push(tip); return; }
    for (let i = 0, k = depth > 1 ? 3 : 2; i < k; i++) grow(end, dir.clone().add(new Vector3(r() - 0.5, r() * 0.35 + 0.1, r() - 0.5).multiplyScalar(1.35)).normalize(), len * (0.66 + r() * 0.3), rad * 0.76, depth - 1);
  };
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28 + r(); if (low && i > 3) break; grow(new Vector3(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07), new Vector3(Math.cos(a) * 0.8, 0.9, Math.sin(a) * 0.8).normalize(), 0.24, 0.05, 3); }
  const g = mergeGeometries(parts); return tint(g, (q, k) => k.setScalar(0.32 + 0.85 * smooth(0, 0.85, q.length())));
}
function table(r, low) {
  const parts = [], g0 = new CylinderGeometry(0.1, 0.2, 0.34, 9); g0.deleteAttribute('uv'); g0.translate(0, 0.17, 0); parts.push(g0);
  const top = new CylinderGeometry(0.66, 0.16, 0.12, 30, 2); top.deleteAttribute('uv'); top.translate(0, 0.38, 0); parts.push(top);
  for (let i = 0; i < (low ? 90 : 170); i++) { const a = r() * 6.283, R = Math.sqrt(r()) * 0.66; limb(new Vector3(Math.cos(a) * R, 0.43, Math.sin(a) * R), new Vector3(Math.cos(a) * R * 0.5, 1, Math.sin(a) * R * 0.5).normalize(), 0.05 + r() * 0.05, 0.026, 0.014, parts, 3); }
  const g = mergeGeometries(parts); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.z, v.x), w = 1 + 0.16 * noise(Math.cos(a) * 2 + 5, Math.sin(a) * 2, 1); p.setXYZ(i, v.x * w, v.y + 0.05 * noise(v.x * 3, 2, v.z * 3), v.z * w); }
  g.computeVertexNormals();
  const q = g.attributes.normal; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.4) { n.fromBufferAttribute(q, i).lerp(new Vector3(0, 1, 0), 0.75).normalize(); q.setXYZ(i, n.x, n.y, n.z); }
  return tint(g, (o, k) => k.setScalar(0.3 + 0.8 * smooth(0.3, 0.52, o.y)));
}
function fire(r) { // Millepora: upright mustard blades, the classic Red Sea reef edge
  const parts = [];
  for (let i = 0; i < 11; i++) {
    const g = new PlaneGeometry(0.5, 0.55, 9, 8); g.deleteAttribute('uv'); const s = r() * 50, p = g.attributes.position;
    for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j); const h = (v.y + 0.275) / 0.55; p.setXYZ(j, v.x * (0.35 + h * 0.75), h * (0.42 + 0.22 * noise(v.x * 7 + s, 1, 1)) + 0.0, 0.07 * noise(v.x * 5 + s, h * 3, 2) * (0.4 + h)); }
    g.rotateY(r() * 3.14); g.translate((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5); g.computeVertexNormals(); parts.push(g);
  }
  return tint(mergeGeometries(parts), (q, k) => k.setScalar(0.35 + 0.95 * smooth(0, 0.55, q.y)));
}
function soft(r) { // soft coral: a trunk with puffs of polyps
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.28, end = limb(new Vector3(0, 0, 0), new Vector3(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55).normalize(), 0.3 + r() * 0.35, 0.06, 0.035, parts);
    for (let j = 0; j < 9; j++) { const b = ball(0.05 + r() * 0.045, 1); displace(b, (q) => 0.02 * noise(q.x * 60, q.y * 60, q.z * 60)); b.translate(end.x + (r() - 0.5) * 0.2, end.y + (r() - 0.5) * 0.24, end.z + (r() - 0.5) * 0.2); b.deleteAttribute('uv'); parts.push(b.index ? b : mergeVertices(b)); }
  }
  return tint(mergeGeometries(parts), (q, k) => k.setScalar(0.5 + 0.7 * smooth(0.1, 0.6, q.y)));
}
function porites(r, low) { const s = r() * 80, parts = []; for (let i = 0; i < 9; i++) { const a = r() * 6.28, R = Math.sqrt(r()) * 0.36, q = 0.13 + r() * 0.14, g = ball(q, low ? 3 : 4); displace(g, (p) => 0.035 * noise(p.x * 9 + s, p.y * 9, p.z * 9) + 0.008 * noise(p.x * 60, p.y * 60, p.z * 60)); g.scale(1, 1.5, 1); g.translate(Math.cos(a) * R, q * 0.8, Math.sin(a) * R); parts.push(g); } return tint(mergeGeometries(parts), (p, k) => k.setScalar(0.35 + 0.8 * smooth(0, 0.42, p.y))); }

// Colony colours seen on Aqaba's reefs.
const KINDS = [
  [brain, ['#a7a24f', '#7f8f52', '#b98d57', '#6f8f7a'], [0.5, 1.3], 54], [staghorn, ['#d9a3b8', '#b9a0dc', '#d8b676', '#8fb7d6', '#e7c9a0'], [0.7, 1.4], 76], [table, ['#a98f5f', '#8f9b6a', '#b49a86'], [0.8, 1.6], 26],
  [fire, ['#d79a34', '#c98a2a', '#dfae55'], [0.6, 1.3], 60], [soft, ['#e0607e', '#c8508f', '#f08a6a', '#a765c4'], [0.5, 1.1], 60], [porites, ['#b7a45a', '#8a9a6d', '#a892b6'], [0.6, 1.5], 44],
];

export function makeReef(low) {
  const reef = new Group(), r = random(41), mounds = [], corals = [];
  // sand
  const N = low ? 90 : 150, sand = new PlaneGeometry(190, 190, N, N); sand.rotateX(-Math.PI / 2);
  const p = sand.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i); x = Math.sign(x) * (Math.abs(x) / 95) ** 1.5 * 95 + REEF.x; z = Math.sign(z) * (Math.abs(z) / 95) ** 1.5 * 95 + REEF.z; p.setXYZ(i, x, bed(x, z) + 0.035 * Math.sin(x * 5 + 2.4 * noise(x * 0.6, 0, z * 0.6)), z); }
  sand.computeVertexNormals();
  const uv = sand.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.22, p.getZ(i) * 0.22);
  const grain = paint(256, 256, (g) => { g.fillStyle = '#e3d3ae'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { g.fillStyle = ['rgba(120,90,50,.22)', 'rgba(255,250,235,.4)', 'rgba(180,140,100,.25)'][i % 3]; const s = 1 + r() * 1.6; g.fillRect(r() * 256, r() * 256, s, s); } });
  grain.wrapS = grain.wrapT = 1000;
  reef.add(new Mesh(sand, wet(new MeshStandardMaterial({ map: grain, roughness: 1 }))));

  // limestone mounds that carry the coral
  const crust = paint(512, 512, (g) => { // living rock: pink algae, sponge and turf in patches
    g.fillStyle = '#a89c8c'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { g.fillStyle = ['rgba(196,110,140,.35)', 'rgba(120,130,84,.35)', 'rgba(70,60,52,.4)', 'rgba(226,206,170,.35)', 'rgba(150,96,150,.25)', 'rgba(214,140,80,.22)'][i % 6]; const s = 2 + r() ** 3 * 26, x = r() * 512, y = r() * 512; for (const dx of [0, 512, -512]) for (const dy of [0, 512, -512]) { if (x + dx < -s || x + dx > 512 + s || y + dy < -s || y + dy > 512 + s) continue; g.beginPath(); g.ellipse(x + dx, y + dy, s, s * 0.7, 0, 0, 7); g.fill(); } }
  }); crust.wrapS = crust.wrapT = 1000; uniforms.uCrust.value = crust;
  const stone = wet(new MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { crust: 0.42 });
  [[0, -9, 3.1, 1.25], [-4.6, -7.4, 2.1, 1.0], [4.4, -11.2, 2.7, 1.35], [-2.4, -14, 2.9, 1.1], [6.6, -5.6, 1.6, 0.9], [-8.6, -12.4, 2.4, 1.2], [2.4, -4.6, 1.2, 0.7], [10.4, -14.6, 2.6, 1.3], [-11.5, -5, 1.7, 0.8], [1.6, -19, 3.2, 1.3], [-3, -2.4, 0.9, 0.7]].forEach(([x, z, s, tall]) => {
    const g = ball(1, low ? 14 : 24), k = r() * 60;
    displace(g, (q) => 0.34 * fbm(q.x * 1.6 + k, q.y * 1.6, q.z * 1.6, 4) + 0.05 * noise(q.x * 13, q.y * 13 + k, q.z * 13)); g.scale(s, s * tall * 0.78, s);
    tint(g, (q, col) => { const m = noise(q.x * 2.2 + k, q.y * 2.2, q.z * 2.2); col.set('#c9b8a4').lerp(new Color(m > 0 ? '#d79ab4' : '#b3b98a'), Math.abs(m) * 1.3).multiplyScalar(0.35 + 0.75 * smooth(-0.3, 1, q.y / (s * tall * 0.78))); });
    const y = bed(x, z) + 0.1, mesh = new Mesh(g, stone); mesh.position.set(x, y, z); mesh.updateMatrixWorld(); reef.add(mesh); mounds.push({ x, z, y, s, h: s * tall * 0.78, g });
  });
  const m = new Matrix4(), q = new Quaternion(), tilt = new Quaternion(), up = new Vector3(0, 1, 0), pos = new Vector3(), size = new Vector3();
  for (const [make, colors, [s0, s1], count] of KINDS) for (let form = 0; form < 2; form++) {
    const g = make(r, low), num = Math.round((count / 2) * (low ? 0.62 : 1)), mat = wet(new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: make === fire ? DoubleSide : FrontSide }), { crust: 2.3 }), mesh = new InstancedMesh(g, mat, num);
    for (let i = 0; i < num; i++) {
      const b = mounds[Math.min(mounds.length - 1, Math.floor(r() ** 1.45 * mounds.length))], P = b.g.attributes.position, Q = b.g.attributes.normal; let j, tries = 0;
      do { j = Math.floor(r() * P.count); } while ((P.getY(j) < b.h * (make === table ? 0.35 : 0.05) || Q.getY(j) < 0.25) && ++tries < 60);
      pos.set(P.getX(j) + b.x, P.getY(j) + b.y - 0.06, P.getZ(j) + b.z); n.fromBufferAttribute(Q, j).normalize();
      if (r() < 0.14) { const a = r() * 6.283, R = b.s + 0.5 + r() * 2.4; pos.set(b.x + Math.cos(a) * R, 0, b.z + Math.sin(a) * R); pos.y = bed(pos.x, pos.z) - 0.03; n.copy(up); }
      tilt.setFromUnitVectors(up, n.lerp(up, make === table ? 0.85 : 0.35).normalize()); q.setFromAxisAngle(up, r() * 6.283).premultiply(tilt);
      const s = s0 + r() * (s1 - s0); m.compose(pos, q, size.set(s, s * (0.85 + r() * 0.35), s)); mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(colors[Math.floor(r() * colors.length)]).offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.09));
    }
    corals.push(mesh); reef.add(mesh);
  }
  // Two-band anemonefish need a host: a carpet of soft arms on the front mound.
  const arms = [], home = new Vector3(2.4, 0, -4.6); home.y = mounds[6].y + mounds[6].h * 0.98;
  for (let i = 0; i < 150; i++) { const a = r() * 6.283, R = Math.sqrt(r()) * 0.42, g = new CylinderGeometry(0.018, 0.026, 0.26, 5, 3); g.deleteAttribute('uv'); g.translate(0, 0.13, 0); g.rotateX((r() - 0.5) * 0.5 + Math.sin(a) * R * 1.4); g.rotateZ((r() - 0.5) * 0.5 - Math.cos(a) * R * 1.4); g.translate(Math.cos(a) * R, -R * R * 0.7, Math.sin(a) * R); arms.push(g); }
  const anemone = new Mesh(tint(mergeGeometries(arms), (w, k) => k.set('#8a6a55').lerp(new Color('#e9d6c2'), smooth(0.05, 0.28, w.y))), wet(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));
  anemone.position.copy(home); reef.add(anemone);
  reef.userData = { mounds, home, corals };
  return reef;
}
// How far a point is from the nearest coral mound; below zero means contact.
export const clearance = (mounds, p) => Math.min(...mounds.map((b) => Math.hypot(p.x - b.x, (p.y - b.y) * (b.s / b.h), p.z - b.z) - b.s - 0.75), p.y - bed(p.x, p.z) - 0.5);
