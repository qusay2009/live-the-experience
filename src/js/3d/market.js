import { BoxGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { solid, wet } from './water.js';
import { paint, random } from './textures.js';
import { oneFish } from './fish.js';
import { QUAY } from './shore.js';
import { arms, clap, loadPerson, sit, stand } from './people.js';
import { t } from '../lib/core.js';

// The fish market on the quay beside the jetty: stalls, a cooking corner, a storyteller and a simsimiyya player. Drawn for the game, not a copy of the real market.
const V = (x, y, z) => new Vector3(x, y, z), Y = QUAY.top;
export const WALK = { front: -150.9, back: -156.4, x0: 67, x1: 126 }; // where people can walk on the quay
export const SPOTS = { elder: { x: 78, z: -156.9, seat: 0.46 }, merchant: { x: 87, z: -159.1 }, player: { x: 97.5, z: -157.6, seat: 0.4 }, cook: { x: 107, z: -159.1 }, shopkeeper: { x: 117, z: -159.1 } };

const box = (w, h, d, m, x, y, z) => { const o = new Mesh(new BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const board = (text, back) => paint(512, 128, (g) => { g.fillStyle = back; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#f7e7c4'; g.lineWidth = 7; g.strokeRect(9, 9, 494, 110); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 58px "Cairo Variable", Cairo, Tahoma, sans-serif'; g.fillStyle = '#fff6df'; g.fillText(text, 256, 68, 460); });

export function stall(name, colors, wood) {
  const o = new Group(), cloth = paint(256, 64, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = colors[i % 2]; g.fillRect(i * 32, 0, 32, 64); } g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, 256, 5); }), roof = new Mesh(new PlaneGeometry(4, 2.5), new MeshStandardMaterial({ map: cloth, side: DoubleSide, roughness: 0.9 })), lip = new Mesh(new PlaneGeometry(4, 0.4), roof.material);
  roof.rotation.x = -Math.PI / 2 + 0.2; roof.position.set(0, 2.62, -0.3); lip.position.set(0, 2.18, 0.94); roof.castShadow = true; o.add(roof, lip);
  for (const [x, z, h] of [[-1.9, 0.85, 2.36], [1.9, 0.85, 2.36], [-1.9, -1.4, 2.86], [1.9, -1.4, 2.86]]) { const p = new Mesh(new CylinderGeometry(0.045, 0.05, h, 10), wood); p.position.set(x, h / 2, z); p.castShadow = true; o.add(p); }
  o.add(box(3.6, 0.09, 1.1, wood, 0, 0.88, 0.4), box(3.5, 0.75, 0.05, wood, 0, 0.46, 0.9)); for (const x of [-1.65, 1.65]) o.add(box(0.09, 0.85, 0.9, wood, x, 0.43, 0.4));
  const sign = new Mesh(new PlaneGeometry(2.1, 0.52), new MeshStandardMaterial({ map: board(name, colors[0]), roughness: 0.7 })); sign.position.set(0, 0.5, 0.94); o.add(sign); return o;
}
// The five-string lyre of the Red Sea: a skin-covered bowl, two arms and a crossbar.
export function simsimiyya() {
  const o = new Group(), wood = solid('#6d4022', { roughness: 0.5 }), skin = solid('#e9d6ad', { roughness: 0.8 }), bowl = new Mesh(new LatheGeometry([[0, -0.09], [0.1, -0.08], [0.16, -0.03], [0.17, 0]].map(([x, y]) => new Vector2(x, y)), 26), wood), face = new Mesh(new CylinderGeometry(0.17, 0.17, 0.012, 28), skin), bar = new Mesh(new CylinderGeometry(0.014, 0.014, 0.44, 10), wood);
  bowl.rotation.x = face.rotation.x = Math.PI / 2; bar.rotation.z = Math.PI / 2; bar.position.y = 0.55; o.add(bowl, face, bar);
  for (const s of [-1, 1]) { const a = new Mesh(new CylinderGeometry(0.012, 0.015, 0.52, 10), wood); a.position.set(s * 0.15, 0.32, 0); a.rotation.z = -s * 0.13; o.add(a); }
  for (let i = 0; i < 5; i++) { const k = (i - 2) / 2, w = new Mesh(new CylinderGeometry(0.0018, 0.0018, 0.62, 5), solid('#fff8e0', { metalness: 0.4 })); w.position.set(k * 0.09, 0.25, 0.022); w.rotation.z = -k * 0.09; o.add(w); }
  o.traverse((x) => { x.castShadow = true; }); return o;
}
// A palm-leaf basket. fill(list) lays the caught fish in it.
export function makeBasket(size = 1) {
  const weave = paint(256, 128, (g) => { g.fillStyle = '#b08a4e'; g.fillRect(0, 0, 256, 128); for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? '#d8b875' : '#8f6a35'; g.fillRect(x * 16 + 1, y * 16 + 1, 14, 14); } }), o = new Group(), side = new Mesh(new CylinderGeometry(0.3, 0.22, 0.26, 28, 1, true), new MeshStandardMaterial({ map: weave, side: DoubleSide, roughness: 0.95 })), base = new Mesh(new CylinderGeometry(0.22, 0.22, 0.02, 28), side.material), rim = new Mesh(new TorusGeometry(0.3, 0.018, 8, 34), solid('#9a7038')), pile = new Group();
  side.position.y = 0.13; base.position.y = 0.01; rim.rotation.x = Math.PI / 2; rim.position.y = 0.26; o.add(side, base, rim, pile); o.scale.setScalar(size); o.traverse((x) => { x.castShadow = true; });
  o.userData.fill = (list) => { pile.clear(); list.slice(-9).forEach((f, i) => { const m = oneFish(f.key); m.scale.setScalar(Math.min(0.46, 0.2 + f.cm / 220)); m.position.set(Math.sin(i * 2.4) * 0.07, 0.16 + i * 0.022, Math.cos(i * 2.4) * 0.07); m.rotation.set(-0.35, i * 1.9, 1.35); pile.add(m); }); };
  return o;
}

export async function makeMarket() {
  const g = new Group(), r = random(12), wood = solid('#8a623a', { roughness: 0.8 }), names = Object.keys(SPOTS), folk = {}, people = await Promise.all(names.map(loadPerson)); names.forEach((n, i) => { folk[n] = people[i]; });
  const place = (o, n) => { o.position.set(SPOTS[n].x, Y, -158.4); g.add(o); return o; };
  const fishStall = place(stall(t('سمك أبو سالم', 'Abu Salem’s fish'), ['#1d6f9c', '#f5f1e6'], wood), 'merchant'), ice = wet(new MeshStandardMaterial({ color: '#e6f3f7', roughness: 0.25 }));
  for (const x of [-1.15, 0, 1.15]) { fishStall.add(box(1.05, 0.1, 0.9, solid('#dfe7ea', { roughness: 0.3 }), x, 0.97, 0.4)); const heap = new Mesh(new SphereGeometry(0.5, 20, 10, 0, 6.3, 0, 1.2), ice); heap.scale.set(0.95, 0.12, 0.8); heap.position.set(x, 1.0, 0.4); fishStall.add(heap); }
  ['emperor', 'goat', 'grouper', 'tuna', 'jack', 'rabbit', 'hind', 'goat', 'emperor'].forEach((k, i) => { const f = oneFish(k); f.scale.setScalar(k === 'tuna' ? 0.62 : 0.42); f.position.set(-1.4 + i * 0.35, 1.1, 0.4 + (r() - 0.5) * 0.12); f.rotation.set(0, (r() - 0.5) * 0.4, 1.4); fishStall.add(f); });
  const scale = box(0.36, 0.14, 0.32, solid('#d5483a', { roughness: 0.4 }), 1.45, 1.05, 0.1); fishStall.add(scale);
  const kitchen = place(stall(t('صيادية أم راشد', 'Umm Rashed’s sayadieh'), ['#c4532f', '#f7ead0'], wood), 'cook'), steel = solid('#b9c0c4', { metalness: 0.7, roughness: 0.3 }), pot = new Mesh(new CylinderGeometry(0.34, 0.3, 0.34, 30, 1, true), steel), rice = new Mesh(new CylinderGeometry(0.325, 0.325, 0.02, 30), solid('#d08a3a', { roughness: 0.9 })), spoon = new Mesh(new CylinderGeometry(0.012, 0.016, 0.62, 8), wood);
  pot.material.side = DoubleSide; pot.position.set(-0.3, 1.1, 0.35); rice.position.set(-0.3, 1.2, 0.35); spoon.position.set(-0.3, 1.42, 0.3); kitchen.add(pot, rice, spoon);
  for (const [x, c] of [[0.6, '#e8c14a'], [0.95, '#b5301b'], [1.3, '#7a4a22']]) { const b = new Mesh(new CylinderGeometry(0.13, 0.09, 0.09, 20), solid('#f1ece0')), s = new Mesh(new SphereGeometry(0.12, 16, 8, 0, 6.3, 0, 1.5), solid(c, { roughness: 1 })); b.position.set(x, 0.97, 0.45); s.position.set(x, 0.99, 0.45); s.scale.y = 0.6; kitchen.add(b, s); }
  const shop = place(stall(t('عدّة رامي', 'Rami’s sea gear'), ['#0f8f8a', '#fbf3df'], wood), 'shopkeeper'); [[-1.1, 0.8], [-0.3, 1], [0.6, 1.2]].forEach(([x, s]) => { const b = makeBasket(s); b.position.set(x, 0.93, 0.4); shop.add(b); });
  for (let i = 0; i < 4; i++) { const p = new Mesh(new CylinderGeometry(0.008, 0.02, 2.3, 8), solid(['#16324a', '#7a2730', '#2c5a3c', '#3a3a3a'][i])); p.position.set(1.2 + i * 0.16, 1.5, -0.6); p.rotation.x = 0.12; shop.add(p); } const ring = new Mesh(new TorusGeometry(0.28, 0.07, 10, 30), solid('#f0652b')); ring.position.set(-1.9, 1.7, 0.92); shop.add(ring);
  g.add(box(1.9, 0.07, 0.5, wood, SPOTS.elder.x, Y + 0.44, SPOTS.elder.z - 0.05), box(1.9, 0.5, 0.06, wood, SPOTS.elder.x, Y + 0.78, SPOTS.elder.z - 0.32)); for (const x of [-0.8, 0.8]) g.add(box(0.07, 0.44, 0.44, wood, SPOTS.elder.x + x, Y + 0.22, SPOTS.elder.z - 0.05));
  const rug = new Mesh(new PlaneGeometry(2.6, 1.7), new MeshStandardMaterial({ roughness: 1, map: paint(256, 168, (c) => { c.fillStyle = '#8d2430'; c.fillRect(0, 0, 256, 168); for (let i = 0; i < 6; i++) { c.fillStyle = ['#e2b04a', '#1f3f57', '#f1e3c4'][i % 3]; c.fillRect(12 + i * 40, 0, 9, 168); } c.fillStyle = '#f1e3c4'; for (let x = 0; x < 256; x += 32) for (let y = 14; y < 168; y += 46) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 10, y + 12); c.lineTo(x, y + 24); c.lineTo(x - 10, y + 12); c.fill(); } }) })); rug.rotation.x = -Math.PI / 2; rug.position.set(SPOTS.player.x, Y + 0.02, SPOTS.player.z + 0.2); rug.receiveShadow = true; g.add(rug, box(0.5, 0.4, 0.42, solid('#a5342f', { roughness: 0.9 }), SPOTS.player.x, Y + 0.2, SPOTS.player.z - 0.05));
  const lyre = simsimiyya(); lyre.position.set(0.02, 0.72, 0.27); lyre.rotation.set(-0.25, 0.2, 0.32); folk.player.root.add(lyre); { const face = new Group(); face.rotation.y = Math.PI; folk.player.root.add(face); face.add(lyre); }
  for (const n of names) { const p = folk[n], s = SPOTS[n]; p.root.position.set(s.x, Y, s.z); p.root.rotation.y = Math.PI; g.add(p.root); }
  // a bright ring under whoever can be spoken to
  const halo = new Mesh(new TorusGeometry(0.62, 0.035, 8, 48), new MeshBasicMaterial({ color: '#ffd34f' })); halo.rotation.x = Math.PI / 2; halo.visible = false; g.add(halo);
  // talking: who is speaking now; music: the player plays and the others clap
  g.userData = { folk, halo, tick(now, { talking = '', music = false, near = '' } = {}) {
    halo.visible = Boolean(near) && !talking; if (near) halo.position.set(SPOTS[near].x, Y + 0.05, -156.1);
    for (const n of names) {
      const p = folk[n], s = SPOTS[n], on = talking === n, w = now + s.x; if (s.seat) sit(p, s.seat, { lean: n === 'player' ? 0.12 : 0.03, open: 0.2 }); else stand(p, { bend: 0.05, wide: 0.1, sway: Math.sin(w * 0.7) * 0.03 });
      const gesture = on ? Math.sin(now * 3.1) * 0.08 : 0;
      if (n === 'player') { const pick = music || on ? Math.sin(now * 11) * 0.05 : 0; p.reach('R', V(-0.05 + pick, 0.74, 0.40), V(-1, -0.4, 0)); p.hand('R', V(0.8, -0.3, 0.3), V(0.2, 0.9, 0.3)); p.curl('R', 0.7); p.reach('L', V(0.16, 1.0 + Math.sin(now * 2.7) * 0.02, 0.3), V(1, -0.6, 0)); p.hand('L', V(-0.6, 0.7, 0.3), V(-0.2, 0.6, -0.7)); p.curl('L', 0.5 + Math.sin(now * 5.5) * 0.15); p.turn('Head', 0.18 + (music ? Math.sin(now * 5.6) * 0.05 : 0), -0.15, 0.05); continue; }
      if (music && !on && n !== 'cook') { clap(p, now + s.x * 0.01, s.seat ? 1.0 : 1.22); continue; }
      if (n === 'cook') { const a = now * 1.6; p.reach('R', V(-0.12 + Math.cos(a) * 0.07, 1.36, 0.62 + Math.sin(a) * 0.07), V(-1, -0.6, 0)); p.hand('R', V(0.3, -0.5, 0.8), V(0.8, 0.4, 0)); p.curl('R', 1.0); p.reach('L', V(0.3, 1.1 + gesture, 0.4), V(1, -0.6, -0.2)); p.hand('L', V(-0.3, 0.3, 1), V(-0.7, 0.6, 0)); p.curl('L', 0.4); spoon.rotation.set(Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12); }
      else if (on) { for (const [side, k] of [['L', 1], ['R', -1]]) { p.reach(side, V(k * 0.26, (s.seat ? 0.92 : 1.18) + gesture * k, 0.36), V(k, -0.7, -0.1)); p.hand(side, V(-k * 0.15, 0.25 + gesture, 1), V(k * 0.4, 0.9, 0)); p.curl(side, 0.25); } }
      else if (s.seat) { for (const [side, k] of [['L', 1], ['R', -1]]) { p.reach(side, V(k * 0.17, 0.62, 0.38), V(k, 0, -0.3)); p.hand(side, V(-k * 0.1, -0.3, 1), V(-k * 0.8, 0.4, 0)); p.curl(side, 0.35); } } else arms(p);
      p.turn('Head', 0.05 + (on ? Math.sin(now * 2.3) * 0.05 : 0), Math.sin(w * 0.5) * (on ? 0.05 : 0.3), 0);
    } } };
  g.userData.tick(0); return g;
}
