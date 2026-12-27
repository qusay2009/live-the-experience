import { ACESFilmicToneMapping, AdditiveBlending, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, Group, HalfFloatType, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Points, PointsMaterial, Raycaster, RingGeometry, Scene, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three';
import { height, makeOcean, makeSky, SUN, uniforms } from './water.js';
import { makeLand } from './land.js';
import { float, makeBoat, mooredBoats } from './boat.js';
import { JETTY } from './shore.js';
import { makeWake } from './wake.js';
import { makeReef, REEF } from './reef.js';
import { makeTurtle, Shoal } from './fish.js';
import { bubble, paint, soft } from './textures.js';

export { height, uniforms };
const FRAME = /[?&]frame\b/.test(location.search); // lets the browser test move the clock by hand
export const canRun = () => { try { const c = document.createElement('canvas'); return Boolean(window.WebGL2RenderingContext && c.getContext('webgl2')); } catch { return false; } };

// A pool of small sprites with gravity (spray) or lift (bubbles).
function sprites(scene, map, count, size, props) {
  const pos = new Float32Array(count * 3).fill(-999), live = [], g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3));
  const points = new Points(g, new PointsMaterial({ map, size, transparent: true, depthWrite: false, ...props })); points.frustumCulled = false; points.renderOrder = 4; scene.add(points);
  let next = 0;
  return {
    points,
    add(p, v, life, pull) { const i = next; next = (next + 1) % count; pos.set([p.x, p.y, p.z], i * 3); live[i] = { v, life, pull }; },
    tick(dt) { live.forEach((o, i) => { if (!o) return; o.life -= dt; o.v.y += o.pull * dt; for (let k = 0; k < 3; k++) pos[i * 3 + k] += o.v.getComponent(k) * dt; if (o.life < 0 || (o.pull > 0 && pos[i * 3 + 1] > -0.05)) { pos[i * 3 + 1] = -999; live[i] = null; } }); g.attributes.position.needsUpdate = true; },
  };
}

