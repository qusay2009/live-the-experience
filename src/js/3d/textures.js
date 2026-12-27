import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace } from 'three';

// Every texture is drawn here in code, so the scene downloads no image files.
export function random(seed) { // small repeatable generator: the reef looks the same on every visit
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
const grid = (() => { const r = random(7), g = new Float32Array(65536); for (let i = 0; i < g.length; i++) g[i] = r() * 2 - 1; return g; })();
const at = (x, y, z) => grid[(x * 73 + y * 179 + z * 283 + ((x * y) << 3)) & 65535];
const ease = (k) => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;
export function noise(x, y = 0, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = ease(x - X), v = ease(y - Y), w = ease(z - Z);
  const row = (j, k) => mix(at(X, Y + j, Z + k), at(X + 1, Y + j, Z + k), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
}
export const fbm = (x, y, z, n = 4) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; };

function data(size, bytes) {
  const tex = new DataTexture(bytes, size, size, RGBAFormat);
  tex.wrapS = tex.wrapT = RepeatWrapping; tex.magFilter = LinearFilter; tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}
// Slopes of a small patch of wind ripples that repeats without a seam: red = x slope, green = z slope, blue = height.
export function ripples(size = 256) {
  const r = random(11), waves = Array.from({ length: 34 }, () => {
    const a = r() * 6.283, f = 2 + r() ** 1.7 * 22, kx = Math.round(Math.cos(a) * f), kz = Math.round(Math.sin(a) * f);
    return { kx, kz, p: r() * 6.283, amp: 1 / (1 + Math.hypot(kx, kz)) ** 1.15 };
  }).filter((w) => w.kx || w.kz);
  const out = new Uint8Array(size * size * 4), T = 6.28318 / size;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    let dx = 0, dz = 0, hh = 0;
    for (const w of waves) { const q = (w.kx * x + w.kz * y) * T + w.p, c = Math.cos(q) * w.amp; dx += c * w.kx; dz += c * w.kz; hh += Math.sin(q) * w.amp; }
    out[i] = 128 + dx * 16; out[i + 1] = 128 + dz * 16; out[i + 2] = 128 + hh * 60; out[i + 3] = 255;
  }
  return data(size, out);
}
// The bright net that sunlight draws on a shallow sea floor: the edges between wrapped Voronoi cells.
export function caustics(size = 256) {
  const r = random(23), pts = Array.from({ length: 34 }, () => [r(), r()]), out = new Uint8Array(size * size * 4);
  const wrap = (d) => { d = Math.abs(d); return d > 0.5 ? 1 - d : d; };
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    const px = x / size + Math.sin(y * 0.0491) * 0.012, py = y / size + Math.sin(x * 0.0491) * 0.012;
    let a = 9, b = 9;
    for (const p of pts) { const d = Math.hypot(wrap(px - p[0]), wrap(py - p[1])); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    out[i] = out[i + 1] = out[i + 2] = 255 * Math.min(1, Math.max(0, 1 - (b - a) * 13) ** 2 + 0.12); out[i + 3] = 255;
  }
  return data(size, out);
}
export function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
export const soft = () => paint(64, 64, (g) => { const k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, '#fff'); k.addColorStop(0.4, 'rgba(255,255,255,.55)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); });
export const bubble = () => paint(64, 64, (g) => { const k = g.createRadialGradient(28, 26, 4, 32, 32, 30); k.addColorStop(0, 'rgba(255,255,255,.18)'); k.addColorStop(0.75, 'rgba(210,245,255,.2)'); k.addColorStop(0.93, 'rgba(255,255,255,.95)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(23, 21, 6, 4, -0.7, 0, 7); g.fill(); });
