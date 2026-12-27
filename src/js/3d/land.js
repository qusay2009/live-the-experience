import { BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace, TextureLoader } from 'three';
import { SKY_AND_WATER, solid, uniforms, wet } from './water.js';
import { noise, paint } from './textures.js';

const ridge = (x, seed) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < 6; i++) { s += a * (1 - Math.abs(noise(x * f + seed, i * 7.3))); a *= 0.52; f *= 2.1; } return s; };
const RAD = Math.PI / 180, TURN = 57 * RAD; // how wide the photo stands in front of you
// The photo is 1 unit wide. Beyond its edges it folds back on itself, but only over parts without the mosque, so there is one mosque in view.
const fold = (x, a, b) => { const w = b - a, m = (((x - a) % (2 * w)) + 2 * w) % (2 * w); return a + (m < w ? m : 2 * w - m); };
const photoAt = (x) => (x < 0.207 ? fold(x, 0.207, 0.58) : x > 1 ? fold(x, 0.735, 1) : x);

// Mountains and town are a real photograph of Aqaba taken from the sea, stood up in a wide curve and cut along a ridge line.
// A second, hazier copy of the bare rock rings the whole gulf behind it.
export async function makeLand(low) {
  const land = new Group(), photo = await new TextureLoader().loadAsync(`/3d/aqaba${low ? '-s' : ''}.webp`);
  photo.colorSpace = SRGBColorSpace; photo.anisotropy = 8;
  const strip = (from, to, R, tall, seed, base, haze, town) => {
    const n = Math.round(((to - from) / RAD) * (low ? 2 : 4)), xs = [], pos = [], uv = [], index = [];
    for (let i = 0; i <= n; i++) xs.push(from + (to - from) * (i / n));
    xs.forEach((a, i) => {
      const x = a / TURN + 0.5, end = Math.min(1, Math.min(a - from, to - a) / 0.5), top = tall * (0.44 + 0.95 * (ridge(a * 2.3, seed) - 0.72)) * (0.35 + 0.65 * end), u = town ? photoAt(x) : fold(x * 0.8, 0.02, 0.98);
      pos.push(Math.sin(a) * R, -3, -Math.cos(a) * R, Math.sin(a) * R, top, -Math.cos(a) * R); uv.push(u, town ? 0 : 0.3, u, town ? (top + 3) / (R * TURN * 0.564) : 0.3 + (top / tall) * 0.62);
      if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    });
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(index);
    const m = new Mesh(g, new ShaderMaterial({ side: DoubleSide, uniforms: { ...uniforms, uPhoto: { value: photo }, uHaze: { value: haze } },
      vertexShader: 'varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform sampler2D uPhoto;uniform float uHaze;uniform vec3 uEye;uniform vec3 uSun;uniform float uTime;varying vec2 vUv;varying vec3 vW;${SKY_AND_WATER}
        void main(){vec3 c=texture2D(uPhoto,vUv).rgb*1.2;if(uEye.y<0.)c=throughWater(c,vW,uEye);else c=mix(c,vec3(.62,.72,.80),uHaze);gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    m.frustumCulled = false; m.renderOrder = base; land.add(m);
  };
  strip(-Math.PI, Math.PI, 1500, 360, 40, -9, 0.55, false);
  strip(-112 * RAD, 96 * RAD, 640, 330, 9, -8, 0.05, true);

  // The flag of the Great Arab Revolt flies over the shore on a very tall pole.
  const cloth = paint(256, 128, (x) => { ['#111', '#0a7a3d', '#fff'].forEach((f, i) => { x.fillStyle = f; x.fillRect(0, i * 42.7, 256, 43); }); x.fillStyle = '#ce1126'; x.beginPath(); x.moveTo(0, 0); x.lineTo(104, 64); x.lineTo(0, 128); x.fill(); });
  const flag = new Mesh(new PlaneGeometry(54, 27, 16, 4), wet(new MeshStandardMaterial({ map: cloth, side: DoubleSide, roughness: 0.7 }))), pole = new Mesh(new CylinderGeometry(0.8, 1.5, 132, 8), solid('#f4f1ea')), mast = new Group();
  flag.geometry.translate(27, 0, 0); flag.position.y = 116; pole.position.y = 64; mast.add(pole, flag); mast.position.set(-185, 0, -575); land.add(mast);
  const rest = flag.geometry.attributes.position.array.slice();
  land.userData.tick = (t) => { const p = flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = rest[i * 3]; p.setZ(i, Math.sin(x * 0.2 - t * 3.4) * x * 0.07); p.setY(i, rest[i * 3 + 1] - x * 0.06 + Math.sin(x * 0.13 - t * 2.6) * x * 0.02); } p.needsUpdate = true; };
  return land;
}
