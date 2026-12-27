import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { dragLook, height, uniforms } from './world.js';
import { solid } from './water.js';
import { oneFish, SPECIES } from './fish.js';
import { FLOOR } from './boat.js';
import { loadPerson, makeCrew, stand } from './people.js';
import { t } from '../lib/core.js';

const V = (x, y, z) => new Vector3(x, y, z), rand = (a, b) => a + Math.random() * (b - a);
function makeFloat() {
  const g = new Group(), red = new Mesh(new SphereGeometry(0.075, 18, 12), solid('#ff4b2e', { roughness: 0.3 })), white = new Mesh(new SphereGeometry(0.077, 18, 8, 0, 6.2832, 1.57, 1.57), solid('#fff', { roughness: 0.3 })), stick = new Mesh(new CylinderGeometry(0.01, 0.01, 0.3, 6), solid('#222'));
  stick.position.y = 0.06; g.add(red, white, stick); return g;
}
function makeBottle() {
  const g = new Group(), skin = new MeshStandardMaterial({ color: new Color('#bfe9f2'), roughness: 0.12, transparent: true, opacity: 0.62 }), b = new Mesh(new CylinderGeometry(0.075, 0.08, 0.26, 18), skin), neck = new Mesh(new CylinderGeometry(0.026, 0.074, 0.08, 16), skin), cap = new Mesh(new CylinderGeometry(0.03, 0.03, 0.03, 14), solid('#2368a8')), label = new Mesh(new CylinderGeometry(0.0815, 0.0815, 0.1, 18, 1, true), solid('#ffb400'));
  neck.position.y = 0.17; cap.position.y = 0.22; g.add(b, neck, cap, label); return g;
}

