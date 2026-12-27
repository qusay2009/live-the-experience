import { BackSide, BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, Mesh, MeshStandardMaterial, ShaderMaterial, SphereGeometry, Vector2, Vector3, Vector4 } from 'three';
import { caustics, ripples } from './textures.js';

// Shared by every material: one clock, one sun, one eye position, plus live atmosphere uniforms.
export const SUN = new Vector3(-0.84, 0.38, 0.2).normalize();
export const uniforms = {
  uTime: { value: 0 }, uEye: { value: new Vector3() }, uSun: { value: SUN.clone() },
  uRipple: { value: null }, uCaustic: { value: null }, uCrust: { value: null },
  uChop: { value: 1 }, uReef: { value: 1 }, uShore: { value: new Vector2() },
  uMirror: { value: null }, uMirrorAt: { value: new Matrix4() }, uMirrorOn: { value: 0 },
  uLand: { value: null }, uLandBox: { value: new Vector4(0, 0, 1, 1) },
  uSkyZenith: { value: new Color(0.045, 0.17, 0.44) },
  uSkyMid: { value: new Color(0.24, 0.47, 0.72) },
  uSkyHorizon: { value: new Color(0.62, 0.71, 0.78) },
  uSunGlow: { value: new Color(1.0, 0.62, 0.30) },
  uFogColor: { value: new Color(0.36, 0.52, 0.66) },
  uNight: { value: 0 },
};

// Where the sand meets the sea, west of the quay. The shader draws surf along the same line.
export const shoreZ = (x) => -160 + 4 * Math.sin(x * 0.03) + 1.6 * Math.sin(x * 0.11);

// The same waves in JavaScript (boats and floats ride them) and in the shader (what you see).
const WAVES = [[0.8, 0.6, 0.13, 17], [-0.45, 0.89, 0.08, 9.5], [0.96, -0.28, 0.045, 5.2], [0.2, -0.98, 0.03, 3.1]].map(([x, z, a, len]) => ({ x, z, a, k: 6.28318 / len, w: Math.sqrt(9.81 * (6.28318 / len)) }));
export function height(x, z, t = uniforms.uTime.value) {
  let y = 0;
  for (const w of WAVES) y += w.a * Math.sin(w.k * (w.x * x + w.z * z) - w.w * t);
  return y * uniforms.uChop.value;
}
const glWaves = WAVES.map((w) => `q=${w.k.toFixed(4)}*dot(vec2(${w.x.toFixed(2)},${w.z.toFixed(2)}),p)-${w.w.toFixed(4)}*uTime;h+=vec3(${(w.a * w.k * w.x).toFixed(5)}*cos(q),${w.a.toFixed(3)}*sin(q),${(w.a * w.k * w.z).toFixed(5)}*cos(q));`).join('');

const LAND = 'uniform sampler2D uLand;uniform vec4 uLandBox;float landAt(vec2 p){vec2 u=(p-uLandBox.xy)/uLandBox.zw;return any(lessThan(u,vec2(.002)))||any(greaterThan(u,vec2(.998)))?-40.:texture2D(uLand,u).r;}';
const SKY = /* glsl */`
  uniform vec3 uSkyZenith;uniform vec3 uSkyMid;uniform vec3 uSkyHorizon;uniform vec3 uSunGlow;uniform float uNight;
  float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
  float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  vec3 skyColor(vec3 d){
    float y=max(d.y,0.),s=max(dot(d,uSun),0.);
    vec3 c=mix(uSkyHorizon,uSkyMid,smoothstep(0.,.24,y));
    c=mix(c,uSkyZenith,smoothstep(.14,.85,y));
    return c+uSunGlow*(pow(s,7.)*.36+pow(s,60.)*.56);
  }`;
const WATER = /* glsl */`
  const vec3 DEEP=vec3(.004,.070,.205), SHALLOW=vec3(.010,.35,.43);
  vec3 seaLight(float y){return mix(vec3(.008,.11,.20),vec3(.02,.36,.46),exp(y*.11));}
  // What the sea does to light on its way to the eye: red goes first, then green, and blue haze takes over.
  vec3 throughWater(vec3 c,vec3 w,vec3 eye){
    float d=distance(w,eye),path=0.;
    if(eye.y<0.&&w.y<0.)path=d;
    else if(w.y<0.)path=d*w.y/(w.y-eye.y);
    else if(eye.y<0.)path=d*eye.y/(eye.y-w.y);
    else return mix(c,vec3(.56,.66,.76),(1.-exp(-d*.00016))*.8);
    return c*exp(-path*vec3(.10,.030,.022))+(eye.y<0.?seaLight(eye.y*.7+(w.y-eye.y)/d*4.):seaLight(w.y*.35))*(1.-exp(-path*.040));
  }`;

