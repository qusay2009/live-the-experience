import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Group, Line, LineBasicMaterial, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { dragLook, height, uniforms } from './world.js';
import { solid } from './water.js';
import { oneFish, SPECIES } from './fish.js';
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

// Line fishing from a small boat in open water, outside the marine reserve. Cast, wait, strike, reel, then decide.
export function fishing(world, hud) {
  const { camera, boat, scene } = world, goal = 3, caught = [];
  uniforms.uReef.value = 0; uniforms.uChop.value = 1.15; world.reef.visible = false; world.shoals.forEach((s) => { s.mesh.visible = false; }); world.turtle.visible = false;
  boat.position.set(0, 0, 150); boat.rotation.y = 0; camera.rotation.order = 'YXZ';
  const look = dragLook(world.renderer.domElement, { limitYaw: 1.15, up: 0.3, down: 0.45, pitch: -0.1 });
  const float = makeFloat(), rig = new Group(), rodSkin = solid('#1d2830', { roughness: 0.3 }), grip = new Mesh(new CylinderGeometry(0.017, 0.02, 0.42, 10), solid('#b98a55')), reel = new Group();
  const spool = new Mesh(new CylinderGeometry(0.036, 0.036, 0.05, 18), solid('#c9d2d6', { metalness: 0.7, roughness: 0.3 })), crank = new Mesh(new TorusGeometry(0.032, 0.006, 6, 16), solid('#20262b')); spool.rotation.z = Math.PI / 2; crank.position.x = 0.045; crank.rotation.y = Math.PI / 2; reel.scale.setScalar(0.62); reel.add(spool, crank);
  const rod = new Mesh(new TubeGeometry(new CatmullRomCurve3([V(0, 0, 0), V(0, 1, 0)]), 2, 0.01, 5), rodSkin); rig.add(rod, grip, reel); scene.add(rig, float); float.visible = false;
  const N = 24, cord = new Line(new BufferGeometry(), new LineBasicMaterial({ color: '#fff', transparent: true, opacity: 0.75 })); cord.geometry.setAttribute('position', new BufferAttribute(new Float32Array(N * 3), 3)); cord.frustumCulled = false; cord.renderOrder = 5; scene.add(cord);

  let state = 'aim', at = 0, power = 0, held = false, tension = 0, far = 0, slackFor = 0, prize = null, prey = null, bend = 0, over = false, jump = 0, tick = 0;
  const spot = V(0, 0, 0), tip = V(0, 0, 0), eye = V(0, 0, 0), start = V(0, 0, 0), show = V(0, 0, 0), dir = V(0, 0, 0);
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
    held = true;
    if (state === 'aim') { power = 0; go('power'); } else if (state === 'bite') { prey = deck[caught.length] ?? 'emperor'; tension = 0.35; slackFor = 0; navigator.vibrate?.(60); go('fight'); } else if (state === 'wait' && at > 0.5) rest(t('مبكر! انتظر حتى تغطس العوّامة.', 'Too early! Wait until the float goes under.'));
  }
  function release() {
    held = false;
    if (state !== 'power') return;
    far = 6 + power * 20; const a = camera.rotation.y; spot.set(eye.x - Math.sin(a) * far, 0, eye.z - Math.cos(a) * far); start.copy(tip); float.visible = true; go('fly'); world.sound.click();
  }
  function land() {
    const litter = prey === 'litter', big = !litter && Math.random() > 0.4; caught.push({ prey, big }); progress();
    prize = litter ? makeBottle() : oneFish(prey); if (!litter) prize.scale.multiplyScalar(big ? 1.05 : 0.62); scene.add(prize); float.visible = false; go('card');
    (litter ? world.sound.bad : world.sound.good)(); world.splash(spot.x, spot.z, 1);
    const s = SPECIES[prey], next = (msg) => () => { scene.remove(prize); prize = null; if (msg) { world.splash(eye.x - Math.sin(camera.rotation.y) * 2.4, eye.z - Math.cos(camera.rotation.y) * 2.4, 0.9); hud.toast(msg); } if (caught.length >= goal) finish(); else go('aim'); };
    if (litter) hud.card(t('قنينة بلاستيك', 'A plastic bottle'), t('ليست سمكة، لكنها أفضل صيد لليوم: كل قطعة بلاستيك تخرج من البحر لا تصل إلى المرجان.', 'Not a fish, but today’s best catch: every piece of plastic taken out never reaches the coral.'), [[t('خذها إلى سلة القارب', 'Put it in the boat’s bin'), next(), 1]]);
    else hud.card(`${t(s.ar, s.en)}${big ? '' : t(' (صغيرة)', ' (young)')}`, t(s.noteAr, s.noteEn), [[t('أعدها إلى البحر', 'Release it'), next(t('أحسنت! عادت لتكبر وتتكاثر.', 'Well done! Back to grow and breed.')), 1],
      [t('احتفظ بها', 'Keep it'), big ? next(t('عشاء اليوم. نأخذ حاجتنا فقط.', 'Tonight’s dinner. We take only what we need.')) : () => hud.toast(t('هذه صغيرة. الصيّاد الشاطر يعيدها لتكبر.', 'This one is young. A good fisher lets it grow.'))]], s.latin);
  }
  function finish() { over = true; hud.finish({ title: t('صيد موفّق!', 'A good day’s fishing!'), text: t(`أخرجت ${caught.filter((c) => c.prey !== 'litter').length} أسماك وقطعة بلاستيك من البحر. على القارب الحقيقي تتعلّم الرمية من صياد من أهل العقبة، في مياه مسموح الصيد فيها خارج المحمية.`, `You landed ${caught.filter((c) => c.prey !== 'litter').length} fish and took a piece of plastic out of the sea. On the real boat a local fisher teaches you the cast, in permitted waters outside the reserve.`) }); }

  world.onTick = (dt, now) => {
    at += dt;
    boat.updateMatrixWorld(); eye.set(0.12, 1.62, -0.75); boat.localToWorld(eye); camera.position.copy(eye);
    camera.rotation.set(look.pitch + boat.rotation.x * 0.35, look.yaw, boat.rotation.z * 0.4); camera.updateMatrixWorld();
    // rod: held at the lower right, bending towards the line
    const swing = state === 'power' ? -power * 0.9 : state === 'fly' ? Math.max(0, 1 - at * 3) * 0.9 : 0, target = state === 'fight' ? tension : state === 'bite' ? 0.35 : 0.06; bend += (target - bend) * Math.min(1, dt * 9);
    rig.position.copy(camera.position); rig.quaternion.copy(camera.quaternion);
    const base = V(0.27, -0.36, -0.52), up = V(-0.10, 0.62 + swing * -0.1, -0.78 + (swing < 0 ? -swing * 1.1 : 0) * 0.9).normalize(), pull = V(-0.2, -0.75, -0.65), pts = [];
    for (let i = 0; i <= 8; i++) { const s = i / 8; pts.push(base.clone().addScaledVector(up, s * 2.15).addScaledVector(pull, bend * s * s * 0.95)); }
    rod.geometry.dispose(); rod.geometry = new TubeGeometry(new CatmullRomCurve3(pts), 20, 0.0085, 6); grip.position.copy(base).addScaledVector(up, 0.02); grip.quaternion.setFromUnitVectors(V(0, 1, 0), up); reel.position.copy(base).addScaledVector(up, 0.2).add(V(0, -0.034, 0.01));
    if ((state === 'fight' && held) || state === 'fly') { crank.rotation.x += dt * 14; tick += dt; if (tick > 0.09) { tick = 0; world.sound.click(); } }
    rig.updateMatrixWorld(); tip.copy(pts.at(-1)); rig.localToWorld(tip);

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
      if (tension > 1) { navigator.vibrate?.(200); world.sound.bad(); rest(t('انقطع الخيط! أفلت الزر عندما يحمرّ المؤشر.', 'The line snapped! Ease off when the gauge turns red.')); } else if (slackFor > 3) rest(t('ارتخى الخيط وأفلتت.', 'The line went slack and it slipped away.')); else if (far < 2.3) land();
    }
    if (hopper) { hopper.t += dt; const s = hopper.t / 0.95, f = hopper.fish; f.position.set(hopper.x + (s - 0.5) * hopper.d, Math.sin(s * Math.PI) * 0.95 - 0.15, hopper.z); f.lookAt(f.position.x + hopper.d, f.position.y + Math.cos(s * Math.PI) * 1.6, f.position.z); if (s > 1) { world.splash(f.position.x, f.position.z, 0.8); scene.remove(f); hopper = null; } }
    if (prize) { show.set(0, innerWidth < 640 ? 0.17 : 0.1, -1.05); camera.localToWorld(show); prize.position.copy(show); const spin = now * 0.8; if (prey === 'litter') prize.rotation.set(0.5, spin, 0.4); else { dir.set(Math.sin(camera.rotation.y + 1.57 + Math.sin(spin) * 0.6), 0.08, Math.cos(camera.rotation.y + 1.57 + Math.sin(spin) * 0.6)).add(show); prize.lookAt(dir); } }
    // the line hangs in a curve when loose and goes straight when tight
    cord.visible = float.visible; const P = cord.geometry.attributes.position, sag = state === 'fight' ? (1 - Math.min(1, tension * 1.6)) * 0.5 : 0.35 + far * 0.02;
    for (let i = 0; i < N; i++) { const s = i / (N - 1); P.setXYZ(i, tip.x + (float.position.x - tip.x) * s, Math.max(tip.y + (float.position.y + 0.12 - tip.y) * s - Math.sin(s * Math.PI) * sag, s > 0.9 ? -9 : 0.02), tip.z + (float.position.z - tip.z) * s); } P.needsUpdate = true;
  };
  let hopper = null;
  function leap() { const f = oneFish(prey); f.scale.multiplyScalar(1.15); scene.add(f); hopper = { fish: f, t: 0, x: spot.x, z: spot.z, d: Math.random() > 0.5 ? 1.5 : -1.5 }; }
  progress(); go('aim');
  return { press, release, debug: { get state() { return state; }, skip: (n) => { at = n; }, reel: () => { far = 2.4; tension = 0.4; } }, stop() { over = true; look.off(); } };
}