// A real spinning rod: split cork grip, reel seat, open-face reel with bail and handle, a tapering blank and seven ring guides.
const LONG = 2.35, GUIDES = [0.27, 0.42, 0.55, 0.67, 0.78, 0.88, 0.995];
function makeRod() {
  const rod = new Group(), blankSkin = solid('#16324a', { roughness: 0.22, envMapIntensity: 1 }), cork = solid('#c69a63', { roughness: 0.9 }), black = solid('#14181b', { roughness: 0.4 }), steel = solid('#cfd6da', { metalness: 0.85, roughness: 0.2 }), gold = solid('#c99a35', { metalness: 0.7, roughness: 0.3 }), S = 30, R = 7;
  const geo = new BufferGeometry(), pos = new Float32Array((S + 1) * R * 3), nor = new Float32Array(pos.length), idx = []; for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) { const p = i * R + j, q = i * R + ((j + 1) % R); idx.push(p, p + R, q, q, p + R, q + R); }
  geo.setAttribute('position', new BufferAttribute(pos, 3)); geo.setAttribute('normal', new BufferAttribute(nor, 3)); geo.setIndex(idx); const blank = new Mesh(geo, blankSkin); blank.frustumCulled = false; blank.castShadow = true; rod.add(blank);
  const on = (o, y) => { o.position.y = y; handle.add(o); return o; }, handle = new Group(); rod.add(handle);
  on(new Mesh(new CylinderGeometry(0.0145, 0.016, 0.15, 14), cork), 0.075); on(new Mesh(new SphereGeometry(0.018, 14, 10), black), 0); on(new Mesh(new CylinderGeometry(0.013, 0.0135, 0.15, 14), black), 0.23); on(new Mesh(new CylinderGeometry(0.0155, 0.0155, 0.012, 14), steel), 0.16); on(new Mesh(new CylinderGeometry(0.0155, 0.0155, 0.012, 14), steel), 0.31); on(new Mesh(new CylinderGeometry(0.010, 0.0155, 0.15, 14), cork), 0.39);
  // reel hangs under the rod (towards -z of the handle)
  const reel = new Group(), foot = new Mesh(new CylinderGeometry(0.006, 0.009, 0.06, 10), black), house = new Mesh(new SphereGeometry(0.03, 18, 14), black), spool = new Mesh(new LatheGeometry([[0, -0.03], [0.03, -0.03], [0.03, -0.024], [0.022, -0.02], [0.022, 0.014], [0.032, 0.02], [0.032, 0.026], [0.012, 0.032], [0, 0.032]].map(([x, y]) => new Vector2(x, y)), 26), steel), wound = new Mesh(new CylinderGeometry(0.0265, 0.0265, 0.032, 24), solid('#dfe9d8')), turner = new Group(), bail = new Mesh(new TorusGeometry(0.036, 0.0018, 6, 26, 3.3), steel), crank = new Group(), arm = new Mesh(new CylinderGeometry(0.0035, 0.0035, 0.062, 8), steel), axle = new Mesh(new CylinderGeometry(0.0045, 0.0045, 0.05, 8), steel), knob = new Mesh(new SphereGeometry(0.012, 14, 10), gold);
  foot.rotation.x = Math.PI / 2; foot.position.z = -0.035; house.scale.set(0.75, 1.25, 1); house.position.z = -0.075; spool.position.set(0, 0.058, -0.075); wound.position.set(0, 0.055, -0.075); bail.rotation.z = 0.2; turner.position.set(0, 0.062, -0.075); turner.add(bail); axle.rotation.z = Math.PI / 2; axle.position.x = 0.025; arm.position.set(0.05, 0.031, 0); knob.position.set(0.064, 0.062, 0); knob.scale.x = 1.5; crank.position.z = -0.078; crank.add(axle, arm, knob); reel.add(foot, house, spool, wound, turner, crank); reel.position.y = 0.235; handle.add(reel);
  const rings = GUIDES.map((k, i) => { const g = new Group(), size = 0.017 * (1 - i * 0.115), ring = new Mesh(new TorusGeometry(size, 0.0016, 7, 20), steel), leg = new Mesh(new CylinderGeometry(0.0013, 0.0013, size * 1.4, 5), steel), wrap = new Mesh(new CylinderGeometry(0.0085 * (1 - k * 0.72), 0.009 * (1 - k * 0.7), 0.03, 10), i % 2 ? gold : solid('#a3242a', { roughness: 0.3 })); ring.rotation.x = Math.PI / 2; ring.position.z = -size * 1.75; leg.rotation.x = Math.PI / 2; leg.position.z = -size * 0.6; g.add(ring, leg, wrap); g.userData.k = k; rod.add(g); return g; });
  const c = new Vector3(), f = new Vector3(), n = new Vector3(), m = new Vector3(), up = new Vector3(0, 1, 0), path = Array.from({ length: S + 1 }, () => new Vector3());
  // butt: where the handle ends; dir: along the handle; under: the reel's side; load 0..1 bends the tip towards `pull`
  rod.userData.set = (butt, dir, under, load, pull) => {
    handle.position.copy(butt); n.copy(under).addScaledVector(dir, -under.dot(dir)).normalize(); m.crossVectors(dir, c.copy(n).negate()).normalize(); handle.matrix.makeBasis(m, dir, c.copy(n).negate()); handle.quaternion.setFromRotationMatrix(handle.matrix);
    for (let i = 0; i <= S; i++) { const k = i / S; path[i].copy(butt).addScaledVector(dir, 0.3 + k * (LONG - 0.3)).addScaledVector(pull, load * 1.15 * k ** 2.1).addScaledVector(up, -0.02 * k * k); }
    for (let i = 0; i <= S; i++) { f.copy(path[Math.min(S, i + 1)]).sub(path[Math.max(0, i - 1)]).normalize(); m.crossVectors(f, n).normalize(); c.crossVectors(m, f).normalize(); const r = 0.0082 * (1 - (i / S) * 0.80); for (let j = 0; j < R; j++) { const a = (j / R) * 6.28318, x = Math.cos(a), y = Math.sin(a), o = (i * R + j) * 3; for (let q = 0; q < 3; q++) { const d = m.getComponent(q) * x + c.getComponent(q) * y; nor[o + q] = d; pos[o + q] = path[i].getComponent(q) + d * r; } } }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
    for (const g of rings) { const q = g.userData.k * S, i = Math.min(S - 1, Math.floor(q)); g.position.copy(path[i]).lerp(path[i + 1], q - i); f.copy(path[i + 1]).sub(path[i]).normalize(); m.crossVectors(f, n).normalize(); c.crossVectors(m, f).normalize().negate(); g.matrix.makeBasis(m.negate(), f, c.negate().negate()); g.quaternion.setFromRotationMatrix(g.matrix); }
  };
  Object.assign(rod.userData, { tip: path[S], reel, crank, turner, handle }); rod.traverse((o) => { o.frustumCulled = false; }); return rod;
}

