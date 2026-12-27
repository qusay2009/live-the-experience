import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';
import { height, SKY_AND_WATER, uniforms } from './water.js';

// What a moving boat leaves behind: a churned white trail, two arms opening in a V, and lace of foam that fades with age.
const N = 70, COLS = 9;
export function makeWake(scene) {
  const pos = new Float32Array(N * COLS * 3), info = new Float32Array(N * COLS * 3), idx = [], g = new BufferGeometry(), track = [];
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < COLS - 1; j++) { const a = i * COLS + j, b = a + COLS; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('info', new BufferAttribute(info, 3)); g.setIndex(idx);
  const m = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms, vertexShader: 'attribute vec3 info;varying vec3 vI;varying vec3 vW;void main(){vI=info;vW=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uTime;uniform vec3 uEye;uniform vec3 uSun;uniform sampler2D uRipple;varying vec3 vI;varying vec3 vW;${SKY_AND_WATER}
      void main(){float x=abs(vI.x),age=vI.y,fade=vI.z*exp(-age*.17);vec2 p=vW.xz;
        float n=texture2D(uRipple,p*.11+uTime*.004).b,n2=texture2D(uRipple,p.yx*.31-uTime*.009).b,n3=texture2D(uRipple,p*.83+uTime*.012).b,n4=texture2D(uRipple,p.yx*2.1).b;
        float cell=abs(n2-.5)*1.5+abs(n3-.5)*1.3+abs(n4-.5)*.8,lace=1.-smoothstep(.08,.62,cell);
        float wob=(n-.5)*1.5+(n2-.5)*.7,cx=vI.x+wob*.55,edge=abs(cx),core=smoothstep(.62+age*.02,.0,edge)*exp(-age*.42),arm=exp(-pow((x-.70+wob*.42)/(.17+age*.012),2.))*smoothstep(.15,.9,age);
        float f=core*(.30+lace*.95)+arm*lace*.72*(.5+.9*smoothstep(.42,.58,n))+smoothstep(.95,.1,edge)*lace*.42*exp(-age*.09);
        float a=clamp(f*fade*1.15,0.,.93)*smoothstep(1.,.82,x);vec3 c=mix(vec3(.16,.52,.62),vec3(.94,.98,1.),smoothstep(.10,.7,a));
        gl_FragColor=vec4(c,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.renderOrder = 3; scene.add(m);
  const last = new Vector3(1e9, 0, 0);
  return {
    mesh: m,
    // stern: where the foam starts; s, c: sine and cosine of the heading
    tick(dt, t, stern, s, c, speed) {
      for (const k of track) k.age += dt; while (track.length > N - 1 || track.at(-1)?.age > 17) track.pop();
      const now = { x: stern.x, z: stern.z, s, c, age: 0, v: Math.min(1, speed / 5) }; if (Math.hypot(stern.x - last.x, stern.z - last.z) > 0.85) { last.copy(stern); track.unshift({ ...now }); }
      const line = [now, ...track];
      for (let i = 0; i < N; i++) { const k = line[Math.min(i, line.length - 1)], w = 0.62 + k.age * 0.62 * (0.35 + k.v * 0.75) + k.v * 0.25; for (let j = 0; j < COLS; j++) { const o = (i * COLS + j) * 3, q = (j / (COLS - 1)) * 2 - 1, x = k.x + k.c * q * w, z = k.z - k.s * q * w; pos[o] = x; pos[o + 1] = height(x, z, t) + 0.045 + 0.05 * k.v * Math.exp(-k.age * 0.6) * Math.abs(q); pos[o + 2] = z; info[o] = q; info[o + 1] = k.age; info[o + 2] = i < line.length ? k.v : 0; } }
      g.attributes.position.needsUpdate = g.attributes.info.needsUpdate = true;
    },
    clear() { track.length = 0; },
  };
}
