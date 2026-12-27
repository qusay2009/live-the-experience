import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wet } from './water.js';
import { paint, random } from './textures.js';

// A fish 1 unit long, nose at +z. shape: tall and wide are the body's greatest height and width; nose moves that point forward.
// The texture's left 80% wraps the body (left = nose, top = back), the right 20% is fins.
function body({ tall, wide, nose = 1, snout = 0.6, fork = 0.6, dorsal = 0.12, anal = 0.1 }) {
  const L = 22, S = 12, pos = [], uv = [], index = [], prof = (u) => Math.sin(Math.PI * Math.min(1, u ** (0.72 / nose))) ** snout * (1 - 0.10 * u) + 0.13 * u ** 3;
  for (let i = 0; i <= L; i++) { const u = i / L, h = (tall / 2) * prof(u) * (i ? 1 : 0.02), w = (wide / 2) * prof(u) * (1 - 0.55 * u ** 2) * (i ? 1 : 0.02); for (let j = 0; j <= S; j++) { const a = (j / S) * 6.28318, y = Math.cos(a), x = Math.sin(a); pos.push(w * Math.sign(x) * Math.abs(x) ** 0.9, h * y, 0.5 - u * 0.84); uv.push(0.004 + u * 0.79, 0.5 + y * 0.5); } }
  for (let i = 0; i < L; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const skin = new BufferGeometry(); skin.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); skin.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); skin.setIndex(index); skin.computeVertexNormals();
  const fin = (inner, outer, thick = 0.004) => { // a thin sheet between two edges, each a list of [z, y, x]
    const P = [], U = [], I = [], n = inner.length;
    [inner, outer].forEach((e, k) => e.forEach(([z, y, x = 0], i) => { P.push(x + thick * (i % 2 ? 1 : -1), y, z); U.push(0.82 + 0.16 * k, i / (n - 1)); }));
    for (let i = 0; i < n - 1; i++) I.push(i, i + 1, n + i, n + i, i + 1, n + i + 1);
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(U), 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  };
  const edge = (u, s) => (tall / 2) * prof(u) * s * 0.94, z = (u) => 0.5 - u * 0.84, range = (a, b, k = 10) => Array.from({ length: k + 1 }, (_, i) => a + (b - a) * (i / k));
  const parts = [skin,
    fin(range(0.28, 0.93).map((u) => [z(u), edge(u, 1)]), range(0.28, 0.93).map((u, i) => [z(u) - 0.05, edge(u, 1) + dorsal * Math.sin(Math.PI * Math.min(1, 0.25 + i * 0.075)) ** 0.7])),
    fin(range(0.6, 0.93, 6).map((u) => [z(u), edge(u, -1)]), range(0.6, 0.93, 6).map((u, i) => [z(u) - 0.05, edge(u, -1) - anal * Math.sin(Math.PI * Math.min(1, 0.3 + i * 0.11))])),
    fin(range(-1, 1, 8).map((k) => [-0.335, k * edge(1, 1) * 1.1]), range(-1, 1, 8).map((k) => [-0.41 - 0.09 * (1 - fork) - 0.12 * fork * Math.abs(k) ** 1.4 - 0.0, k * tall * (0.24 + 0.2 * fork) + k * 0.045])),
    ...[1, -1].map((s) => fin(range(0, 1, 4).map((k) => [z(0.32), -tall * (0.05 + 0.09 * k), s * wide * 0.46]), range(0, 1, 4).map((k) => [z(0.32) - 0.15 + 0.05 * k, -tall * (0.05 + 0.30 * k), s * (wide * 0.5 + 0.09)]), 0)),
    ...[1, -1].map((s) => fin(range(0.3, 0.42, 3).map((u) => [z(u), edge(u, -0.95), s * 0.02]), range(0.3, 0.42, 3).map((u) => [z(u) - 0.11, edge(u, -1) - 0.07, s * 0.05])))];
  return mergeGeometries(parts);
}
const W = 640, H = 256, B = W * 0.8;
const eye = (g, u, y, r, ring = '#e9d26a') => { [[r * 1.12, ring], [r * 0.72, '#0b0b0d']].forEach(([q, f]) => { g.fillStyle = f; g.beginPath(); g.ellipse(u * B, y * H, q, q * 1.15, 0, 0, 7); g.fill(); }); g.fillStyle = '#fff'; g.beginPath(); g.arc(u * B - r * 0.22, y * H - r * 0.3, r * 0.2, 0, 7); g.fill(); };
const wash = (g, stops, x = 0, w = W) => { const k = g.createLinearGradient(0, 0, 0, H); stops.forEach(([s, f]) => k.addColorStop(s, f)); g.fillStyle = k; g.fillRect(x, 0, w, H); };
const scales = (g, a = 0.08) => { g.strokeStyle = `rgba(0,0,0,${a})`; g.lineWidth = 1; for (let y = 0; y < H; y += 9) for (let x = B * 0.24; x < B; x += 11) { g.beginPath(); g.arc(x + (y % 18 ? 5 : 0), y, 6, -1.4, 1.4); g.stroke(); } };
const rays = (g, base, line) => { g.fillStyle = base; g.fillRect(B, 0, W - B, H); g.strokeStyle = line; g.lineWidth = 2; for (let y = 4; y < H; y += 12) { g.beginPath(); g.moveTo(B, y); g.lineTo(W, y); g.stroke(); } };
const band = (g, u, w, f, bend = 14) => { g.strokeStyle = f; g.lineWidth = w; g.beginPath(); g.moveTo(u * B + bend, -10); g.quadraticCurveTo(u * B - bend, H / 2, u * B + bend, H + 10); g.stroke(); };