// Fishing from the boat "Abu Al-Layl", in open water outside the marine reserve, with the plaza's flagpole ahead. Cast, wait, strike, reel, then decide.
export async function fishing(world, hud) {
  const { camera, boat, scene } = world, goal = 3, caught = [], [crew, man] = await Promise.all([makeCrew(boat, FLOOR, { visitor: false }), loadPerson('visitor')]);
  uniforms.uReef.value = 0; uniforms.uChop.value = 0.95; world.reef.visible = false; world.shoals.forEach((s) => { s.mesh.visible = false; }); world.turtle.visible = false;
  boat.position.set(0, 0, 128); boat.rotation.y = Math.PI / 2; camera.rotation.order = 'YXZ';
  const look = dragLook(world.renderer.domElement, { limitYaw: 1.0, up: 0.25, down: 0.35, pitch: -0.05 }), seat = new Group(), kit = new Group(), rod = makeRod(), float = makeFloat();
  // he stands at the rail, facing the open side; kit is his own space in metres (x to his left, z forward)
  seat.position.set(0.32, FLOOR, 0.35); boat.add(seat); man.root.rotation.y = -Math.PI / 2; seat.add(man.root); kit.rotation.y = Math.PI; man.root.add(kit); kit.add(rod); scene.add(float); float.visible = false;
  const N = 24, cord = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: '#fdfff2', transparent: true, opacity: 0.85, side: DoubleSide, depthWrite: false })), at3 = V(0, 0, 0), wide = V(0, 0, 0); cord.geometry.setAttribute('position', new BufferAttribute(new Float32Array(N * 6), 3)); cord.geometry.setIndex(Array.from({ length: N - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3]).flat()); cord.frustumCulled = false; cord.renderOrder = 5; scene.add(cord);

  let state = 'aim', at = 0, power = 0, held = false, tension = 0, far = 0, slackFor = 0, prize = null, prey = null, bend = 0, swing = 0, over = false, jump = 0, tick = 0;
  const spot = V(0, 0, 0), tip = V(0, 0, 0), eye = V(0, 0, 0), start = V(0, 0, 0), show = V(0, 0, 0), dir = V(0, 0, 0), updir = V(0, 1, 0), pull = V(0, 0, 0), spot3 = V(0, 0, 0);
  const deck = ['tuna', 'litter', 'emperor', 'jack'];
  const go = (s) => { state = s; at = 0; const [say, label, mode] = {
    aim: [t('انظر حولك بالسحب، ثم اضغط مطوّلاً وأفلت لترمي', 'Drag to look around, then hold and let go to cast'), t('اضغط مطوّلاً للرمي', 'Hold to cast'), ''],
    power: [t('أفلت الآن!', 'Let go now!'), t('أفلت!', 'Let go!'), 'hot'], fly: ['', t('...', '...'), 'idle'],
    wait: [t('هدوء... راقب العوّامة', 'Quiet now. Watch the float'), t('انتظر العضّة', 'Wait for a bite'), 'idle'], bite: [t('عضّت! اسحب!', 'A bite! Strike!'), t('اسحب الآن!', 'Strike!'), 'hot'],
    fight: [t('اضغط لتلفّ الخيط، وأفلت قبل أن ينقطع', 'Hold to reel in, ease off before the line snaps'), t('لفّ الخيط', 'Reel in'), ''], card: ['', '', 'gone'] }[s];
    hud.say(say); hud.main(label, mode); hud.meter(s === 'power' || s === 'fight' ? 0 : null); };
  const rest = (text) => { hud.say(text); float.visible = false; setTimeout(() => { if (!over) go('aim'); }, 1900); state = 'rest'; at = 0; hud.main('...', 'idle'); hud.meter(null); };
  const progress = () => hud.progress(t(`${caught.length} من ${goal}`, `${caught.length} of ${goal}`));

  function press() {
    held = true; if (hud.busy()) return;
    if (state === 'aim') { power = 0; go('power'); } else if (state === 'bite') { prey = deck[caught.length] ?? 'emperor'; tension = 0.35; slackFor = 0; navigator.vibrate?.(60); go('fight'); } else if (state === 'wait' && at > 0.5) rest(t('مبكر! انتظر حتى تغطس العوّامة.', 'Too early! Wait until the float goes under.'));
  }
  function release() {
    held = false;
    if (state !== 'power') return;
    far = 7 + power * 19; const a = look.yaw; spot.set(eye.x - Math.sin(a) * far, 0, eye.z - Math.cos(a) * far); start.copy(tip); float.visible = true; go('fly'); world.sound.click();
  }
  function land() {
    const litter = prey === 'litter', big = !litter && Math.random() > 0.4; caught.push({ prey, big }); progress();
    prize = litter ? makeBottle() : oneFish(prey); if (!litter) prize.scale.multiplyScalar(big ? 1.05 : 0.62); scene.add(prize); float.visible = false; go('card');
    (litter ? world.sound.bad : world.sound.good)(); world.splash(spot.x, spot.z, 1);
    const s = SPECIES[prey], next = (msg) => () => { scene.remove(prize); prize = null; if (msg) { world.splash(eye.x - Math.sin(look.yaw) * 2.6, eye.z - Math.cos(look.yaw) * 2.6, 0.9); hud.toast(msg); } if (caught.length >= goal) finish(); else go('aim'); };
    if (litter) hud.card(t('قنينة بلاستيك', 'A plastic bottle'), t('ليست سمكة، لكنها أفضل صيد لليوم: كل قطعة بلاستيك تخرج من البحر لا تصل إلى المرجان.', 'Not a fish, but today’s best catch: every piece of plastic taken out never reaches the coral.'), [[t('خذها إلى سلة القارب', 'Put it in the boat’s bin'), next(), 1]]);
    else hud.card(`${t(s.ar, s.en)}${big ? '' : t(' (صغيرة)', ' (young)')}`, t(s.noteAr, s.noteEn), [[t('أعدها إلى البحر', 'Release it'), next(t('أحسنت! عادت لتكبر وتتكاثر.', 'Well done! Back to grow and breed.')), 1],
      [t('احتفظ بها', 'Keep it'), big ? next(t('عشاء اليوم. نأخذ حاجتنا فقط.', 'Tonight’s dinner. We take only what we need.')) : () => hud.toast(t('هذه صغيرة. الصيّاد الشاطر يعيدها لتكبر.', 'This one is young. A good fisher lets it grow.'))]], s.latin);
  }
  function finish() { over = true; hud.finish({ title: t('صيد موفّق!', 'A good day’s fishing!'), text: t(`أخرجت ${caught.filter((c) => c.prey !== 'litter').length} أسماك وقطعة بلاستيك من البحر. على القارب الحقيقي تتعلّم الرمية من صياد من أهل العقبة، في مياه مسموح الصيد فيها خارج المحمية.`, `You landed ${caught.filter((c) => c.prey !== 'litter').length} fish and took a piece of plastic out of the sea. On the real boat a local fisher teaches you the cast, in permitted waters outside the reserve.`) }); }

  world.onTick = (dt, now) => {
    at += dt;
    // the fisher: feet apart, turning with the aim, body leaning back as the line pulls
    const winding = state === 'fight' && held, back = state === 'power' ? power : 0, throwing = state === 'fly' ? Math.max(0, 1 - at * 2.2) : 0; swing += ((state === 'power' ? -power : state === 'fly' && at < 0.55 ? 0.55 : 0) - swing) * Math.min(1, dt * (state === 'fly' ? 16 : 7));
    bend += ((state === 'fight' ? 0.18 + tension * 0.82 : state === 'bite' ? 0.35 : 0.05 + Math.max(0, throwing) * 0.3) - bend) * Math.min(1, dt * 9);
    man.root.rotation.y = -Math.PI / 2 + look.yaw * 0.85; stand(man, { bend: 0.14 + bend * 0.12, wide: 0.16, sway: boat.rotation.x * 0.5 }); man.turn('Spine1', -bend * 0.16 - back * 0.06, -0.12, 0); man.turn('Head', 0.10 - bend * 0.05, 0.08, 0);
    // rod: butt at the belt, right hand on the reel seat, left hand on the handle
    const lift = 0.62 + bend * 0.32 + (swing < 0 ? -swing * 1.45 : -swing * 0.5); updir.set(0.10 - (swing < 0 ? -swing * 0.25 : 0), Math.sin(lift), Math.cos(lift)).normalize(); const butt = V(-0.04, 1.0 + Math.max(0, -swing) * 0.22, 0.24);
    man.root.updateWorldMatrix(true, true); pull.copy(float.visible ? float.position : V(0, -1, 0)); if (float.visible) { kit.worldToLocal(pull); pull.sub(rod.userData.tip).normalize(); } else pull.set(0, -1, 0.1);
    rod.userData.set(butt, updir, V(0, -Math.cos(lift), Math.sin(lift)), bend, pull); const d = rod.userData; if (winding || (state === 'fly' && at > 0.9)) { d.crank.rotation.x -= dt * 11; d.turner.rotation.y += dt * 30; tick += dt; if (tick > 0.09) { tick = 0; world.sound.click(); } }
    const grip = butt.clone().addScaledVector(updir, 0.25); man.reach('R', grip.clone().addScaledVector(updir, -0.065).add(V(-0.05, 0.015, -0.03)), V(-0.8, -0.7, -0.2)); man.hand('R', V(0.75, -0.25, 0.55), updir); man.curl('R', 1.2, 0.9);
    spot3.set(0.075, 0.062, 0).applyAxisAngle(V(1, 0, 0), d.crank.rotation.x).add(V(0, 0.235, -0.078)).applyQuaternion(d.handle.quaternion).add(butt); const holds = state !== 'power' && state !== 'fly';
    man.reach('L', holds ? spot3.clone().add(V(0.075, 0.01, -0.075)) : butt.clone().addScaledVector(updir, 0.07).add(V(0.045, 0.0, -0.06)), V(0.9, -0.6, -0.1)); man.hand('L', holds ? V(-0.6, -0.1, 0.8) : V(-0.6, -0.1, 0.75), holds ? V(-0.2, 1, 0.1) : updir); man.curl('L', holds ? 0.95 : 1.15, 0.9);
    crew.tick(now, { look: 0 }); tip.copy(d.tip); kit.localToWorld(tip);
    // the view: over his right shoulder, out past the rod to the flagpole
    seat.getWorldPosition(eye); const yaw = look.yaw, tall = camera.aspect < 1 ? 1.25 : 1, sx = Math.sin(yaw), cx = Math.cos(yaw), out = 2.1 * tall, off = camera.aspect < 1 ? -0.62 : -1.35; camera.position.set(eye.x + cx * off + sx * out, 2.18 + eye.y * 0.4, eye.z - sx * off + cx * out); camera.rotation.set(look.pitch + 0.05, yaw - (camera.aspect < 1 ? 0.12 : 0.24), 0); camera.updateMatrixWorld();

    if (state === 'power') { power = 0.5 - 0.5 * Math.cos(at * 2.4); hud.meter(power); }
    else if (state === 'fly') { const k = Math.min(1, at / 1.05); float.position.lerpVectors(start, spot, k); float.position.y += Math.sin(k * Math.PI) * (2 + far * 0.16) * (1 - k * 0.2); if (k === 1) { world.splash(spot.x, spot.z, 0.8); prize = null; bend = 0; state = 'wait'; go('wait'); at = -rand(0.5, 3); } }
    else if (state === 'wait') { float.position.set(spot.x, height(spot.x, spot.z, now) + (Math.sin(now * 5) > 0.93 ? -0.05 : 0.02), spot.z); if (at > 3.2) { go('bite'); navigator.vibrate?.([80, 60, 120]); world.splash(spot.x, spot.z, 0.5); } }
    else if (state === 'bite') { float.position.y = height(spot.x, spot.z, now) - 0.16 - Math.abs(Math.sin(at * 9)) * 0.12; if (at > 1.9) rest(t('هربت! في المرة القادمة اسحب فور غطس العوّامة.', 'It got away! Next time strike as soon as the float dips.')); }
    else if (state === 'fight') {
      const heavy = prey === 'litter' ? 0.12 : 1, run = heavy * (0.5 + 0.5 * Math.sin(at * 1.7) * Math.sin(at * 0.63 + 1));
      if (held) { tension += (0.30 + run * 0.62) * dt; far -= (3.6 - run * 1.9) * dt; } else { tension -= 0.72 * dt; far += run * 0.9 * dt; }
      tension = Math.max(0, tension); slackFor = tension < 0.05 ? slackFor + dt : 0; hud.meter(tension, tension > 0.8 ? 'high' : tension < 0.12 ? 'low' : 'good');
      const a = Math.atan2(eye.x - spot.x, eye.z - spot.z) + Math.sin(at * 1.3) * heavy * 0.12 * dt * 6; spot.set(eye.x - Math.sin(a) * far, 0, eye.z - Math.cos(a) * far);
      float.position.set(spot.x, height(spot.x, spot.z, now) - 0.05, spot.z); jump -= dt;
      if (heavy === 1 && jump < 0 && run > 0.75) { jump = 3; world.splash(spot.x, spot.z, 1.3); leap(); } else if (Math.random() < dt * 3) world.ring(spot.x, spot.z, 0.7);
      if (tension > 1) { navigator.vibrate?.(200); world.sound.bad(); rest(t('انقطع الخيط! أفلت الزر عندما يحمرّ المؤشر.', 'The line snapped! Ease off when the gauge turns red.')); } else if (slackFor > 3) rest(t('ارتخى الخيط وأفلتت.', 'The line went slack and it slipped away.')); else if (far < 2.9) land();
    }
    if (hopper) { hopper.t += dt; const s = hopper.t / 0.95, f = hopper.fish; f.position.set(hopper.x + (s - 0.5) * hopper.d, Math.sin(s * Math.PI) * 0.95 - 0.15, hopper.z); f.lookAt(f.position.x + hopper.d, f.position.y + Math.cos(s * Math.PI) * 1.6, f.position.z); if (s > 1) { world.splash(f.position.x, f.position.z, 0.8); scene.remove(f); hopper = null; } }
    if (prize) { show.set(0, innerWidth < 640 ? 0.2 : 0.12, -1.05); camera.localToWorld(show); prize.position.copy(show); const spin = now * 0.8; if (prey === 'litter') prize.rotation.set(0.5, spin, 0.4); else { dir.set(Math.sin(camera.rotation.y + 1.57 + Math.sin(spin) * 0.6), 0.08, Math.cos(camera.rotation.y + 1.57 + Math.sin(spin) * 0.6)).add(show); prize.lookAt(dir); } }
    // the line hangs in a curve when loose and goes straight when tight
    cord.visible = float.visible; const P = cord.geometry.attributes.position, sag = state === 'fight' ? (1 - Math.min(1, tension * 1.6)) * 0.5 : 0.35 + far * 0.02;
    for (let i = 0; i < N; i++) { const s = i / (N - 1); at3.set(tip.x + (float.position.x - tip.x) * s, Math.max(tip.y + (float.position.y + 0.12 - tip.y) * s - Math.sin(s * Math.PI) * sag, s > 0.9 ? -9 : 0.02), tip.z + (float.position.z - tip.z) * s); wide.copy(at3).sub(camera.position); const far3 = wide.length(); wide.cross(dir.copy(float.position).sub(tip)).setLength(far3 * 0.0011); P.setXYZ(i * 2, at3.x + wide.x, at3.y + wide.y, at3.z + wide.z); P.setXYZ(i * 2 + 1, at3.x - wide.x, at3.y - wide.y, at3.z - wide.z); } P.needsUpdate = true;
  };
  let hopper = null;
  function leap() { const f = oneFish(prey); f.scale.multiplyScalar(1.15); scene.add(f); hopper = { fish: f, t: 0, x: spot.x, z: spot.z, d: Math.random() > 0.5 ? 1.5 : -1.5 }; }
  progress(); go('aim');
  return { press, release, debug: { get state() { return state; }, skip: (n) => { at = n; }, reel: () => { far = 3; tension = 0.4; } }, stop() { over = true; look.off(); } };
}