export const SKY_AND_WATER = SKY + WATER;

// Any lit material that should feel the sea: sun net on upward faces, then water between it and the eye.
export function wet(material, { swim = false, caustic = 1, crust = 0 } = {}) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vUp;uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${swim ? 'float ph=0.;\n#ifdef USE_INSTANCING\nph=instanceMatrix[3].x*3.1+instanceMatrix[3].z*2.3;\n#endif\nfloat tail=smoothstep(.25,-.6,position.z);transformed.x+=sin(position.z*5.+uTime*9.+ph)*.11*tail;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp=vec4(transformed,1.);vec3 wn=objectNormal;
        #ifdef USE_INSTANCING
        wp=instanceMatrix*wp;wn=mat3(instanceMatrix)*wn;
        #endif
        vW=(modelMatrix*wp).xyz;vUp=mat3(modelMatrix)*wn;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;varying vec3 vUp;uniform float uTime;uniform vec3 uEye;uniform vec3 uSun;uniform sampler2D uCaustic;uniform sampler2D uCrust;${WATER}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${crust ? `vec3 kn=pow(abs(normalize(vUp)),vec3(4.));kn/=kn.x+kn.y+kn.z;vec3 kq=vW*${crust.toFixed(2)};
        vec3 kc=texture2D(uCrust,kq.zy).rgb*kn.x+texture2D(uCrust,kq.xz).rgb*kn.y+texture2D(uCrust,kq.xy).rgb*kn.z;
        vec3 kf=texture2D(uCrust,kq.zy*4.7).rgb*kn.x+texture2D(uCrust,kq.xz*4.7).rgb*kn.y+texture2D(uCrust,kq.xy*4.7).rgb*kn.z,kg=texture2D(uCrust,kq.zy*17.+.3).rgb*kn.x+texture2D(uCrust,kq.xz*17.+.3).rgb*kn.y+texture2D(uCrust,kq.xy*17.+.3).rgb*kn.z;kc=${crust > 1 ? 'kc*(.45+kg*1.15)' : 'mix(kc,kf,.55)*(.25+kg*1.55)'};
        diffuseColor.rgb*=${crust > 1 ? 'vec3(dot(kc,vec3(.33)))*2.1' : 'kc*1.75'};` : ''}`)
      .replace('#include <opaque_fragment>', `
        if(vW.y<0.){
          vec2 q=(vW.xz-uSun.xz/uSun.y*vW.y*.6)*.16;
          float k=min(texture2D(uCaustic,q+vec2(uTime*.021,uTime*.013)).r,texture2D(uCaustic,q*1.27+vec2(-uTime*.017,uTime*.019)).r);
          outgoingLight*=1.05+k*${(5 * caustic).toFixed(2)}*max(normalize(vUp).y,0.)*exp(vW.y*.07);
        }
        outgoingLight=throughWater(outgoingLight,vW,uEye);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `wet${swim}${caustic}${crust}`;
  return material;
}
export const solid = (color, props) => wet(new MeshStandardMaterial({ color: new Color(color), roughness: 0.8, ...props }));

