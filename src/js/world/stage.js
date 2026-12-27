// The picture: renderer, sun and shadows, sea and sky, the calm sea as a mirror, spray, bubbles and light under water, and three quality levels.
import { ACESFilmicToneMapping, AdditiveBlending, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, Group, HalfFloatType, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Points, PointsMaterial, RingGeometry, Scene, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three';
import { height, makeOcean, makeSky, SUN, uniforms } from '../3d/water.js';
import { makeLand } from '../3d/land.js';
import { bubble, paint, soft } from '../3d/textures.js';

// ratio: sharpest picture allowed; shadow: size of the shadow map (0 = none); reach: how far moving things are drawn, in metres
export const LEVELS = {
  low: { ratio: 1, shadow: 0, mirror: false, smooth: false, reach: 60, coarse: true },
  medium: { ratio: 1.4, shadow: 1024, mirror: false, smooth: true, reach: 95, coarse: true },
  high: { ratio: 1.8, shadow: 2048, mirror: true, smooth: true, reach: 150, coarse: false },
};
export const MOODS = {
  morning: { label: ['صباح', 'Morning'], sun: [0.76, 0.34, 0.55], sunCol: '#ffe6c6', sunPow: 3.4, skyCol: '#cde7f8', groundCol: '#9a8c72', zenith: [0.07, 0.24, 0.52], mid: [0.30, 0.56, 0.78], horizon: [0.78, 0.80, 0.79], glow: [1.0, 0.76, 0.48], fog: [0.58, 0.69, 0.76], exp: 1.02, night: 0 },
  noon: { label: ['ظهر', 'Noon'], sun: [-0.84, 0.38, 0.2], sunCol: '#ffdfb8', sunPow: 4.1, skyCol: '#cfe8f7', groundCol: '#a08f73', zenith: [0.045, 0.17, 0.44], mid: [0.24, 0.47, 0.72], horizon: [0.62, 0.71, 0.78], glow: [1.0, 0.62, 0.30], fog: [0.36, 0.52, 0.66], exp: 0.98, night: 0 },
  sunset: { label: ['غروب', 'Sunset'], sun: [-0.94, 0.13, -0.32], sunCol: '#ff9a5a', sunPow: 3.6, skyCol: '#f2b88f', groundCol: '#6d5446', zenith: [0.09, 0.11, 0.30], mid: [0.46, 0.26, 0.36], horizon: [0.95, 0.50, 0.30], glow: [1.0, 0.48, 0.20], fog: [0.72, 0.45, 0.38], exp: 1.04, night: 0.15 },
  night: { label: ['ليل', 'Night'], sun: [0.58, 0.44, -0.68], sunCol: '#9ec4ff', sunPow: 1.15, skyCol: '#24406e', groundCol: '#1b2434', zenith: [0.008, 0.018, 0.06], mid: [0.025, 0.055, 0.14], horizon: [0.06, 0.11, 0.22], glow: [0.52, 0.68, 0.95], fog: [0.05, 0.09, 0.18], exp: 1.18, night: 1 },
};
export const guess = () => (matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600 ? ((navigator.hardwareConcurrency ?? 4) >= 8 ? 'medium' : 'low') : (navigator.hardwareConcurrency ?? 8) <= 4 ? 'medium' : 'high');

// One pool of small sprites with gravity (spray) or lift (bubbles). Nothing is created while playing.
function sprites(scene, map, count, size, props) {
  const pos = new Float32Array(count * 3).fill(-999), v = new Float32Array(count * 3), life = new Float32Array(count), pull = new Float32Array(count), g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); let next = 0, busy = 0;
  const points = new Points(g, new PointsMaterial({ map, size, transparent: true, depthWrite: false, ...props })); points.frustumCulled = false; points.renderOrder = 4; scene.add(points);
  return { points, add(x, y, z, vx, vy, vz, seconds, force) { const i = next; next = (next + 1) % count; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; v[i * 3] = vx; v[i * 3 + 1] = vy; v[i * 3 + 2] = vz; life[i] = seconds; pull[i] = force; busy = 2; },
    tick(dt) { if (!busy) return; let any = false; for (let i = 0; i < count; i++) { if (life[i] <= 0) continue; any = true; life[i] -= dt; v[i * 3 + 1] += pull[i] * dt; for (let k = 0; k < 3; k++) pos[i * 3 + k] += v[i * 3 + k] * dt; if (life[i] <= 0 || (pull[i] > 0 && pos[i * 3 + 1] > -0.05)) { life[i] = 0; pos[i * 3 + 1] = -999; } } if (!any) busy--; g.attributes.position.needsUpdate = true; } };
}