// Real Red Sea species. ar/en are common names; note is one true thing worth knowing.
export const SPECIES = {
  goldie: { ar: 'أنثياس البحر الأحمر', en: 'Sea goldie', latin: 'Pseudanthias squamipinnis', size: 0.13, shape: { tall: 0.33, wide: 0.15, fork: 1, dorsal: 0.13 }, noteAr: 'تعيش أسراباً فوق المرجان، وتبدأ حياتها إناثاً ثم قد يتحول بعضها إلى ذكور.', noteEn: 'Lives in clouds above the coral. All start life female, and some later become male.',
    draw: (g) => { wash(g, [[0, '#ff7a1e'], [0.55, '#ff9a3f'], [1, '#ffc58a']]); scales(g, 0.06); g.strokeStyle = '#b45cd6'; g.lineWidth = 7; g.beginPath(); g.moveTo(B * 0.1, H * 0.5); g.lineTo(B * 0.26, H * 0.62); g.stroke(); rays(g, '#ff8f3a', '#ffcf8f'); eye(g, 0.1, 0.42, 15, '#9a7be0'); } },
  chromis: { ar: 'كروميس أخضر', en: 'Blue-green chromis', latin: 'Chromis viridis', size: 0.1, shape: { tall: 0.42, wide: 0.16, fork: 0.9 }, noteAr: 'تختبئ بين أغصان المرجان المتفرع عند الخطر، فلا بيت لها من دونه.', noteEn: 'Dives between branching corals when it senses danger. Without them it has no home.',
    draw: (g) => { wash(g, [[0, '#3fb6b0'], [0.5, '#7fe3d2'], [1, '#d6fff2']]); scales(g, 0.09); rays(g, '#8fe6d8', '#d8fff6'); eye(g, 0.11, 0.42, 15, '#d8f6ee'); } },
  clown: { ar: 'سمكة المهرّج ذات الشريطين', en: 'Two-band anemonefish', latin: 'Amphiprion bicinctus', size: 0.15, shape: { tall: 0.46, wide: 0.21, fork: 0.25, dorsal: 0.1 }, noteAr: 'تعيش بين أذرع شقائق النعمان وتحميها، وكل منهما يحتاج الآخر.', noteEn: 'Shelters among an anemone’s arms and defends it. Each needs the other.',
    draw: (g) => { wash(g, [[0, '#8a4a12'], [0.35, '#e98a17'], [1, '#ffc23b']]); band(g, 0.24, 46, '#17110d'); band(g, 0.24, 32, '#eef7ff'); band(g, 0.58, 36, '#17110d'); band(g, 0.58, 22, '#eef7ff'); scales(g, 0.05); rays(g, '#ffb02e', '#ffd983'); eye(g, 0.11, 0.4, 16, '#f7b23a'); } },
  butterfly: { ar: 'سمكة الفراشة المقنّعة', en: 'Masked butterflyfish', latin: 'Chaetodon semilarvatus', size: 0.23, shape: { tall: 0.74, wide: 0.13, nose: 0.92, snout: 0.8, fork: 0, dorsal: 0.09, anal: 0.09 }, noteAr: 'تعيش في البحر الأحمر وخليج عدن فقط، وغالباً تسبح أزواجاً.', noteEn: 'Found only in the Red Sea and Gulf of Aden, often swimming in pairs.',
    draw: (g) => { wash(g, [[0, '#f0b400'], [0.5, '#ffd21f'], [1, '#ffd94a']]); g.strokeStyle = 'rgba(214,120,10,.75)'; g.lineWidth = 3; for (let u = 0.24; u < 0.98; u += 0.055) { g.beginPath(); g.moveTo(u * B, 0); g.lineTo(u * B - 8, H); g.stroke(); } g.fillStyle = '#4d6b8f'; g.beginPath(); g.ellipse(B * 0.17, H * 0.47, 38, 44, 0.3, 0, 7); g.fill(); rays(g, '#ffcc1a', '#fff0a8'); eye(g, 0.135, 0.42, 14, '#31445c'); } },
  puffer: { ar: 'سمكة النفّيخة المقنّعة', en: 'Masked puffer', latin: 'Arothron diadematus', size: 0.3, shape: { tall: 0.42, wide: 0.36, nose: 1.1, snout: 0.5, fork: 0, dorsal: 0.08, anal: 0.07 }, noteAr: 'تنفخ جسمها إذا خافت، وهذا يرهقها. لذلك نراقبها من بعيد ولا نلمسها.', noteEn: 'Puffs up when frightened, which exhausts it. So we watch from a distance and never touch.',
    draw: (g) => { wash(g, [[0, '#7d7a68'], [0.5, '#cfc8ae'], [1, '#f6f1de']]); const r = random(9); g.fillStyle = 'rgba(70,66,52,.5)'; for (let i = 0; i < 420; i++) { g.beginPath(); g.arc(B * 0.2 + r() * B * 0.8, r() ** 1.4 * H * 0.8, 2 + r() * 4, 0, 7); g.fill(); } g.fillStyle = '#1b1a18'; g.beginPath(); g.ellipse(B * 0.18, H * 0.33, 62, 26, 0.12, 0, 7); g.fill(); g.beginPath(); g.ellipse(B * 0.34, H * 0.52, 26, 44, 0, 0, 7); g.fill(); g.fillRect(0, H * 0.3, 16, H * 0.4); rays(g, '#cbbf8a', '#efe6bd'); eye(g, 0.17, 0.33, 15, '#e8b63a'); } },
  tuna: { ar: 'تونة (فتلة)', en: 'Skipjack tuna', latin: 'Katsuwonus pelamis', size: 0.62, shape: { tall: 0.25, wide: 0.18, nose: 1.0, snout: 0.75, fork: 1, dorsal: 0.035, anal: 0.03 }, noteAr: 'سبّاحة سريعة من المياه المفتوحة، تمرّ في الخليج أسراباً.', noteEn: 'A fast open-water swimmer that passes through the gulf in schools.',
    draw: (g) => { wash(g, [[0, '#0f2b4d'], [0.36, '#2d5f8f'], [0.5, '#a9bccb'], [1, '#f2f5f6']]); g.strokeStyle = 'rgba(30,45,60,.75)'; g.lineWidth = 6; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(B * 0.34, H * (0.62 + i * 0.075)); g.quadraticCurveTo(B * 0.7, H * (0.72 + i * 0.07), B * 0.95, H * (0.52 + i * 0.03)); g.stroke(); } rays(g, '#3a5168', '#8ea3b5'); eye(g, 0.12, 0.46, 13, '#cfd8dc'); } },
  emperor: { ar: 'شعور', en: 'Spangled emperor', latin: 'Lethrinus nebulosus', size: 0.52, shape: { tall: 0.38, wide: 0.18, nose: 0.95, snout: 0.68, fork: 0.6 }, noteAr: 'تتغذى فوق الرمل قرب الشعاب، فالشعاب السليمة تعني صيداً مستمراً.', noteEn: 'Feeds over sand beside reefs, so a healthy reef keeps fishing alive.',
    draw: (g) => { wash(g, [[0, '#9a8a3e'], [0.5, '#d8cd86'], [1, '#f5f0d8']]); scales(g, 0.12); g.fillStyle = 'rgba(120,190,230,.85)'; for (let y = 14; y < H * 0.8; y += 18) for (let x = B * 0.26; x < B * 0.95; x += 22) { g.beginPath(); g.arc(x + (y % 36 ? 11 : 0), y, 3, 0, 7); g.fill(); } g.strokeStyle = 'rgba(80,150,210,.8)'; g.lineWidth = 5; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(B * 0.13, H * 0.45); g.lineTo(B * (0.02 + i * 0.03), H * (0.6 + i * 0.07)); g.stroke(); } rays(g, '#d8c978', '#f3e8b0'); eye(g, 0.15, 0.38, 14, '#d9b23f'); } },
  jack: { ar: 'جش أزرق الزعانف', en: 'Bluefin trevally', latin: 'Caranx melampygus', size: 0.58, shape: { tall: 0.36, wide: 0.16, nose: 0.95, snout: 0.7, fork: 1, dorsal: 0.08 }, noteAr: 'صيّاد نهاري سريع يدور حول أطراف الشعاب.', noteEn: 'A quick daytime hunter that patrols reef edges.',
    draw: (g) => { wash(g, [[0, '#2f6f86'], [0.45, '#8fb6b4'], [1, '#eaf0ea']]); scales(g, 0.07); const r = random(3); g.fillStyle = 'rgba(20,60,110,.7)'; for (let i = 0; i < 130; i++) { g.beginPath(); g.arc(B * 0.15 + r() * B * 0.8, r() * H * 0.6, 2.4, 0, 7); g.fill(); } rays(g, '#1c7fd6', '#7cc4ff'); eye(g, 0.12, 0.42, 14, '#dfe8d0'); } },
  goat: { ar: 'سلطان إبراهيم (سبلان)', en: 'Red Sea goatfish', latin: 'Parupeneus forsskali', size: 0.3, shape: { tall: 0.27, wide: 0.17, nose: 0.95, snout: 0.66, fork: 0.9, dorsal: 0.09, anal: 0.06 }, noteAr: 'تحت ذقنه شاربان يفتّش بهما الرمل عن طعامه.', noteEn: 'Two whiskers under its chin feel through the sand for food.',
    draw: (g) => { wash(g, [[0, '#8a5a3c'], [0.36, '#d9a98a'], [0.55, '#f6ece4'], [1, '#fffaf4']]); scales(g, 0.1); g.strokeStyle = '#3a2016'; g.lineWidth = 17; g.beginPath(); g.moveTo(0, H * 0.5); g.quadraticCurveTo(B * 0.4, H * 0.34, B * 0.8, H * 0.38); g.stroke(); g.fillStyle = '#f7d23c'; g.fillRect(B * 0.8, 0, B * 0.2, H); g.fillStyle = '#1d1512'; g.beginPath(); g.ellipse(B * 0.86, H * 0.33, 15, 20, 0, 0, 7); g.fill(); rays(g, '#f3cf55', '#fbeaa6'); eye(g, 0.14, 0.38, 13, '#e6b9a0'); } },
  rabbit: { ar: 'سيجان بيادي', en: 'Marbled rabbitfish', latin: 'Siganus rivulatus', size: 0.3, shape: { tall: 0.36, wide: 0.13, nose: 0.98, snout: 0.75, fork: 0.7, dorsal: 0.1, anal: 0.09 }, noteAr: 'يأكل الطحالب فيخفف زحفها على المرجان. أشواكه سامة، فلا تمسكه بيدك.', noteEn: 'It eats algae, which would otherwise crowd the coral. Its spines are venomous, so do not grab it.',
    draw: (g) => { wash(g, [[0, '#5f6a4a'], [0.5, '#a9ad86'], [1, '#e9e8d2']]); g.strokeStyle = 'rgba(190,150,60,.6)'; g.lineWidth = 4; for (let y = H * 0.35; y < H; y += 20) { g.beginPath(); g.moveTo(B * 0.22, y); for (let x = B * 0.22; x < B; x += 24) g.quadraticCurveTo(x + 12, y + (x % 48 ? 6 : -6), x + 24, y); g.stroke(); } rays(g, '#8b9068', '#c9caa2'); eye(g, 0.12, 0.4, 14, '#d8cf9a'); } },
  hind: { ar: 'شرني (هامور مرجاني)', en: 'Coral hind', latin: 'Cephalopholis miniata', size: 0.4, shape: { tall: 0.37, wide: 0.2, nose: 0.95, snout: 0.62, fork: 0, dorsal: 0.1, anal: 0.09 }, noteAr: 'يبدأ حياته أنثى ثم قد يصير ذكراً، فإذا صدنا الكبار كلهم اختلّ التكاثر.', noteEn: 'It starts life female and may later become male, so taking all the large ones upsets breeding.',
    draw: (g) => { wash(g, [[0, '#b5301b'], [0.6, '#e4532c'], [1, '#f08a5a']]); const r = random(5); for (let i = 0; i < 150; i++) { const x = r() * B, y = r() * H; g.fillStyle = '#16305e'; g.beginPath(); g.arc(x, y, 5.6, 0, 7); g.fill(); g.fillStyle = '#7fc4ff'; g.beginPath(); g.arc(x, y, 3.8, 0, 7); g.fill(); } rays(g, '#c23a20', '#ef7a4c'); eye(g, 0.13, 0.36, 14, '#ffb35c'); } },
  grouper: { ar: 'دغمة (هامور صغير)', en: 'Blacktip grouper', latin: 'Epinephelus fasciatus', size: 0.38, shape: { tall: 0.35, wide: 0.2, nose: 0.95, snout: 0.62, fork: 0, dorsal: 0.1, anal: 0.08 }, noteAr: 'يكمن في شقوق الشعاب وينقضّ على فريسته. إذا مات المرجان ضاع مخبؤه.', noteEn: 'It hides in cracks of the reef and lunges at prey. When coral dies, its shelter is gone.',
    draw: (g) => { wash(g, [[0, '#a8512f'], [0.5, '#dc9a72'], [1, '#f4d9c0']]); for (let i = 0; i < 5; i++) band(g, 0.28 + i * 0.16, 34, 'rgba(150,50,24,.45)', 8); scales(g, 0.08); g.fillStyle = '#7e2413'; g.beginPath(); g.ellipse(B * 0.1, H * 0.1, 70, 34, 0, 0, 7); g.fill(); rays(g, '#d98a52', '#f7c79a'); eye(g, 0.13, 0.36, 14, '#f2c04d'); } },
  parrot: { ar: 'حريد', en: 'Blue-barred parrotfish', latin: 'Scarus ghobban', size: 0.5, shape: { tall: 0.38, wide: 0.18, nose: 1.02, snout: 0.6, fork: 0.3, dorsal: 0.08, anal: 0.07 }, noteAr: 'يقضم الطحالب عن الصخر بمنقاره ويُخرج رملاً أبيض. منظّف الشعاب هذا نرجّعه إلى البحر.', noteEn: 'It scrapes algae off the rock with its beak and passes white sand. This reef cleaner goes back into the sea.',
    draw: (g) => { wash(g, [[0, '#2f9aa0'], [0.45, '#7fd0b0'], [1, '#f2d39a']]); scales(g, 0.16); g.strokeStyle = '#2b6fd0'; g.lineWidth = 7; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(B * (0.36 + i * 0.15), H * 0.15); g.lineTo(B * (0.34 + i * 0.15), H * 0.7); g.stroke(); } g.lineWidth = 6; g.strokeStyle = '#e0709a'; for (const y of [0.42, 0.55]) { g.beginPath(); g.moveTo(B * 0.02, H * y); g.lineTo(B * 0.22, H * (y + 0.03)); g.stroke(); } g.fillStyle = '#fff3d8'; g.fillRect(0, H * 0.36, 12, H * 0.3); rays(g, '#3b8fd8', '#f0a6b8'); eye(g, 0.15, 0.36, 13, '#f3c35a'); } },
  barracuda: { ar: 'عقامة (باراكودا)', en: 'Great barracuda', latin: 'Sphyraena barracuda', size: 0.95, shape: { tall: 0.15, wide: 0.11, nose: 0.8, snout: 0.62, fork: 1, dorsal: 0.05, anal: 0.045 }, noteAr: 'صيّاد سريع يكمن ساكناً ثم ينطلق كالسهم.', noteEn: 'A fast hunter that hangs still, then shoots forward like an arrow.',
    draw: (g) => { wash(g, [[0, '#3f5560'], [0.42, '#a9bcc2'], [1, '#f6f8f7']]); g.fillStyle = 'rgba(50,70,80,.5)'; for (let i = 0; i < 18; i++) g.fillRect(B * (0.22 + i * 0.042), 0, 9, H * 0.36); g.fillStyle = 'rgba(20,24,28,.8)'; for (const u of [0.55, 0.66, 0.79, 0.87]) { g.beginPath(); g.arc(u * B, H * 0.74, 9, 0, 7); g.fill(); } g.strokeStyle = '#2a343a'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, H * 0.56); g.lineTo(B * 0.12, H * 0.6); g.stroke(); rays(g, '#53666e', '#93a6ac'); eye(g, 0.15, 0.4, 15, '#e3e2c8'); } },
};
export function fishParts(key) {
  const s = SPECIES[key];
  s.geometry ??= body(s.shape); s.map ??= paint(W, H, s.draw);
  return [s.geometry, wet(new MeshStandardMaterial({ map: s.map, roughness: 0.38, metalness: 0.12, side: DoubleSide }), { swim: true, caustic: 0.5 })];
}
export function oneFish(key) { const m = new Mesh(...fishParts(key)); m.scale.setScalar(SPECIES[key].size); m.frustumCulled = false; return m; }

