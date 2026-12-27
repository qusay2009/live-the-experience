// The land and the sea floor as one surface: drawn in tiles, and handed to the physics as the same grid of heights.
import { BufferAttribute, BufferGeometry, Color, DataTexture, FloatType, Group, LinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry, RedFormat } from 'three';
import { uniforms, wet } from '../3d/water.js';
import { noise } from '../3d/textures.js';
import { photo } from './kit.js';
import { BOX, ground } from './ground.js';

export async function makeTerrain(phys, quality) {
  const step = quality === 'low' ? 3.2 : 2, W = BOX.x1 - BOX.x0, D = BOX.z1 - BOX.z0, cols = Math.round(W / step), rows = Math.round(D / step), H = new Float32Array((cols + 1) * (rows + 1)), dx = W / cols, dz = D / rows, group = new Group();
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { const x = BOX.x0 + c * dx, z = BOX.z0 + r * dz; H[r * (cols + 1) + c] = x > -50 && z < -150 ? -4 : ground(x, z); }
  phys.field(rows, cols, H, BOX);
  // the sea reads its own depth from this picture of heights
  const map = new DataTexture(H, cols + 1, rows + 1, RedFormat, FloatType); map.magFilter = map.minFilter = LinearFilter; map.needsUpdate = true; uniforms.uLand.value = map; uniforms.uLandBox.value.set(BOX.x0, BOX.z0, W, D);
  const [sand, ripple] = await Promise.all([photo('sand'), photo('sand-n', false)]), mat = wet(new MeshStandardMaterial({ map: sand, normalMap: ripple, vertexColors: true, roughness: 0.96, envMapIntensity: 0.35 })); mat.normalScale.set(0.55, 0.55);
  const TX = 9, TZ = 6, at = (c, r) => H[Math.min(rows, Math.max(0, r)) * (cols + 1) + Math.min(cols, Math.max(0, c))], k = new Color(), dry = new Color(1.12, 1.22, 1.5), damp = new Color(0.62, 0.66, 0.78), deep = new Color(1.15, 1.3, 1.6), earth = new Color(0.95, 0.98, 1.1);
  for (let tz = 0; tz < TZ; tz++) for (let tx = 0; tx < TX; tx++) {
    const c0 = Math.floor((cols * tx) / TX), c1 = Math.floor((cols * (tx + 1)) / TX), r0 = Math.floor((rows * tz) / TZ), r1 = Math.floor((rows * (tz + 1)) / TZ), n = c1 - c0 + 1, count = n * (r1 - r0 + 1), P = new Float32Array(count * 3), N = new Float32Array(count * 3), U = new Float32Array(count * 2), C = new Float32Array(count * 3), I = []; let i = 0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++, i++) {
      const x = BOX.x0 + c * dx, z = BOX.z0 + r * dz, y = at(c, r), nx = (at(c - 1, r) - at(c + 1, r)) / (2 * dx), nz = (at(c, r - 1) - at(c, r + 1)) / (2 * dz), l = Math.hypot(nx, 1, nz);
      P.set([x, y, z], i * 3); N.set([nx / l, 1 / l, nz / l], i * 3); U.set([x * 0.21, -z * 0.21], i * 2);
      k.copy(dry); if (y < 0.42) k.lerp(damp, Math.min(1, (0.42 - y) / 0.3)); if (y < -0.4) k.lerp(deep, Math.min(1, (-0.4 - y) / 1.2)); if (z < -196 && y > 1) k.lerp(earth, Math.min(1, (-196 - z) / 14)); k.multiplyScalar(0.93 + 0.13 * noise(x * 0.09, 1, z * 0.09) + 0.05 * noise(x * 0.7, 4, z * 0.7)); k.toArray(C, i * 3);
      if (r > r0 && c > c0) { const a = i, b = i - 1, e = i - n, f = i - n - 1; I.push(a, f, b, a, e, f); }
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(N, 3)); g.setAttribute('uv', new BufferAttribute(U, 2)); g.setAttribute('color', new BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere();
    const m = new Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  const back = new PlaneGeometry(2600, 700), far = wet(new MeshStandardMaterial({ map: sand, color: new Color(0.95, 0.98, 1.1), roughness: 1, envMapIntensity: 0.3 })); back.rotateX(-Math.PI / 2); { const uv = back.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 260, uv.getY(i) * 70); } const plain = new Mesh(back, far); plain.position.set(0, 1.6, BOX.z0 - 349); plain.receiveShadow = true; group.add(plain);
  for (const [x, w] of [[BOX.x0 - 400, 800], [BOX.x1 + 400, 800]]) { const g = new PlaneGeometry(w, 110); g.rotateX(-Math.PI / 2); const m = new Mesh(g, far); m.position.set(x, 1.55, -218); group.add(m); }
  return { group, map };
}
