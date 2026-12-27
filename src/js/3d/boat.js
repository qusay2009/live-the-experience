import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { solid, wet } from './water.js';
import { paint } from './textures.js';

// A small open Aqaba fishing boat: turquoise rail, red hull, white inside, outboard motor. Bow points to -z. 6.6 m long.
export const LENGTH = 6.6, FLOOR = 0.12;
const half = (u) => 1.02 * Math.min(1, 0.80 + 0.35 * Math.sin(Math.PI * Math.min(u * 1.15, 1))) * (1 - Math.max(0, (u - 0.42) / 0.58) ** 2.4); // u: 0 stern, 1 bow
const sheer = (u) => 0.62 + 0.10 * (1 - u) ** 2 + 0.55 * Math.max(0, u - 0.35) ** 1.7;
const keel = (u) => -0.34 + 0.80 * Math.max(0, (u - 0.66) / 0.34) ** 2.3;

function shell(inset, floor) {
  const L = 44, S = 14, pos = [], uv = [], index = [];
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
export function makeBoat() {
  const boat = new Group(), add = (g, m, x = 0, y = 0, z = 0) => { const o = new Mesh(g, m); o.position.set(x, y, z); boat.add(o); return o; };
  const planks = (base, line) => paint(256, 256, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '30,10,0'},.05)`; g.fillRect(Math.random() * 256, Math.random() * 256, 20 + Math.random() * 50, 1); }
    g.fillStyle = line; for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 256, 2);
  });
  const hull = paint(512, 256, (g) => { // painted from the keel (bottom) up to the rail
    g.fillStyle = '#9c3527'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#f3efe4'; g.fillRect(0, 70, 512, 16); g.fillStyle = '#0f8f96'; g.fillRect(0, 0, 512, 70);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '20,5,0'},.06)`; g.fillRect(Math.random() * 512, Math.random() * 256, 30 + Math.random() * 70, 1); }
    g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 24; y < 256; y += 26) g.fillRect(0, y, 512, 1.5);
  });
  hull.wrapS = 1000; hull.repeat.set(0.5, 1);
  add(shell(0), wet(new MeshStandardMaterial({ map: hull, roughness: 0.42, side: DoubleSide })));
  const inside = planks('#e9e4d6', 'rgba(60,40,20,.35)'); inside.wrapS = 1000;
  add(shell(0.07, FLOOR - 0.06), wet(new MeshStandardMaterial({ map: inside, roughness: 0.7, side: DoubleSide })));
  boat.add(...rail(0.01, 0.055, '#18a7a8'), ...rail(-0.16, 0.022, '#f6f1e2', 0, 1, 0.0));
  const wood = wet(new MeshStandardMaterial({ map: planks('#b98a55', 'rgba(50,25,5,.5)'), roughness: 0.65 })), white = solid('#efece2'), black = solid('#20262b', { roughness: 0.35 });
  const transom = add(new BoxGeometry(1.62, 0.95, 0.09), solid('#9c3527'), 0, 0.22, LENGTH / 2 - 0.02); transom.scale.y = 0.98;
  for (const [z, w] of [[2.2, 1.5], [0.55, 1.62], [-1.25, 1.3]]) add(new BoxGeometry(w, 0.05, 0.36), wood, 0, 0.45, z);
  add(new BoxGeometry(1.1, 0.03, 3.7), wood, 0, FLOOR - 0.01, 0.9);
  // small deck that closes the bow
  const deck = new BufferGeometry(), tipZ = -LENGTH / 2, backZ = LENGTH / 2 - 0.8 * LENGTH, w = half(0.8) - 0.03;
  deck.setAttribute('position', new BufferAttribute(new Float32Array([-w, sheer(0.8) + 0.01, backZ, w, sheer(0.8) + 0.01, backZ, 0, sheer(0.9) + 0.09, (tipZ + backZ) / 2, -half(0.9), sheer(0.9), (tipZ + backZ) / 2, half(0.9), sheer(0.9), (tipZ + backZ) / 2, 0, sheer(1) + 0.02, tipZ - 0.02]), 3));
  deck.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0.5, 0.5, 0.1, 0.5, 0.9, 0.5, 0.5, 1]), 2)); deck.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 3, 2, 5, 2, 4, 5]); deck.computeVertexNormals();
  const cap = add(deck, wood); cap.material = wet(new MeshStandardMaterial({ map: wood.map, roughness: 0.6, side: DoubleSide }));
  // outboard
  const cowl = add(new SphereGeometry(0.24, 18, 12), black, 0, 0.98, LENGTH / 2 + 0.2); cowl.scale.set(0.85, 1.05, 1.25);
  add(new CylinderGeometry(0.2, 0.17, 0.2, 14), black, 0, 0.78, LENGTH / 2 + 0.2); add(new BoxGeometry(0.1, 1.05, 0.2), solid('#59646c', { metalness: 0.4 }), 0, 0.2, LENGTH / 2 + 0.22);
  const tiller = add(new CylinderGeometry(0.025, 0.03, 0.6, 8), black, 0, 0.93, LENGTH / 2 - 0.25); tiller.rotation.x = 1.45;
  // crate, bucket, rope, life ring
  add(new BoxGeometry(0.62, 0.36, 0.42), solid('#2368a8', { roughness: 0.5 }), 0.38, 0.32, -0.45); add(new BoxGeometry(0.66, 0.06, 0.46), white, 0.38, 0.52, -0.45);
  const bucket = add(new CylinderGeometry(0.17, 0.13, 0.32, 16, 1, true), solid('#f6b93b', { side: DoubleSide }), -0.5, 0.28, 1.35); bucket.rotation.y = 0.4;
  for (let i = 0; i < 4; i++) { const coil = add(new TorusGeometry(0.21 - i * 0.02, 0.022, 6, 24), solid('#d8c79c'), -0.12, FLOOR + 0.03 + i * 0.035, -2.0); coil.rotation.x = Math.PI / 2; }
  const ring = add(new TorusGeometry(0.24, 0.062, 10, 28), solid('#ff6b4a', { roughness: 0.5 }), 0.3, 0.52, 2.2); ring.rotation.x = Math.PI / 2;
  return boat;
}
// Rides the waves: height from the middle, pitch and roll from the slope along and across.
export function float(boat, height, t, dt, { heel = 0, trim = 0, sink = 0 } = {}) {
  const a = boat.rotation.y, s = Math.sin(a), c = Math.cos(a), { x, z } = boat.position, k = 1 - Math.exp(-dt * 5);
  const bow = height(x - s * 2.4, z - c * 2.4, t), stern = height(x + s * 2.4, z + c * 2.4, t), right = height(x + c * 0.9, z - s * 0.9, t), left = height(x - c * 0.9, z + s * 0.9, t);
  boat.rotation.order = 'YXZ';
  boat.position.y += ((bow + stern + right + left) / 4 - sink - boat.position.y) * k;
  boat.rotation.x += (Math.atan2(bow - stern, 4.8) + trim - boat.rotation.x) * k; boat.rotation.z += (Math.atan2(right - left, 1.8) * 0.75 + heel - boat.rotation.z) * k;
}