const a = new Vector3(), b = new Vector3(), q = new Quaternion(), m = new Matrix4(), one = new Vector3();
// A shoal follows a slow path around its home and darts away from `scare`.
export class Shoal {
  constructor(key, count, home, { spread = 2.4, speed = 0.7, grow = 1, seed = 1 } = {}) {
    const r = random(seed * 97 + count); this.key = key; this.home = home; this.spread = spread; this.speed = speed;
    this.mesh = new InstancedMesh(...fishParts(key), count); this.mesh.frustumCulled = false; this.mesh.userData.shoal = this;
    this.fish = Array.from({ length: count }, () => ({ p: new Vector3((r() - 0.5) * spread, (r() - 0.5) * spread * 0.45, (r() - 0.5) * spread).add(home), v: new Vector3(r() - 0.5, 0, r() - 0.5), k: r() * 100, s: SPECIES[key].size * grow * (0.75 + r() * 0.5), fast: 0 }));
  }
  tick(dt, t, scare) {
    this.fish.forEach((f, i) => {
      const w = t * 0.16 * this.speed + f.k, R = this.spread;
      a.set(this.home.x + Math.sin(w * 1.3) * R + Math.sin(f.k * 7) * R * 0.45, this.home.y + Math.sin(w * 2.1 + f.k) * R * 0.28, this.home.z + Math.cos(w) * R + Math.cos(f.k * 5) * R * 0.45).sub(f.p);
      b.copy(a).multiplyScalar(0.5).clampLength(0.05, this.speed);
      if (scare) { a.copy(f.p).sub(scare); const d = a.length(); if (d < 2.2) { f.fast = 1; b.addScaledVector(a.normalize(), (2.2 - d) * 3); } }
      f.fast *= 1 - dt * 0.9; f.v.lerp(b, Math.min(1, dt * (1.2 + f.fast * 5))); f.p.addScaledVector(f.v, dt * (1 + f.fast * 1.5));
      if (f.p.y > -0.4) f.p.y = -0.4;
      a.copy(f.v); a.y *= 0.55; a.normalize();
      // turn, then tilt: the back always stays up
      const yaw = Math.atan2(a.x, a.z), pitch = -Math.asin(a.y);
      q.set(Math.sin(pitch / 2) * Math.cos(yaw / 2), Math.cos(pitch / 2) * Math.sin(yaw / 2), -Math.sin(pitch / 2) * Math.sin(yaw / 2), Math.cos(pitch / 2) * Math.cos(yaw / 2));
      m.compose(f.p, q, one.setScalar(f.s)); this.mesh.setMatrixAt(i, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export const TURTLE = { ar: 'سلحفاة خضراء', en: 'Green turtle', latin: 'Chelonia mydas', noteAr: 'تخلط بين الكيس البلاستيكي وقنديل البحر فتبتلعه. كل كيس لا يصل البحر يهمّها.', noteEn: 'It can mistake a plastic bag for a jellyfish. Every bag kept out of the sea matters.' };
export function makeTurtle() {
  const scutes = paint(256, 256, (g) => { g.fillStyle = '#4a4426'; g.fillRect(0, 0, 256, 256); const r = random(2); for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) { const cx = x * 43 + (y % 2 ? 21 : 0), cy = y * 46 + 16, k = g.createRadialGradient(cx, cy, 2, cx, cy, 25); k.addColorStop(0, '#a98f4a'); k.addColorStop(0.7, '#6f6430'); k.addColorStop(1, '#3a3820'); g.fillStyle = k; g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(cx + Math.cos(i * 1.047) * 24, cy + Math.sin(i * 1.047) * 25); g.fill(); for (let i = 0; i < 6; i++) { g.strokeStyle = `rgba(230,200,120,${0.1 + r() * 0.2})`; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + (r() - 0.5) * 44, cy + (r() - 0.5) * 44); g.stroke(); } } });
  const spots = paint(128, 128, (g) => { g.fillStyle = '#e8dcae'; g.fillRect(0, 0, 128, 128); const r = random(4); for (let i = 0; i < 120; i++) { g.fillStyle = i % 4 ? '#5d5a35' : '#7f7a48'; g.beginPath(); g.ellipse(r() * 128, r() * 128, 5 + r() * 6, 4 + r() * 5, r() * 3, 0, 7); g.fill(); } });
  const T = new Group(), shell = wet(new MeshStandardMaterial({ map: scutes, roughness: 0.45 })), skin = wet(new MeshStandardMaterial({ map: spots, roughness: 0.7, side: DoubleSide })), belly = wet(new MeshStandardMaterial({ color: new Color('#e9dcab'), roughness: 0.8 }));
  const add = (g, mat, x, y, z, sx, sy, sz, parent = T) => { const o = new Mesh(g, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); parent.add(o); return o; }, s = new SphereGeometry(1, 26, 18), top = new SphereGeometry(1, 26, 12, 0, 6.2832, 0, 1.62), low = new SphereGeometry(1, 26, 8, 0, 6.2832, 1.5, 1.65);
  add(top, shell, 0, 0, 0, 0.39, 0.25, 0.5); add(low, belly, 0, 0.01, 0, 0.36, 0.13, 0.47); add(s, skin, 0, 0.02, 0.62, 0.095, 0.09, 0.14); add(s, skin, 0, 0, 0.5, 0.08, 0.07, 0.12);
  const flippers = [[0.3, 0.32, 1, 0.58], [-0.3, 0.32, -1, 0.58], [0.24, -0.4, 1, 0.27], [-0.24, -0.4, -1, 0.27]].map(([x, z, side, len], i) => { const joint = new Group(); joint.position.set(x, -0.01, z); joint.userData = { side, front: i < 2 }; add(s, skin, side * len * 0.45, 0, -len * 0.2, len * 0.52, 0.018, i < 2 ? 0.1 : 0.08, joint).rotation.y = side * 0.45; T.add(joint); return joint; });
  T.scale.setScalar(1.05);
  T.userData.tick = (t) => flippers.forEach((f) => { const w = t * 1.9 + (f.userData.front ? 0 : 1.4); f.rotation.z = f.userData.side * Math.sin(w) * (f.userData.front ? 0.62 : 0.25); f.rotation.y = f.userData.side * Math.cos(w) * 0.25; });
  return T;
}