export function makeSky() {
  const m = new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `uniform vec3 uSun;uniform vec3 uEye;uniform float uTime;varying vec3 vD;${SKY}${WATER}
      void main(){vec3 d=normalize(vD),c;
        if(uEye.y<0.)c=seaLight(uEye.y*.7+d.y*4.);
        else{c=skyColor(d);
          if(d.y>.015){
            vec2 p=d.xz/(d.y+.12)*1.3+uTime*.004;
            float n=vnoise(p)*.5+vnoise(p*2.1+3.)*.27+vnoise(p*4.3)*.15+vnoise(p*9.)*.08;
            float k=smoothstep(.58,.86,n)*smoothstep(.015,.16,d.y);
            vec3 cloudCol=mix(vec3(1.,.95,.88),uSunGlow*1.15+.25,.42*(1.-uNight))*mix(1.,.26,uNight);
            c=mix(c,cloudCol*(1.05-.25*smoothstep(.6,.9,n)),k*mix(.62,.28,uNight));
            if(uNight>.05){
              vec2 sg=floor(d.xz/(d.y+.25)*140.);
              float sh=hash(sg);
              float twinkle=.65+.35*sin(uTime*1.8+sh*90.);
              float star=step(.9962,sh)*smoothstep(.06,.28,d.y)*uNight*twinkle;
              c+=vec3(.88,.94,1.)*star*1.4;
            }
          }
          c+=mix(vec3(1.,.86,.6),vec3(.88,.93,1.),uNight)*smoothstep(.9994,.9998,dot(d,uSun))*mix(9.,3.2,uNight);}
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const sky = new Mesh(new SphereGeometry(1, 32, 20), m);
  sky.frustumCulled = false; sky.renderOrder = -10;
  return sky;
}

// A disc of rings that get wider with distance: fine waves near the eye, a clean horizon far away.
// ground: true reads the depth of the sea from uLand (a height map over uLandBox: x, z, width, depth), so shallows, surf and calm edges follow the real shape of the bottom.
export function makeOcean(low, { ground = false } = {}) {
  const spokes = low ? 72 : 120, rings = low ? 60 : 96, pos = new Float32Array((spokes + 1) * (rings + 1) * 3), index = [];
  for (let r = 0, i = 0; r <= rings; r++) { const R = r ? 0.5 * 1.098 ** (r * (96 / rings)) : 0; for (let s = 0; s <= spokes; s++) { const a = (s / spokes) * 6.28318; pos[i++] = Math.cos(a) * R; pos[i++] = 0; pos[i++] = Math.sin(a) * R; } }
  for (let r = 0; r < rings; r++) for (let s = 0; s < spokes; s++) { const a = r * (spokes + 1) + s, b = a + spokes + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(index);
  uniforms.uRipple.value = ripples(low ? 128 : 256); uniforms.uCaustic.value = caustics(low ? 128 : 256);
  const m = new ShaderMaterial({ side: DoubleSide, transparent: true, uniforms,
    vertexShader: `uniform float uTime;uniform float uChop;varying vec3 vW;varying vec2 vS;${ground ? LAND : ''}
      void main(){vec4 w=modelMatrix*vec4(position,1.);vec2 p=w.xz;vec3 h=vec3(0.);float q;${glWaves}
        float far=1./(1.+length(position.xz)*.006);h*=uChop*far;${ground ? 'h*=clamp((.0-landAt(p))*.4,.12,1.);' : ''}w.y+=h.y;vW=w.xyz;vS=h.xz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float uTime;uniform vec3 uEye;uniform vec3 uSun;uniform sampler2D uRipple;uniform float uReef;uniform vec2 uShore;uniform sampler2D uMirror;uniform mat4 uMirrorAt;uniform float uMirrorOn;uniform vec3 uFogColor;varying vec3 vW;varying vec2 vS;${SKY}${WATER}${ground ? LAND : ''}
      vec3 rip(vec2 p){return texture2D(uRipple,p).rgb*2.-1.;}
      void main(){
        vec3 toEye=uEye-vW;float d=length(toEye);vec3 V=toEye/d;vec2 p=vW.xz;
        vec3 a=rip(p*.071+vec2(uTime*.016,uTime*.011)),b=rip(p*.031-vec2(uTime*.009,-uTime*.006)),e=rip(p*.23+vec2(-uTime*.03,uTime*.027)),f=rip(p*.0041+uTime*.0011);
        vec2 s=vS+(a.xy*.22+b.xy*.15)/(1.+d*.007)+e.xy*.15/(1.+d*.05)+rip(p*.71+vec2(uTime*.06,-uTime*.05)).xy*.20/(1.+d*.07)+rip(p*1.9-vec2(uTime*.13,uTime*.10)).xy*.10/(1.+d*.10)+f.xy*.10;
        vec3 N=normalize(vec3(-s.x,1.,-s.y)),c;float alpha=1.;
        if(uEye.y>vW.y){
          float shoal=uReef*(1.-smoothstep(14.,52.,length(p-vec2(0.,-8.))+f.z*10.));
          float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);
          vec3 R=reflect(-V,N);R.y=abs(R.y)+.13;R=normalize(R);
          float up=max(dot(N,V),0.);
          vec2 q=p-uShore;float sandZ=-160.+4.*sin(q.x*.03)+1.6*sin(q.x*.11),beach=(1.-smoothstep(-56.,-48.,q.x)),coast=(1.-smoothstep(-150.,-84.,q.y+f.z*14.))*smoothstep(700.,300.,abs(q.x));
          ${ground ? 'float deep=vW.y-landAt(p);coast=exp(-deep*.115);shoal=0.;beach=0.;' : ''}
          vec3 water=mix(DEEP,SHALLOW,max(shoal*.85,coast*${ground ? '1.05' : '.62'})+.08)+vec3(.0,.10,.10)*smoothstep(.0,.3,vW.y+b.z*.12)*(.3+shoal*.5);
          // the sun's road: a broad sheen, a hard core, and sparks where a ripple happens to face the light
          vec3 Rs=reflect(-V,normalize(vec3(-s.x*1.25,1.,-s.y*1.25)));float hit=max(dot(Rs,uSun),0.);vec3 z1=rip(p*1.7+vec2(uTime*.11,-uTime*.09)),z2=rip(p*.53-vec2(uTime*.05,uTime*.07));
          float spark=pow(max(z1.z*.5+.5,0.)*max(z2.z*.5+.5,0.)*1.9,9.),glint=pow(hit,520.)*9.+pow(hit,60.)*(.42+spark*2.6)+pow(hit,9.)*(.05+spark*.55)*smoothstep(240.,20.,d);
          vec3 sky=skyColor(R)*.80;
          if(uMirrorOn>.5){vec4 m=uMirrorAt*vec4(vW.x,0.,vW.z,1.);vec2 uv=m.xy/m.w-s*vec2(.055,.16)*smoothstep(0.,14.,d);sky=mix(sky,texture2D(uMirror,clamp(uv,.002,.998)).rgb,.92);}
          c=mix(water,sky,min(1.,F*1.05))+mix(vec3(1.,.82,.55),vec3(.78,.88,1.),uNight)*glint;
          float foam=smoothstep(.42,.75,a.z+e.z*.7+vW.y*1.1)*.10/(1.+d*.012);
          float surf=q.y-sandZ;foam+=beach*(smoothstep(5.,0.,surf+sin(uTime*.7+q.x*.05)*1.6+e.z*2.)*smoothstep(-1.2,.6,b.z+a.z*.8+.35)*.8);
          ${ground ? 'float roll=sin(uTime*.62+p.x*.045+f.x*3.)*.5+.5,edge=.10+roll*.34;foam+=smoothstep(edge+.16,edge*.2,deep+e.z*.10)*smoothstep(-.9,.5,b.z+a.z*.8+.5)*.85+smoothstep(.10,.0,abs(deep-.62-roll*.5+e.z*.16))*smoothstep(.1,.7,a.z+b.z*.5)*.5;' : 'float quay=smoothstep(-144.,-149.6,q.y)*(1.-beach);foam+=quay*smoothstep(.1,.8,a.z+e.z)*.28;'}c+=foam*mix(1.,.32,uNight);
          alpha=mix(1.,mix(1.,.30,shoal),smoothstep(.15,.65,up)*(1.-smoothstep(16.,48.,d)));
          ${ground ? 'float clear=exp(-deep*.20)*smoothstep(130.,24.,d);alpha=mix(1.,.10+.25*(1.-up),clear);c=mix(c,c*.75,clear*.4);alpha=max(alpha,foam);' : ''}
          alpha=max(alpha,F);
          c=mix(c,uFogColor,(1.-exp(-d*.0007))*.42);
        }else{
          float k=abs(dot(N,V)),win=smoothstep(.60,.74,k);
          vec3 T=normalize(vec3(-V.x*.8,abs(V.y),-V.z*.8));
          c=mix(seaLight(-1.)*(.75+a.z*.35),skyColor(T)*1.15+.12,win);
          c+=vec3(.9,1.,.95)*pow(max(dot(normalize(-V+vec3(s.x,0.,s.y)*.7),uSun),0.),36.)*1.5;
          c=throughWater(c,vec3(vW.x,-.01,vW.z),uEye);
        }
        gl_FragColor=vec4(c,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2;
  return mesh;
}
