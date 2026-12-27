import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace, TextureLoader } from 'three';
import { makeShore, POLE } from './shore.js';
import { SKY_AND_WATER, uniforms, wet } from './water.js';
import { noise, paint } from './textures.js';

const ridge = (x, seed) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < 6; i++) { s += a * (1 - Math.abs(noise(x * f + seed, i * 7.3))); a *= 0.52; f *= 2.1; } return s; };
const RAD = Math.PI / 180, TURN = 57 * RAD; // how wide the photo stands in front of you
// The rock above the town folds further out, stretched differently on each side of the fold, so that no mountain meets its own mirror image.
const rockAt = (x) => (x < 0 ? fold(x * 0.62, 0, 0.94) : x > 1 ? fold(1 + (x - 1) * 0.7, 0.05, 1) : x);
// The photo is 1 unit wide. Beyond its edges it folds back on itself, but only over parts without the mosque, so there is one mosque in view.
const fold = (x, a, b) => { const w = b - a, m = (((x - a) % (2 * w)) + 2 * w) % (2 * w); return a + (m < w ? m : 2 * w - m); };
const photoAt = (x) => (x < 0.207 ? fold(x, 0.207, 0.58) : x > 1 ? fold(x, 0.735, 1) : x);

// The town, its mosque and its mountains are a real photograph of Aqaba taken from the sea, stood up in a wide curve and cut along a ridge line.
// A hazier copy of the rock rings the whole gulf. The plaza and the beach in front of the town are in shore.js.
export async function makeLand(low, { shore = true } = {}) {
  const land = new Group(), photo = await new TextureLoader().loadAsync(`/3d/aqaba${low ? '-s' : ''}.webp`);
  photo.colorSpace = SRGBColorSpace; photo.anisotropy = 8;
  const strip = (from, to, R, tall, seed, base, haze, town) => {
    const n = Math.round(((to - from) / RAD) * (low ? 2 : 4)), xs = [], pos = [], uv = [], rock = [], index = [];
    for (let i = 0; i <= n; i++) xs.push(from + (to - from) * (i / n));
    xs.forEach((a, i) => {
      const x = a / TURN + 0.5, end = Math.min(1, Math.min(a - from, to - a) / (town ? 0.62 : 0.5)), top = tall * (town ? 0.56 + 0.62 * (ridge(a * 2.3, seed) - 0.72) : 0.44 + 0.95 * (ridge(a * 2.3, seed) - 0.72)) * (town ? end * end * (3 - 2 * end) : 0.35 + 0.65 * end), away = Math.min(1, Math.max(0, -x, x - 1) * 4), u = town ? photoAt(x) : fold(x * 0.8, 0.02, 0.98);
      pos.push(Math.sin(a) * R, -3, -Math.cos(a) * R, Math.sin(a) * R, top, -Math.cos(a) * R); uv.push(u, town ? 0 : 0.3, u, town ? (top + 3) / (R * TURN * 0.564) : 0.3 + (top / tall) * 0.62);
      rock.push(town ? rockAt(x) : u, 0, town ? rockAt(x) + away * (x > 1 ? -0.16 : 0.16) : u, 0);
      if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    });
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('rock', new BufferAttribute(new Float32Array(rock), 2)); g.setIndex(index);
    const m = new Mesh(g, new ShaderMaterial({ side: DoubleSide, uniforms: { ...uniforms, uPhoto: { value: photo }, uHaze: { value: haze } },
      vertexShader: 'attribute vec2 rock;varying float vRock;varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vRock=rock.x;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform sampler2D uPhoto;uniform float uHaze;uniform vec3 uEye;uniform vec3 uSun;uniform float uTime;varying float vRock;varying vec2 vUv;varying vec3 vW;${SKY_AND_WATER}
        void main(){vec3 c=mix(texture2D(uPhoto,vUv).rgb,texture2D(uPhoto,vec2(vRock,vUv.y)).rgb,smoothstep(.22,.31,vUv.y))*1.2;if(uEye.y<0.)c=throughWater(c,vW,uEye);else c=mix(c,vec3(.62,.72,.80),uHaze);gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    m.frustumCulled = false; m.renderOrder = base; land.add(m);
  };
  strip(-Math.PI, Math.PI, 3900, 520, 40, -9, 0.62, false);
  strip(-78 * RAD, 78 * RAD, 640, 330, 9, -8, 0.05, true);
  const plaza = new Group(); if (shore) plaza.add(makeShore(low)); land.add(plaza); land.userData.plaza = plaza;

  // The flag of the Great Arab Revolt: 60 by 30 metres, on a pole of 130 metres.
  const cloth = paint(512, 256, (x) => { ['#141414', '#0a7a3d', '#f7f5ee'].forEach((f, i) => { x.fillStyle = f; x.fillRect(0, i * 85.4, 512, 86); }); x.fillStyle = '#c8102e'; x.beginPath(); x.moveTo(0, 0); x.lineTo(208, 128); x.lineTo(0, 256); x.fill(); x.strokeStyle = 'rgba(0,0,0,.10)'; for (let i = 0; i < 512; i += 32) x.strokeRect(i, -1, 0.5, 260); });
  const flag = new Mesh(new PlaneGeometry(60, 30, 36, 10), wet(new MeshStandardMaterial({ map: cloth, side: DoubleSide, roughness: 0.75, envMapIntensity: 0.3 })));
  flag.geometry.translate(30.6, 0, 0); flag.position.set(POLE.x, 115, POLE.z); flag.rotation.y = 0.25; flag.name = 'flag'; plaza.add(flag);
  let n = 0; const rest = flag.geometry.attributes.position.array.slice();
  land.userData.tick = (t) => { const p = flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = rest[i * 3], y = rest[i * 3 + 1], k = x / 60; p.setZ(i, Math.sin(x * 0.17 - t * 1.9 + y * 0.03) * k * 4.6 + Math.sin(x * 0.38 - t * 3.1 - y * 0.08) * k * 1.3); p.setY(i, y - k * k * 7 + Math.sin(x * 0.12 - t * 1.6) * k * 1.6); } p.needsUpdate = true; if ((n = (n + 1) % 4) === 0) flag.geometry.computeVertexNormals(); };
  // the opening scene stands further out, so that the flag and the whole town fit in view
  land.userData.moveShore = (x, z) => { plaza.position.set(x, 0, z); uniforms.uShore.value.set(x, z); }; land.userData.moveShore(0, 0);
  return land;
}
