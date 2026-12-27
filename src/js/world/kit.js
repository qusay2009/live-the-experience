// A small building kit: shapes with textures at true scale, collected and merged by material so a whole street costs a few draw calls.
import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, Path, Shape, SRGBColorSpace, TextureLoader, TorusGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { solid, wet } from '../3d/water.js';
import { paint, random } from '../3d/textures.js';

export const photo = async (file, color = true, tile = 1) => { const t = await new TextureLoader().loadAsync(`/3d/world/${file}.webp`); t.wrapS = t.wrapT = 1000; t.repeat.set(tile, tile); t.anisotropy = 8; if (color) t.colorSpace = SRGBColorSpace; return t; };
const speck = (g, S, n, tones, r, big) => { for (let i = 0; i < n; i++) { g.fillStyle = tones[i % tones.length]; const k = 0.6 + r() * big; g.fillRect(r() * S, r() * S, k, k); } };
const tiled = (S, draw) => { const t = paint(S, S, draw); t.wrapS = t.wrapT = 1000; t.anisotropy = 8; return t; };

// Every wall texture covers 4 by 4 metres.
export function materials() {
  const r = random(8), M = 0.25, grime = (g, S) => { for (let i = 0; i < 46; i++) { const x = r() * S, y = r() * S, k = 18 + r() * 60, c = g.createRadialGradient(x, y, 0, x, y, k); c.addColorStop(0, `rgba(${i % 2 ? '110,82,52' : '255,250,236'},.07)`); c.addColorStop(1, 'transparent'); g.fillStyle = c; g.fillRect(x - k, y - k, k * 2, k * 2); } };
  const stucco = (color) => tiled(512, (g) => { g.fillStyle = color; g.fillRect(0, 0, 512, 512); grime(g, 512); speck(g, 512, 9000, ['rgba(80,60,40,.06)', 'rgba(255,255,255,.09)', 'rgba(120,95,70,.05)'], r, 2.4); });
  const blocks = (tones, joint, rows = 10) => tiled(512, (g) => { g.fillStyle = joint; g.fillRect(0, 0, 512, 512); const H = 512 / rows; for (let y = 0; y < rows; y++) { let x = -(r() * 40); const first = x; while (x < 512) { const w = Math.min(46 + r() * 52, x > 420 ? 512 + first - x : 999); if (w < 6) break; for (const d of [0, 512]) { g.fillStyle = tones[Math.floor(((y * 31 + x * 7) % 97 + 97) % tones.length)]; g.beginPath(); g.roundRect(x + d + 1.5, y * H + 1.5, w - 3, H - 3, 4); g.fill(); g.fillStyle = 'rgba(255,245,220,.16)'; g.fillRect(x + d + 3, y * H + 2, w - 7, 2); g.fillStyle = 'rgba(60,40,20,.20)'; g.fillRect(x + d + 3, y * H + H - 5, w - 7, 2); } x += w; } } grime(g, 512); speck(g, 512, 12000, ['rgba(70,50,30,.12)', 'rgba(255,244,220,.13)'], r, 2.2); });
  const std = (map, props) => wet(new MeshStandardMaterial({ map, roughness: 0.9, envMapIntensity: 0.4, bumpMap: map, bumpScale: 1.2, ...props }));
  const planks = tiled(512, (g) => { for (let i = 0; i < 16; i++) { g.fillStyle = ['#a37b50', '#977046', '#ad865a', '#8c6740'][(i * 7) % 4]; g.fillRect(0, i * 32, 512, 32); for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(${k % 2 ? '50,28,10' : '235,205,160'},${0.05 + r() * 0.1})`; g.fillRect(r() * 512, i * 32 + r() * 30, 60 + r() * 200, 1.2); } g.fillStyle = 'rgba(22,12,5,.8)'; g.fillRect(0, i * 32 + 30, 512, 2.4); const e = r() * 512; g.fillRect(e, i * 32, 2, 30); } });
  const thatch = tiled(256, (g) => { g.fillStyle = '#8f7446'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { g.strokeStyle = ['#b89a62', '#a3854f', '#7a6238', '#c9ad76', '#645030'][i % 5]; g.lineWidth = 0.8 + r(); const x = r() * 256, y = r() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 9, y + 16 + r() * 26); g.stroke(); } });
  const pave = tiled(512, (g) => { g.fillStyle = '#bcae98'; g.fillRect(0, 0, 512, 512); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = ['#e7e1d5', '#ded5c4', '#ebe6dc', '#d8cdb9'][(x * 5 + y * 3 + ((x * y) % 3)) % 4]; g.fillRect(x * 64 + 1, y * 64 + 1, 62, 62); } grime(g, 512); speck(g, 512, 8000, ['rgba(90,75,55,.09)', 'rgba(255,255,255,.12)'], r, 2); g.fillStyle = 'rgba(170,112,80,.55)'; g.fillRect(0, 0, 512, 9); g.fillRect(0, 0, 9, 512); });
  const m = {
    sandstone: std(blocks(['#d8bd8f', '#cfb283', '#e0c89c', '#c7a878', '#d5b98a'], '#a98f68')), coral: std(blocks(['#c9b08a', '#bfa27a', '#d6c19b', '#b3946a', '#cdb48c', '#a98b66'], '#8a7150', 14)),
    cream: std(stucco('#ead9b8')), white: std(stucco('#f1ece0')), terra: std(stucco('#c4795a')), ochre: std(stucco('#dcb27a')), rose: std(stucco('#d9a184')),
    planks: std(planks, { roughness: 0.8 }), thatch: std(thatch, { roughness: 1, side: DoubleSide, bumpScale: 3 }), pave: std(pave, { roughness: 0.78 }),
    trim: solid('#efe5cf', { roughness: 0.7 }), dark: solid('#2b3338', { roughness: 0.25, metalness: 0.2, envMapIntensity: 1.2 }), wood: solid('#7d5634', { roughness: 0.75 }), darkwood: solid('#4e3421', { roughness: 0.7 }), blue: solid('#2f7f93', { roughness: 0.55 }), steel: solid('#b9c2c7', { metalness: 0.75, roughness: 0.32 }), iron: solid('#33393d', { metalness: 0.5, roughness: 0.5 }), rope: solid('#cdb98d', { roughness: 1 }), cloth: solid('#f3eee2', { roughness: 0.95, side: DoubleSide }), red: solid('#b23a2c', { roughness: 0.7 }), yellow: solid('#eeb52b', { roughness: 0.5 }), green: solid('#3d8a4e', { roughness: 0.6 }), black: solid('#1a1d20', { roughness: 0.5 }), orange: solid('#ee6a2c', { roughness: 0.6 }),
    gel: solid('#f4f2ec', { roughness: 0.22, envMapIntensity: 0.9, side: DoubleSide }), navy: solid('#17385c', { roughness: 0.18, envMapIntensity: 1.1, side: DoubleSide }), cream2: solid('#e9dcc3', { roughness: 0.65 }), tint: solid('#1c3c48', { roughness: 0.05, transparent: true, opacity: 0.42, envMapIntensity: 1.6, depthWrite: false, side: DoubleSide }),
  };
  for (const [k, v] of Object.entries(m)) { v.name = k; if (v.map) v.map.repeat.set(M, M); } m.thatch.map.repeat.set(0.6, 0.6); m.planks.map.repeat.set(0.5, 0.5); return m;
}
const plain = (g) => { const k = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(k.attributes)) if (!['position', 'normal', 'uv'].includes(n)) k.deleteAttribute(n); k.morphAttributes = {}; return k; };
// Texture coordinates in metres, chosen by the way each face looks.
export function metric(g) { const k = plain(g), p = k.attributes.position, n = k.attributes.normal, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)), a = x > z && x > y ? p.getZ(i) : p.getX(i), b = y > x && y > z ? p.getZ(i) : p.getY(i); uv.set([a, b], i * 2); } k.setAttribute('uv', new BufferAttribute(uv, 2)); return k; }
export const slab = (w, h, d) => metric(new BoxGeometry(w, h, d));
export const drum = (r0, r1, h, n = 24, open = false) => { const g = plain(new CylinderGeometry(r1, r0, h, n, 1, open)), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * r0, uv.getY(i) * h); return g; };
export const turned = (pts, n = 28) => plain(new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), n));
export const ring = (r, t, n = 28, m = 8) => plain(new TorusGeometry(r, t, m, n));
const arch = (P, x, w, h, pointed) => { const a = x - w / 2, b = x + w / 2, s = h - w / 2; P.moveTo(a, 0); P.lineTo(a, s); if (pointed) { P.quadraticCurveTo(a, s + w * 0.42, x, h + w * 0.12); P.quadraticCurveTo(b, s + w * 0.42, b, s); } else P.absarc(x, s, w / 2, Math.PI, 0, true); P.lineTo(b, 0); P.lineTo(a, 0); };
// A wall of width w, height h and thickness t, standing on y = 0 and centred on x, with real arched openings {x, w, h, y?, pointed?}.
export function archWall(w, h, t, holes) {
  const s = new Shape(); s.moveTo(-w / 2, 0); const doors = holes.filter((o) => !o.y).sort((a, b) => a.x - b.x);
  for (const o of doors) { const a = o.x - o.w / 2, b = o.x + o.w / 2, y = o.h - o.w / 2; s.lineTo(a, 0); if (o.flat) { s.lineTo(a, o.h); s.lineTo(b, o.h); } else { s.lineTo(a, y); if (o.pointed) { s.quadraticCurveTo(a, y + o.w * 0.42, o.x, o.h + o.w * 0.1); s.quadraticCurveTo(b, y + o.w * 0.42, b, y); } else s.absarc(o.x, y, o.w / 2, Math.PI, 0, true); } s.lineTo(b, 0); }
  s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
  for (const o of holes.filter((q) => q.y)) { const p = new Path(), q = new Path(); arch(q, 0, o.w, o.h, o.pointed); p.setFromPoints(q.getPoints(10).map((v) => new Vector2(v.x + o.x, v.y + o.y))); s.holes.push(p); }
  const g = new ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 12 }); g.translate(0, 0, -t / 2); return metric(g);
}
export class Kit {
  constructor(mats, phys, scene) { Object.assign(this, { mats, phys, scene, bins: new Map(), at: [0, 0, 0, 0] }); }
  // Everything added after this stands on this spot, turned by a.
  move(x, y, z, a = 0) { this.at = [x, y, z, a]; return this; }
  world(x, y, z) { const [X, Y, Z, a] = this.at, c = Math.cos(a), s = Math.sin(a); return [X + x * c + z * s, Y + y, Z - x * s + z * c]; }
  add(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const k = plain(g); if (rx) k.rotateX(rx); if (rz) k.rotateZ(rz); if (ry) k.rotateY(ry); k.translate(x, y, z); const [X, Y, Z, a] = this.at; if (a) k.rotateY(a); k.translate(X, Y, Z); const id = `${mat}|${Math.floor((X + x) / 70)}`; this.bins.set(id, [...(this.bins.get(id) ?? []), k]); return this; }
  // A box that is also solid.
  box(mat, w, h, d, x, y, z, turn = 0, name = '') { this.add(mat, slab(w, h, d), x, y, z, 0, turn); this.solid(w, h, d, x, y, z, turn, name); return this; }
  solid(w, h, d, x, y, z, turn = 0, name = '') { const [X, Y, Z] = this.world(x, y, z); this.phys.box(X, Y, Z, w, h, d, this.at[3] + turn, name); return this; }
  post(r, h, x, y, z, name = '') { const [X, Y, Z] = this.world(x, y, z); this.phys.post(X, Y, Z, r, h, name); return this; }
  // An arched wall with solids beside and above every door.
  arches(mat, w, h, t, holes, x, y, z, turn = 0, name = 'wall') {
    this.add(mat, archWall(w, h, t, holes), x, y, z, 0, turn); const c = Math.cos(turn), s = Math.sin(turn), part = (a, b, y0, y1) => { if (b - a > 0.02 && y1 - y0 > 0.02) { const m = (a + b) / 2; this.solid(b - a, y1 - y0, t, x + m * c, y + (y0 + y1) / 2, z - m * s, turn, name); } };
    let from = -w / 2; for (const o of holes.filter((q) => !q.y).sort((a, b) => a.x - b.x)) { part(from, o.x - o.w / 2, 0, h); part(o.x - o.w / 2, o.x + o.w / 2, o.h, h); from = o.x + o.w / 2; } part(from, w / 2, 0, h); return this;
  }
  build(shadow = true) { const g = new Group(); for (const [id, list] of this.bins) { const m = new Mesh(mergeGeometries(list), this.mats[id.split('|')[0]]); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; g.add(m); } this.bins.clear(); this.scene.add(g); return g; }
}
export async function loadRocks() { // three scanned rocks (Poly Haven, CC0), about one metre across
  const bin = await fetch('/3d/world/rocks.bin').then((r) => r.arrayBuffer()), [map, normalMap] = await Promise.all([photo('rock'), photo('rock-n', false)]), mat = wet(new MeshStandardMaterial({ map, normalMap, roughness: 0.95, envMapIntensity: 0.35 })), shapes = [{ n: 595, at: 0, i: 2472 }, { n: 805, at: 23984, i: 2472 }, { n: 439, at: 54688, i: 2022 }].map(({ n, at, i }) => { const a = new Float32Array(bin, at, n * 8), g = new BufferGeometry(), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); for (let k = 0; k < n; k++) { P.set(a.subarray(k * 8, k * 8 + 3), k * 3); N.set(a.subarray(k * 8 + 3, k * 8 + 6), k * 3); U.set([a[k * 8 + 6], a[k * 8 + 7]], k * 2); } g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(N, 3)); g.setAttribute('uv', new BufferAttribute(U, 2)); g.setIndex(new BufferAttribute(new Uint16Array(bin, at + n * 32, i), 1)); return g; });
  return { mat, shapes };
}