// The Gulf of Aqaba in one scene: sky, mountains, town, sea, reef, fish and a boat. Simulations add their own camera and rules.
export async function createWorld(canvas, { boat: withBoat = true, fish: withFish = true } = {}) {
  const small = Math.min(innerWidth, innerHeight) < 600, low = small || (navigator.hardwareConcurrency ?? 8) <= 4;
  const renderer = new WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 0.98;
  const scene = new Scene(), camera = new PerspectiveCamera(55, 1, 0.08, 6000);
  const sun = new DirectionalLight('#ffdfb8', 3.6), sky = new HemisphereLight('#cfe3f5', '#8d8573', 0.72); sun.position.copy(SUN); scene.add(sun, sky, sun.target);
  // shadows follow whatever the scene is about (world.focus): the boat and the people in it, or the diver
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; sun.castShadow = true; sun.shadow.mapSize.setScalar(low ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 60 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  const land = await makeLand(low), ocean = makeOcean(low), reef = makeReef(low); const dome = makeSky(); scene.add(dome, land, reef, ocean);
  { const pm = new PMREMGenerator(renderer), box = new Scene(), copy = makeSky(); box.add(copy); uniforms.uEye.value.set(0, 2, 0); scene.environment = pm.fromScene(box, 0, 0.1, 10).texture; scene.environmentIntensity = 0.55; pm.dispose(); }
  const world = { renderer, scene, camera, ocean, reef, low, time: 0, shoals: [], scare: null, onTick: null, under: false };

  if (withBoat) { await document.fonts?.load('900 40px "Cairo Variable"', 'أبو الليل قصي الرياطي').catch(() => {}); world.boat = makeBoat(); scene.add(world.boat); world.focus = world.boat.position; world.wake = makeWake(scene); }
  world.land = land; world.moored = mooredBoats(land.userData.plaza, low ? [[-70, -146, 0.5], [-96, -143, -0.4], [-128, -147, 0.9]] : [[-70, -146, 0.5], [-88, -141, -0.4], [-112, -147, 0.9], [-139, -143, 0.1], [-171, -145, -0.7], [JETTY.x + 3.4, -124, 0.03], [JETTY.x + 3.4, -134, 3.1]]);
  if (withFish) {
    const n = low ? 0.6 : 1, H = reef.userData.home;
    world.shoals = [
      new Shoal('goldie', Math.round(70 * n), new Vector3(0.6, -3.7, -6.6), { spread: 2.3, speed: 0.6, seed: 2, grow: 1.25 }), new Shoal('chromis', Math.round(60 * n), new Vector3(-4.6, -5.0, -7.2), { spread: 1.8, speed: 0.55, seed: 3 }),
      new Shoal('goldie', Math.round(36 * n), new Vector3(4.6, -4.4, -11), { spread: 2.2, speed: 0.6, seed: 4 }), new Shoal('butterfly', 5, new Vector3(-1.6, -4.7, -7.4), { spread: 2.0, speed: 0.45, seed: 5 }),
      new Shoal('clown', 4, new Vector3(H.x, H.y + 0.32, H.z), { spread: 0.34, speed: 0.35, seed: 6 }), new Shoal('puffer', 2, new Vector3(4.0, -4.9, -6.8), { spread: 1.9, speed: 0.32, seed: 7 }), new Shoal('jack', 7, new Vector3(-3, -3.2, -16), { spread: 6, speed: 1.5, seed: 8 }),
    ];
    scene.add(...world.shoals.map((s) => s.mesh));
    world.turtle = makeTurtle(); scene.add(world.turtle);
  }
  // sun shafts under water
  const shaft = paint(64, 128, (g) => { const k = g.createLinearGradient(0, 0, 0, 128); k.addColorStop(0, 'rgba(255,255,255,.9)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 128); g.globalCompositeOperation = 'destination-in'; const s = g.createLinearGradient(0, 0, 64, 0); s.addColorStop(0, 'transparent'); s.addColorStop(0.5, '#fff'); s.addColorStop(1, 'transparent'); g.fillStyle = s; g.fillRect(0, 0, 64, 128); });
  const shafts = new Group(); for (let i = 0; i < 11; i++) { const m = new Mesh(new PlaneGeometry(1.1 + (i % 4) * 0.7, 11), new MeshBasicMaterial({ map: shaft, color: '#8fe8e6', transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })); m.position.set(-13 + i * 2.6 + Math.sin(i * 9) * 1.4, -4.6, -10 - Math.cos(i * 5) * 5); m.rotation.z = 0.32; m.renderOrder = 3; shafts.add(m); }
  scene.add(shafts);
  // drifting specks: they make the water feel thick
  const dust = new Float32Array((low ? 160 : 320) * 3).map(() => Math.random()), dustAt = new Float32Array(dust.length), dg = new BufferGeometry(); dg.setAttribute('position', new BufferAttribute(dustAt, 3));
  const specks = new Points(dg, new PointsMaterial({ map: soft(), size: 0.028, color: '#cdeeed', transparent: true, opacity: 0.55, depthWrite: false })); specks.frustumCulled = false; scene.add(specks);
  const spray = sprites(scene, soft(), 420, 0.11, { color: '#f4fbff', opacity: 0.9 }), air = sprites(scene, bubble(), 200, 0.1, { opacity: 0.9 });
  const rings = Array.from({ length: 10 }, () => { const m = new Mesh(new RingGeometry(0.86, 1, 48), new MeshBasicMaterial({ color: '#eafcff', transparent: true, opacity: 0, side: DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.visible = false; scene.add(m); return m; });
  let ringNo = 0;
  world.ring = (x, z, size = 1) => { const m = rings[ringNo = (ringNo + 1) % rings.length]; m.userData = { age: 0, size }; m.position.set(x, 0, z); m.visible = true; };
  world.splash = (x, z, power = 1) => {
    const y = height(x, z);
    for (let i = 0; i < 26 * power; i++) { const a = Math.random() * 6.283, s = (0.3 + Math.random()) * power; spray.add({ x, y, z }, new Vector3(Math.cos(a) * s, 1.4 + Math.random() * 2.6 * power, Math.sin(a) * s), 0.5 + Math.random() * 0.7, -8.5); }
    world.ring(x, z, 1.1 * power); setTimeout(() => world.ring(x, z, 0.7 * power), 180); world.sound?.splash(power);
  };
  world.spray = (x, y, z, vx, vy, vz, life = 0.6) => spray.add({ x, y, z }, new Vector3(vx, vy, vz), life, -8.5);
  world.bubbles = (p, n = 8) => { for (let i = 0; i < n; i++) air.add({ x: p.x + (Math.random() - 0.5) * 0.2, y: p.y + (Math.random() - 0.5) * 0.1, z: p.z + (Math.random() - 0.5) * 0.2 }, new Vector3((Math.random() - 0.5) * 0.25, 0.3 + Math.random() * 0.4, (Math.random() - 0.5) * 0.25), 6, 0.35); };

  // ---------- size and picture quality: sharpness drops a step when frames get slow, so weaker phones stay smooth
  let ratio = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.75), slow = 0;
  const size = () => { const { clientWidth: w, clientHeight: h } = canvas; if (!w || !h) return; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 68 : 52; camera.updateProjectionMatrix(); };
  const watch = new ResizeObserver(size); watch.observe(canvas); size();

  // ---------- the calm sea as a mirror: the scene seen from under the surface, drawn small and rippled by the water shader
  const mirror = low ? null : new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: 0 }), eye2 = new PerspectiveCamera(), cut = [new Plane(new Vector3(0, 1, 0), 0.04)], aimAt = new Vector3(), bias = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  uniforms.uMirror.value = mirror?.texture ?? null; uniforms.uMirrorOn.value = mirror ? 1 : 0;
  const reflect = () => {
    const w = Math.max(8, Math.round(canvas.width * 0.42)), q = Math.max(8, Math.round(canvas.height * 0.42)); if (mirror.width !== w || mirror.height !== q) mirror.setSize(w, q);
    camera.updateMatrixWorld(); const hide = [ocean, reef, shafts, specks, spray.points, air.points, world.wake?.mesh, ...rings, ...world.shoals.map((o) => o.mesh), world.turtle].filter((o) => o?.visible);
    aimAt.set(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position); aimAt.y *= -1; eye2.position.copy(camera.position); eye2.position.y *= -1; eye2.up.set(0, 1, 0).applyQuaternion(camera.quaternion); eye2.up.y *= -1; eye2.lookAt(aimAt); eye2.projectionMatrix.copy(camera.projectionMatrix); eye2.projectionMatrixInverse.copy(camera.projectionMatrixInverse); eye2.updateMatrixWorld(); eye2.matrixWorldInverse.copy(eye2.matrixWorld).invert();
    uniforms.uMirrorAt.value.copy(bias).multiply(eye2.projectionMatrix).multiply(eye2.matrixWorldInverse); uniforms.uMirror.value = null;
    for (const o of hide) o.visible = false; const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.clippingPlanes = cut; renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, eye2); renderer.setRenderTarget(null); renderer.clippingPlanes = []; renderer.shadowMap.autoUpdate = auto; for (const o of hide) o.visible = true; uniforms.uMirror.value = mirror.texture;
  };

  const darkSea = new Color('#1b6f86'), openSky = new Color('#cfe8f7');
  let lastY = 9;
  world.step = (dt) => {
    world.time += dt; const t = uniforms.uTime.value = world.time;
    land.userData.tick(t);
    world.onTick?.(dt, t);
    const eye = camera.position, over = height(eye.x, eye.z, t);
    if (Math.abs(eye.y - over) < 0.12) eye.y = over + (eye.y < lastY ? -0.13 : 0.13); // pass through the surface in one step, never sit on it
    lastY = eye.y;
    const under = eye.y < over;
    if (under !== world.under) { world.under = under; world.onSurface?.(under); }
    uniforms.uEye.value.set(eye.x, under ? Math.min(eye.y, -0.01) : Math.max(eye.y, 0.01), eye.z);
    sun.intensity = under ? 3 : 4.1; sky.color.copy(under ? darkSea : openSky); sky.intensity = under ? 3.6 : 0.72; scene.environmentIntensity = under ? 0.12 : 0.42; land.visible = !under;
    if (world.focus) { sun.target.position.copy(world.focus); sun.position.copy(world.focus).addScaledVector(SUN, 30); }
    ocean.position.set(eye.x, 0, eye.z);
    world.boat?.userData.wave(t, 1 + (world.wind ?? 0));
    if (!under) for (const b of world.moored) float(b, height, t, dt, { sink: 0.02 });
    if (world.boat && !world.boat.userData.driven) float(world.boat, height, t, dt, { sink: 0.02 });
    for (const s of world.shoals) s.tick(dt, t, world.scare);
    if (world.turtle && !world.turtle.userData.held) { const a = t * 0.085 + 2.2, p = world.turtle.position; p.set(REEF.x + Math.cos(a) * 8.5, -3.4 + Math.sin(t * 0.21) * 0.7, REEF.z + Math.sin(a) * 6.5); world.turtle.rotation.set(-Math.cos(t * 0.21) * 0.08, Math.atan2(-Math.sin(a) * 8.5, Math.cos(a) * 6.5), 0); }
    world.turtle?.userData.tick(t);
    shafts.visible = specks.visible = under; for (const c of reef.userData.corals) c.visible = under || world.showReef; // too deep to make out from above
    if (under) { shafts.children.forEach((m, i) => { m.material.opacity = 0.05 + 0.075 * (0.5 + 0.5 * Math.sin(t * 0.55 + i * 2.1)); m.rotation.y = Math.atan2(eye.x - m.position.x, eye.z - m.position.z); });
      for (let i = 0; i < dust.length; i += 3) for (let k = 0; k < 3; k++) { const c = eye.getComponent(k), v = dust[i + k] * 8 + (k === 1 ? -t * 0.03 : t * 0.05 * (k - 1)); dustAt[i + k] = c + ((((v - c) % 8) + 8) % 8) - 4; }
      dg.attributes.position.needsUpdate = true; }
    spray.tick(dt); air.tick(dt);
    for (const r of rings) if (r.visible) { const u = r.userData; u.age += dt; r.scale.setScalar((0.15 + u.age * 1.5) * u.size); r.position.y = height(r.position.x, r.position.z, t) + 0.03; r.material.opacity = 0.55 * Math.max(0, 1 - u.age / 1.5); if (u.age > 1.5) r.visible = false; }
    if (mirror && !under) reflect();
    renderer.render(scene, camera);
  };
  let raf = 0, last = 0;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const ms = now - last; last = now;
    if (ms > 26 && ms < 400) slow++; else slow = Math.max(0, slow - 2);
    if (slow > 45 && ratio > 0.6) { ratio = Math.max(0.6, ratio * 0.8); slow = 0; size(); }
    world.step(Math.min(ms / 1000, 0.05));
  };
  world.start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  world.stop = () => { cancelAnimationFrame(raf); raf = 0; };
  world.running = () => Boolean(raf);

  // ---------- picking: where does a tap land?
  const ray = new Raycaster(), ndc = new Vector2();
  world.pick = (e, objects) => { const b = canvas.getBoundingClientRect(); ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2); ray.setFromCamera(ndc, camera); return objects ? ray.intersectObjects(objects, true)[0] : ray.ray; };
  world.onWater = (e) => { const r = world.pick(e); if (r.direction.y > -0.02) return null; const k = -r.origin.y / r.direction.y; return k > 0 && k < 90 ? r.origin.clone().addScaledVector(r.direction, k) : null; };
  world.dispose = () => { world.stop(); watch.disconnect(); scene.traverse((o) => { o.geometry?.dispose(); [o.material].flat().forEach((m) => { m?.map?.dispose(); m?.dispose(); }); }); mirror?.dispose(); scene.environment?.dispose(); renderer.dispose(); };
  if (FRAME) window.lteWorld = world;
  return world;
}
// Drag to look around. Returns the current angles; releases quickly and ignores taps.
export function dragLook(canvas, { yaw = 0, pitch = 0, limitYaw = Infinity, up = 0.5, down = 0.6, onTap } = {}) {
  const look = { yaw, pitch, held: false, x: 0, y: 0 }; let from, id;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const on = { pointerdown: (e) => { if (e.button) return; id = e.pointerId; from = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, at: performance.now() }; look.held = true; },
    pointermove: (e) => { look.x = e.clientX; look.y = e.clientY; if (!from || e.pointerId !== id) return; const k = 2.6 / canvas.clientHeight; look.yaw = clamp(look.yaw + (e.clientX - from.x) * k, yaw - limitYaw, yaw + limitYaw); look.pitch = clamp(look.pitch + (e.clientY - from.y) * k, pitch - down, pitch + up); from.x = e.clientX; from.y = e.clientY; },
    pointerup: (e) => { if (!from || e.pointerId !== id) return; if (Math.hypot(e.clientX - from.sx, e.clientY - from.sy) < 8 && performance.now() - from.at < 400) onTap?.(e); from = null; look.held = false; }, pointercancel: () => { from = null; look.held = false; } };
  for (const [k, f] of Object.entries(on)) (k === 'pointerdown' ? canvas : window).addEventListener(k, f);
  look.off = () => { for (const [k, f] of Object.entries(on)) (k === 'pointerdown' ? canvas : window).removeEventListener(k, f); };
  return look;
}