export async function makeStage(canvas, level) {
  const q = LEVELS[level], renderer = new WebGLRenderer({ canvas, antialias: q.smooth, powerPreference: 'high-performance' }); renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 0.98; renderer.info.autoReset = false;
  const scene = new Scene(), camera = new PerspectiveCamera(56, 1, 0.1, 6000), sun = new DirectionalLight('#ffdfb8', 3.9), sky = new HemisphereLight('#cfe3f5', '#a08f73', 0.8); sun.position.copy(SUN); scene.add(sun, sky, sun.target);
  const HALF = 30; renderer.shadowMap.enabled = q.shadow > 0; renderer.shadowMap.type = PCFShadowMap; sun.castShadow = q.shadow > 0; if (q.shadow) { sun.shadow.mapSize.setScalar(q.shadow); Object.assign(sun.shadow.camera, { left: -HALF, right: HALF, top: HALF, bottom: -HALF, near: 1, far: 190 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.045; }
  const land = await makeLand(q.coarse, { shore: false }), ocean = makeOcean(q.coarse, { ground: true }), dome = makeSky(); scene.add(dome, land, ocean);
  { const pm = new PMREMGenerator(renderer), box = new Scene(); box.add(makeSky()); uniforms.uEye.value.set(0, 2, 0); scene.environment = pm.fromScene(box, 0, 0.1, 10).texture; pm.dispose(); }
  const stage = { renderer, scene, camera, land, ocean, sun, level, quality: q, time: 0, under: false, focus: new Vector3(), dry: [], wetOnly: [], onSurface: null, onFrame: null };

  // sun shafts and drifting specks travel with the eye under water
  const shaft = paint(64, 128, (g) => { const k = g.createLinearGradient(0, 0, 0, 128); k.addColorStop(0, 'rgba(255,255,255,.9)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 128); g.globalCompositeOperation = 'destination-in'; const s = g.createLinearGradient(0, 0, 64, 0); s.addColorStop(0, 'transparent'); s.addColorStop(0.5, '#fff'); s.addColorStop(1, 'transparent'); g.fillStyle = s; g.fillRect(0, 0, 64, 128); });
  const shafts = new Group(), rays = q.coarse ? 6 : 12; for (let i = 0; i < rays; i++) { const m = new Mesh(new PlaneGeometry(1.1 + (i % 4) * 0.7, 12), new MeshBasicMaterial({ map: shaft, color: '#8fe8e6', transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })); m.userData = { x: Math.sin(i * 2.4) * (5 + i), z: Math.cos(i * 2.4) * (5 + i) }; m.rotation.z = 0.32; m.renderOrder = 3; shafts.add(m); } scene.add(shafts);
  const dust = new Float32Array((q.coarse ? 140 : 300) * 3).map(() => Math.random()), dustAt = new Float32Array(dust.length), dg = new BufferGeometry(); dg.setAttribute('position', new BufferAttribute(dustAt, 3)); const specks = new Points(dg, new PointsMaterial({ map: soft(), size: 0.028, color: '#cdeeed', transparent: true, opacity: 0.55, depthWrite: false })); specks.frustumCulled = false; scene.add(specks);
  const spray = sprites(scene, soft(), q.coarse ? 260 : 520, 0.12, { color: '#f4fbff', opacity: 0.9 }), air = sprites(scene, bubble(), 200, 0.1, { opacity: 0.9 }), sand = sprites(scene, soft(), 60, 0.16, { color: '#d9c39a', opacity: 0.35 });
  const rings = Array.from({ length: 12 }, () => { const m = new Mesh(new RingGeometry(0.86, 1, 40), new MeshBasicMaterial({ color: '#eafcff', transparent: true, opacity: 0, side: DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.visible = false; scene.add(m); return m; }); let ringNo = 0;
  stage.ring = (x, z, size = 1) => { const m = rings[(ringNo = (ringNo + 1) % rings.length)]; m.userData.age = 0; m.userData.size = size; m.position.set(x, 0, z); m.visible = true; };
  stage.splash = (x, z, power = 1) => { const y = height(x, z); for (let i = 0; i < 30 * power; i++) { const a = Math.random() * 6.283, s = (0.3 + Math.random()) * power; spray.add(x, y, z, Math.cos(a) * s, 1.4 + Math.random() * 2.6 * power, Math.sin(a) * s, 0.5 + Math.random() * 0.7, -8.5); } stage.ring(x, z, 1.1 * power); };
  stage.spray = (x, y, z, vx, vy, vz, life = 0.6) => spray.add(x, y, z, vx, vy, vz, life, -8.5);
  stage.bubbles = (p, n = 8) => { for (let i = 0; i < n; i++) air.add(p.x + (Math.random() - 0.5) * 0.2, p.y + (Math.random() - 0.5) * 0.1, p.z + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.25, 0.3 + Math.random() * 0.4, (Math.random() - 0.5) * 0.25, 6, 0.35); };
  stage.puff = (x, y, z, n = 2) => { for (let i = 0; i < n; i++) sand.add(x, y + 0.05, z, (Math.random() - 0.5) * 0.7, 0.4 + Math.random() * 0.4, (Math.random() - 0.5) * 0.7, 0.45, -2); };

  // sharpness drops a step when frames get slow and climbs back when there is room
  let ratio = Math.min(devicePixelRatio || 1, q.ratio), slow = 0, quick = 0; const top = ratio;
  const size = () => { const { clientWidth: w, clientHeight: h } = canvas; if (!w || !h) return; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 70 : 56; camera.updateProjectionMatrix(); }, watch = new ResizeObserver(size); watch.observe(canvas); size();

  const mirror = q.mirror ? new WebGLRenderTarget(16, 16, { type: HalfFloatType }) : null, eye2 = new PerspectiveCamera(), cut = [new Plane(new Vector3(0, 1, 0), 0.04)], aim = new Vector3(), bias = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); uniforms.uMirror.value = mirror?.texture ?? null; uniforms.uMirrorOn.value = mirror ? 1 : 0;
  const reflect = () => {
    const w = Math.max(8, Math.round(canvas.width * 0.36)), h = Math.max(8, Math.round(canvas.height * 0.36)); if (mirror.width !== w || mirror.height !== h) mirror.setSize(w, h);
    camera.updateMatrixWorld(); const hide = [ocean, spray.points, air.points, sand.points, ...rings, ...stage.wetOnly, ...stage.dry].filter((o) => o?.visible);
    aim.set(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position); aim.y *= -1; eye2.position.copy(camera.position); eye2.position.y *= -1; eye2.up.set(0, 1, 0).applyQuaternion(camera.quaternion); eye2.up.y *= -1; eye2.lookAt(aim); eye2.projectionMatrix.copy(camera.projectionMatrix); eye2.projectionMatrixInverse.copy(camera.projectionMatrixInverse); eye2.updateMatrixWorld(); eye2.matrixWorldInverse.copy(eye2.matrixWorld).invert();
    uniforms.uMirrorAt.value.copy(bias).multiply(eye2.projectionMatrix).multiply(eye2.matrixWorldInverse); uniforms.uMirror.value = null;
    for (const o of hide) o.visible = false; const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.clippingPlanes = cut; renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, eye2); renderer.setRenderTarget(null); renderer.clippingPlanes = []; renderer.shadowMap.autoUpdate = auto; for (const o of hide) o.visible = true; uniforms.uMirror.value = mirror.texture;
  };

  const deepLight = new Color('#1b6f86'), abyssLight = new Color('#08334c'), openLight = new Color('#cfe8f7'), sunDir = SUN.clone(), moodSun = new Vector3().copy(SUN), mSunCol = new Color('#ffdfb8'), mGndCol = new Color('#a08f73'), mZen = new Color(0.045, 0.17, 0.44), mMid = new Color(0.24, 0.47, 0.72), mHor = new Color(0.62, 0.71, 0.78), mGlow = new Color(1, 0.62, 0.3), mFog = new Color(0.36, 0.52, 0.66), across = new Vector3(), upward = new Vector3(), grid = (2 * HALF) / (q.shadow || 1); let lastY = 9, beat = 0, moodKey = 'noon', seaChop = 1, mSunPow = 4.1, mExp = 0.98, mNight = 0;
  const applyMood = (id, instant = false) => {
    if (!MOODS[id]) return;
    moodKey = id;
    const M = MOODS[id];
    moodSun.set(...M.sun).normalize(); mSunCol.set(M.sunCol); mGndCol.set(M.groundCol); openLight.set(M.skyCol);
    mZen.setRGB(...M.zenith); mMid.setRGB(...M.mid); mHor.setRGB(...M.horizon); mGlow.setRGB(...M.glow); mFog.setRGB(...M.fog);
    mSunPow = M.sunPow; mExp = M.exp; mNight = M.night;
    if (instant) {
      sunDir.copy(moodSun); uniforms.uSun.value.copy(sunDir); sun.color.copy(mSunCol); sky.groundColor.copy(mGndCol);
      uniforms.uSkyZenith.value.copy(mZen); uniforms.uSkyMid.value.copy(mMid); uniforms.uSkyHorizon.value.copy(mHor);
      uniforms.uSunGlow.value.copy(mGlow); uniforms.uFogColor.value.copy(mFog); uniforms.uNight.value = mNight;
      renderer.toneMappingExposure = mExp;
    }
  };
  applyMood('noon', true);
  Object.assign(stage, { get mood() { return moodKey; }, setMood: applyMood, get seaChop() { return seaChop; }, setSea(v) { seaChop = Math.max(0.35, Math.min(2, v)); uniforms.uChop.value = seaChop; }, onSplashEdge: null });
  stage.step = (dt, draw = true) => {
    stage.time += dt; const t = (uniforms.uTime.value = stage.time); renderer.info.reset(); land.userData.tick(t); stage.onFrame?.(dt, t);
    const blend = Math.min(1, dt * 2.2);
    sunDir.lerp(moodSun, blend).normalize(); uniforms.uSun.value.copy(sunDir); sun.color.lerp(mSunCol, blend); sky.groundColor.lerp(mGndCol, blend);
    uniforms.uSkyZenith.value.lerp(mZen, blend); uniforms.uSkyMid.value.lerp(mMid, blend); uniforms.uSkyHorizon.value.lerp(mHor, blend);
    uniforms.uSunGlow.value.lerp(mGlow, blend); uniforms.uFogColor.value.lerp(mFog, blend); uniforms.uNight.value += (mNight - uniforms.uNight.value) * blend;
    renderer.toneMappingExposure += (mExp - renderer.toneMappingExposure) * blend;
    const eye = camera.position, over = height(eye.x, eye.z, t); if (Math.abs(eye.y - over) < 0.13) eye.y = over + (eye.y < lastY ? -0.14 : 0.14); lastY = eye.y; // pass through the surface in one step
    const under = eye.y < over; if (under !== stage.under) { stage.under = under; stage.onSurface?.(under); stage.onSplashEdge?.(under); }
    const depthK = under ? Math.min(1, Math.max(0, -eye.y / 14)) : 0;
    uniforms.uEye.value.set(eye.x, under ? Math.min(eye.y, -0.01) : Math.max(eye.y, 0.01), eye.z);
    sun.intensity = under ? 2.9 * (1 - depthK * 0.45) * (1 - uniforms.uNight.value * 0.45) : mSunPow;
    if (under) { sky.color.copy(deepLight).lerp(abyssLight, depthK * 0.75); sky.intensity = 3.2 - depthK * 1.1; } else { sky.color.copy(openLight); sky.intensity = 0.85 - uniforms.uNight.value * 0.25; }
    scene.environmentIntensity = under ? 0.12 : 0.45 - uniforms.uNight.value * 0.24; land.visible = !under; ocean.position.set(eye.x, 0, eye.z);
    if (q.shadow) { across.crossVectors(new Vector3(0, 1, 0), sunDir).normalize(); upward.crossVectors(sunDir, across); const f = stage.focus, a = Math.round(f.dot(across) / grid) * grid, b = Math.round(f.dot(upward) / grid) * grid; sun.target.position.copy(sunDir).multiplyScalar(f.dot(sunDir)).addScaledVector(across, a).addScaledVector(upward, b); sun.position.copy(sun.target.position).addScaledVector(sunDir, 90); }
    shafts.visible = specks.visible = under; for (const o of stage.wetOnly) o.visible = under;
    if (under) { shafts.children.forEach((m, i) => { const u = m.userData, W = 30, X = u.x + Math.round((eye.x - u.x) / W) * W, Z = u.z + Math.round((eye.z - u.z) / W) * W; m.position.set(X, -4.8, Z); m.material.opacity = (0.06 + 0.09 * (0.5 + 0.5 * Math.sin(t * 0.55 + i * 2.1))) * (1 - uniforms.uNight.value * 0.7) * Math.min(1, Math.max(0, (15 - Math.hypot(X - eye.x, Z - eye.z)) / 5)); m.rotation.y = Math.atan2(eye.x - X, eye.z - Z); });
      for (let i = 0; i < dust.length; i += 3) for (let k = 0; k < 3; k++) { const c = k === 0 ? eye.x : k === 1 ? eye.y : eye.z, v = dust[i + k] * 8 + (k === 1 ? -t * 0.03 : t * 0.05 * (k - 1)); dustAt[i + k] = c + ((((v - c) % 8) + 8) % 8) - 4; } dg.attributes.position.needsUpdate = true; }
    spray.tick(dt); air.tick(dt); sand.tick(dt); for (const r of rings) if (r.visible) { const u = r.userData; u.age += dt; r.scale.setScalar((0.15 + u.age * 1.5) * u.size); r.position.y = height(r.position.x, r.position.z, t) + 0.03; r.material.opacity = 0.55 * Math.max(0, 1 - u.age / 1.5); if (u.age > 1.5) r.visible = false; }
    if (!draw) return; if (mirror && !under && eye.y < 40 && stage.nearSea !== false && (beat ^= 1)) reflect(); // every second frame is enough for a rippled mirror
    renderer.render(scene, camera);
  };
  let raf = 0, last = 0; stage.fps = 0;
  const loop = (now) => { raf = requestAnimationFrame(loop); const ms = Math.max(1, now - last); last = now; if (ms < 400) { stage.fps += (1000 / Math.max(ms, 1) - stage.fps) * 0.05; if (ms > 25) { slow++; quick = 0; } else { slow = Math.max(0, slow - 2); quick++; } }
    if (slow > 45 && ratio > 0.55) { ratio = Math.max(0.55, ratio * 0.82); slow = 0; size(); } else if (quick > 900 && ratio < top) { ratio = Math.min(top, ratio * 1.12); quick = 0; size(); } stage.step(Math.min(ms / 1000, 0.05)); };
  stage.start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }; stage.stop = () => { cancelAnimationFrame(raf); raf = 0; };
  stage.stats = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, ratio: +ratio.toFixed(2), fps: Math.round(stage.fps) });
  stage.dispose = () => { stage.stop(); watch.disconnect(); scene.traverse((o) => { o.geometry?.dispose(); [o.material].flat().forEach((m) => { if (!m) return; for (const k of ['map', 'normalMap', 'bumpMap']) m[k]?.dispose(); m.dispose(); }); }); mirror?.dispose(); scene.environment?.dispose(); uniforms.uLand.value?.dispose(); uniforms.uLand.value = null; uniforms.uMirror.value = null; uniforms.uMirrorOn.value = 0; renderer.dispose(); };
  return stage;
}
