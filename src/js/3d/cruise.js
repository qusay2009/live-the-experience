import { BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, Line, LineBasicMaterial, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, Vector3 } from 'three';
import { dragLook, height, uniforms } from './world.js';
import { REEF } from './reef.js';
import { float, FLOOR } from './boat.js';
import { makeCrew } from './people.js';
import { BERTH, JETTY, POLE, QUAY } from './shore.js';
import { shoreZ, solid } from './water.js';
import { paint } from './textures.js';
import { t } from '../lib/core.js';

function buoy(color) { const g = new Group(), b = new Mesh(new SphereGeometry(0.42, 22, 14), solid(color, { roughness: 0.35 })), top = new Mesh(new CylinderGeometry(0.05, 0.05, 0.7, 8), solid('#20262b')); top.position.y = 0.6; g.add(b, top); return g; }
export function litter(i) { // bottles, a bag, a can: what really floats here
  const g = new Group(), kind = i % 3, m = solid(['#cfe9f2', '#f4f7f8', '#d8402c'][kind], { roughness: 0.25, transparent: kind < 2, opacity: kind < 2 ? 0.75 : 1 });
  if (kind === 1) { const b = new Mesh(new SphereGeometry(0.26, 14, 9), m); b.scale.set(1.4, 0.32, 1); g.add(b); } else { const b = new Mesh(new CylinderGeometry(0.11, 0.11, kind ? 0.3 : 0.44, 16), m); b.rotation.z = 1.5; g.add(b); if (!kind) { const n = new Mesh(new CylinderGeometry(0.035, 0.1, 0.12, 12), m), c = new Mesh(new CylinderGeometry(0.045, 0.045, 0.05, 12), solid('#2368a8')); n.rotation.z = c.rotation.z = -1.57; n.position.x = 0.28; c.position.x = 0.36; g.add(n, c); } }
  g.scale.setScalar(1.5); return g;
}

// Take the boat "Abu Al-Layl" through the bay: clear the litter, hang on a buoy above the reef, visit the flagpole, then come alongside the jetty.
export async function cruise(world, hud) {
  const { camera, boat, scene } = world, keys = new Set(), need = 4, bits = [], extra = new Group(), aim = new Vector3(), eye = new Vector3(), v = new Vector3(), crew = await makeCrew(boat, FLOOR);
  uniforms.uReef.value = 1; uniforms.uChop.value = 0.85; boat.userData.driven = true; boat.position.set(74, 0, 54); boat.rotation.y = 1.45; camera.rotation.order = 'YXZ'; scene.add(extra);
  const look = dragLook(world.renderer.domElement, { limitYaw: 2.8, up: 0.25, down: 0.3 });
  [[52, 50], [35, 43], [17, 41], [0, 34], [-12, 27], [30, 24]].forEach(([x, z], i) => { const o = litter(i); o.position.set(x, 0, z); extra.add(o); bits.push(o); });
  const moor = buoy('#ff8a1f'); moor.position.set(3, 0, 8.5); extra.add(moor); for (let i = 0; i < 9; i++) { const a = -2.7 + i * 0.68, b = buoy('#f3f6f7'); b.scale.setScalar(0.6); b.position.set(REEF.x + Math.sin(a) * 14, 0, REEF.z - Math.cos(a) * 14); if (b.position.distanceTo(moor.position) > 5) extra.add(b); }
  const view = new Vector3(POLE.x - 6, 0, -112), berth = BERTH.clone();
  // the free place at the jetty: a painted outline on the water
  const spot = new Mesh(new PlaneGeometry(3.2, 8), new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, map: paint(128, 320, (g) => { g.strokeStyle = '#ffe08a'; g.lineWidth = 9; g.setLineDash([26, 14]); g.strokeRect(8, 8, 112, 304); g.fillStyle = 'rgba(255,224,138,.14)'; g.fillRect(8, 8, 112, 304); }) })); spot.rotation.x = -Math.PI / 2; spot.renderOrder = 3; scene.add(spot); spot.visible = false;
  const rope = new Line(new BufferGeometry(), new LineBasicMaterial({ color: '#efe2bd' })); rope.geometry.setAttribute('position', new BufferAttribute(new Float32Array(36), 3)); rope.frustumCulled = false; rope.visible = false; scene.add(rope);

  let step = 'litter', since = 0, speed = 0, turn = 0, gas = false, side = 0, back = false, got = 0, hits = 0, warned = -9, over = false, ring = 0, jet = 0, slowSaid = false;
  const key = (on) => (e) => { const k = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' }[e.code]; if (!k || e.target.closest?.('input,select,textarea')) return; e.preventDefault(); on ? keys.add(k) : keys.delete(k); };
  const down = key(true), up = key(false); addEventListener('keydown', down); addEventListener('keyup', up);
  const near = (o, d) => Math.hypot(boat.position.x - o.x, boat.position.z - o.z) < d, stopped = () => ['moored', 'flag', 'docked'].includes(step), lined = () => Math.abs(Math.sin(boat.rotation.y)) < 0.42;
  const label = { litter: t('المخلفات', 'Litter'), buoy: t('العوّامة', 'Buoy'), pole: t('السارية', 'Flagpole'), berth: t('الرصيف', 'Jetty') };
  const goals = () => { const order = ['litter', 'buoy', 'pole', 'berth'], now = order.indexOf({ moored: 'buoy', flag: 'pole', docked: 'berth' }[step] ?? step); hud.list([[t(`اجمع المخلفات (${Math.min(got, need)}/${need})`, `Collect litter (${Math.min(got, need)}/${need})`), now > 0], [t('اربط بالعوّامة فوق المرجان', 'Tie to the buoy above the reef'), now > 1], [t('اقترب من السارية', 'Sail up to the flagpole'), now > 2], [t('صُفّ القارب على الرصيف', 'Park at the jetty'), step === 'docked']]); const done = Math.max(0, now) + (step === 'docked' ? 1 : 0); hud.progress(t(`${done} من 4`, `${done} of 4`)); };
  const go = (s, text) => { step = s; since = 0; hud.say(text); goals(); };
  function press() {
    if (over || stopped()) return;
    if (step === 'buoy' && near(moor.position, 5.4)) { world.showReef = true; world.sound.good(); go('moored', t('ربطنا بالعوّامة. والآن انظر تحت القارب...', 'Tied to the buoy. Now look under the boat...')); }
    else if (step === 'berth' && near(berth, 2.6)) { if (speed > 1.6) hud.say(t('خفّف أولاً، ثم اربط الحبل.', 'Slow down first, then tie up.')); else if (!lined()) hud.say(t('اجعل القارب موازياً للرصيف.', 'Turn the boat to lie along the jetty.')); else { world.sound.good(); rope.visible = true; spot.visible = false; go('docked', t('صفّة ممتازة! الحبل مربوط.', 'Perfect parking! The rope is tied.')); setTimeout(finish, 3600); } }
    else hud.say(step === 'litter' ? t('مرّ بالقارب فوق كل قطعة لترفعها.', 'Pass over each piece to lift it out.') : step === 'pole' ? t('اتجه نحو السارية.', 'Head for the flagpole.') : t('اقترب أكثر قبل أن تربط.', 'Come closer before you tie up.'));
  }
  function finish() { if (over) return; over = true; hud.finish({ title: t('وصلت بأمان يا قبطان', 'Safely in, captain'), text: hits ? t(`جمعت ${got} قطع من البحر، لكن القارب دخل فوق الشعاب الضحلة ${hits} مرات. القبطان المحلي يعرف الممرات الآمنة.`, `You took ${got} pieces out of the sea, but crossed the shallow reef ${hits} times. A local captain knows the safe channels.`) : t(`جمعت ${got} قطع من البحر، وربطت بعوّامة بدل المرساة، ولم يلمس قاربك المرجان.`, `You took ${got} pieces out of the sea, used a buoy instead of an anchor, and your boat never touched the coral.`) }); }
  function hold(now) { // keep off the reef, the quay, the beach and the jetty
    const p = boat.position, d = Math.hypot(p.x - REEF.x, p.z - REEF.z), say = (text) => { if (now - warned > 5) { warned = now; world.sound.bad(); navigator.vibrate?.(150); hud.say(text, 'warn'); return true; } return false; };
    if (d < 13) { const k = 13 / d; p.x = REEF.x + (p.x - REEF.x) * k; p.z = REEF.z + (p.z - REEF.z) * k; speed *= 0.9; if (say(t('ابتعد! المرجان هنا قريب من السطح، والمروحة تكسره.', 'Steer away! The coral is close to the surface here, and a propeller breaks it.'))) hits++; }
    const edge = p.x < QUAY.x0 ? shoreZ(p.x) + 8 : QUAY.z + 3.6; if (p.z < edge) { p.z = edge; speed *= 0.6; say(t('وصلت إلى الشاطئ. ارجع قليلاً.', 'You reached the shore. Back up a little.')); }
    const lx = p.x - JETTY.x, half = 2.95; if (p.z < JETTY.tip + 2.6 && Math.abs(lx) < half) { p.x = JETTY.x + Math.sign(lx || -1) * half; if (Math.abs(speed) > 1.8) { say(t('على مهلك! صدمت الرصيف.', 'Easy! You bumped the jetty.')); } speed *= 0.8; }
    if (Math.hypot(p.x - 10, p.z + 30) > 150) { boat.rotation.y += 0.02; if (now - warned > 5) { warned = now; hud.say(t('ارجع نحو الخليج.', 'Turn back towards the bay.')); } }
  }

  world.onTick = (dt, now) => {
    since += dt; const free = !stopped() && !hud.busy() && !over, drive = free && (gas || keys.has('f')), astern = free && (back || keys.has('b')), steer = free ? side || (keys.has('l') ? 1 : 0) - (keys.has('r') ? 1 : 0) : 0, p = boat.position, slow = p.z < -96 ? 3.6 : 10.5;
    if (p.z < -96 && !slowSaid && free) { slowSaid = true; hud.say(t('خفّفنا السرعة: هنا سبّاحون وقوارب، والموج يؤذي الشاطئ.', 'Slowing down: swimmers and boats here, and wake harms the shore.')); }
    const want = drive ? slow : astern ? -1.6 : 0; speed += (want - speed) * Math.min(1, dt * (drive ? 0.55 : astern ? 1.1 : 0.42)); turn += (steer * Math.min(1, Math.abs(speed) / 2.2 + 0.12) * (speed < -0.2 ? -0.6 : 0.8) - turn) * Math.min(1, dt * 2.4);
    if (step === 'moored') { speed *= 1 - dt * 2; p.x += (moor.position.x + 2 - p.x) * dt * 0.6; p.z += (moor.position.z + 3 - p.z) * dt * 0.6; } if (step === 'flag') speed *= 1 - dt * 1.6;
    if (step === 'docked') { speed *= 1 - dt * 3; p.x += (JETTY.x - 2.9 - p.x) * dt * 1.2; p.z += (berth.z - p.z) * dt * 0.8; const to = Math.cos(boat.rotation.y) > 0 ? Math.round(boat.rotation.y / 6.2832) * 6.2832 : Math.PI + Math.round((boat.rotation.y - Math.PI) / 6.2832) * 6.2832; boat.rotation.y += (to - boat.rotation.y) * dt * 1.4; turn = 0; }
    boat.rotation.y += turn * dt; const s = Math.sin(boat.rotation.y), c = Math.cos(boat.rotation.y); p.x -= s * speed * dt; p.z -= c * speed * dt; hold(now);
    const run = Math.max(0, speed) / 10.5; float(boat, height, now, dt, { heel: turn * 0.26 * run, trim: run * 0.075 + (drive && speed < 5 ? 0.03 : 0), sink: 0.02 - run * 0.10 }); world.wind = run * 2; world.sound.engine(step === 'docked' ? -1 : run);
    crew.tick(now, { turn, lean: run, look: Math.sin(now * 0.33) * 0.5, wave: step === 'docked' || (step === 'pole' && near(view, 34)) ? 1 : 0 });
    extra.children.forEach((o, i) => { if (!o.visible) return; o.position.y = height(o.position.x, o.position.z, now); o.rotation.z = Math.sin(now * 1.3 + i) * 0.18; });

    // the water answers the boat: trail, sheets of spray at the bow, churn at the propeller
    v.set(p.x + s * 3.35, 0, p.z + c * 3.35); world.wake.tick(dt, now, v, s, c, Math.max(0, speed)); jet += dt * Math.max(0, speed - 2.5) * 9;
    for (; jet > 1; jet--) { const q = Math.random() < 0.5 ? 1 : -1, f = 1.5 + Math.random() * 1.1, x = p.x - s * f + c * q * 0.8, z = p.z - c * f - s * q * 0.8, k = (0.7 + Math.random()) * (0.4 + run); world.spray(x, height(x, z, now) + 0.1, z, c * q * 2.1 * k - s * speed * 0.55, 1.5 * k + Math.random() * 0.8, -s * q * 2.1 * k - c * speed * 0.55, 0.45 + Math.random() * 0.3); if (Math.random() < 0.35 && drive) world.spray(v.x + (Math.random() - 0.5) * 0.5, height(v.x, v.z, now) + 0.05, v.z + (Math.random() - 0.5) * 0.5, s * 1.6 + (Math.random() - 0.5), 1.2 + Math.random() * run * 1.5, c * 1.6 + (Math.random() - 0.5), 0.4); }
    ring += dt * (0.4 + Math.abs(speed) * 0.25); if (ring > 1.4 && Math.abs(speed) < 2) { ring = 0; world.ring(p.x, p.z, 1.5); }

    for (const o of bits) if (o.visible && near(o.position, 2.9)) { o.visible = false; got++; goals(); world.sound.good(); world.ring(o.position.x, o.position.z, 1); hud.toast(t('قطعة أقل في البحر', 'One less in the sea')); if (got === need && step === 'litter') go('buoy', t('أحسنت! والآن اربط بالعوّامة البرتقالية لنرى المرجان من فوق.', 'Well done! Now tie to the orange buoy to see the coral from above.')); }
    if (step === 'moored' && since > 6.5 && !hud.busy()) { world.showReef = false; hud.card(t('لماذا عوّامة وليس مرساة؟', 'Why a buoy and not an anchor?'), t('المرساة تسقط على المرجان وتجرّ سلسلتها فوقه. ما ينكسر في ثانية يحتاج سنوات لينمو من جديد. لذلك نربط بعوّامات ثابتة.', 'An anchor lands on the coral and drags its chain across it. What breaks in a second needs years to grow back. So we tie to fixed buoys.'), [[t('فهمت، إلى السارية', 'Got it, on to the flagpole'), () => go('pole', t('اتجه نحو علم الثورة العربية الكبرى.', 'Head for the flag of the Great Arab Revolt.')), 1]]); since = -999; }
    if (step === 'pole' && near(view, 15)) go('flag', t('ارفع نظرك إلى الأعلى...', 'Look up...'));
    if (step === 'flag' && since > 5.2) { since = -999; hud.card(t('سارية العقبة', 'The Aqaba flagpole'), t('ارتفاعها 130 متراً، ويرفرف عليها علم الثورة العربية الكبرى بعرض 60 متراً، تخليداً لمعركة العقبة عام 1917. تُرى من أربع دول.', 'It stands 130 metres tall and flies the flag of the Arab Revolt, 60 metres wide, in memory of the Battle of Aqaba in 1917. It can be seen from four countries.'), [[t('والآن صُفّ القارب', 'Now park the boat'), () => { spot.visible = true; go('berth', t('المكان المخطط بالأصفر على يمين الساحة. ادخله ببطء، موازياً للرصيف.', 'Your place is outlined in yellow, right of the square. Enter slowly, in line with the jetty.')); }, 1]]); }
    if (spot.visible) spot.position.set(berth.x, height(berth.x, berth.z, now) + 0.12, berth.z);
    if (rope.visible) { const P = rope.geometry.attributes.position, a = v.set(0, 0.8, -2.9).applyMatrix4(boat.matrixWorld).clone(), b = new Vector3(JETTY.x - 1.45, 1.5, Math.round((a.z - JETTY.tip + 1.5) / 3.6) * 3.6 + JETTY.tip - 1.5); for (let i = 0; i < 12; i++) { const k = i / 11; P.setXYZ(i, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * 0.18, a.z + (b.z - a.z) * k); } P.needsUpdate = true; }

    if (free) {
      const target = { litter: bits.filter((o) => o.visible).map((o) => o.position).sort((a, b) => a.distanceTo(p) - b.distanceTo(p))[0], buoy: moor.position, pole: view, berth }[step];
      const ready = (step === 'buoy' && near(moor.position, 5.4)) || (step === 'berth' && near(berth, 2.6)); hud.main(step === 'berth' ? t('اربط الحبل', 'Tie the rope') : t('اربط', 'Tie up'), ready ? 'hot' : 'idle');
      if (target) { const a = Math.atan2(p.x - target.x, p.z - target.z) - boat.rotation.y; hud.compass(-(MathUtils.euclideanModulo(a + Math.PI, 2 * Math.PI) - Math.PI), `${label[step]} · ${Math.round(Math.hypot(p.x - target.x, p.z - target.z))} ${t('م', 'm')}`); }
    } else { hud.compass(null); if (stopped()) hud.main('', 'gone'); }

    // camera: behind the stern; under the hull at the buoy; tilting up at the flagpole; from the jetty at the end
    const tall = camera.aspect < 1 ? 1.35 : 1, a = boat.rotation.y + look.yaw; if (!look.held) look.yaw *= 1 - dt * 0.7; let ease = 3.4;
    if (step === 'moored' && since > 1.6) { eye.set(2.6, -3.3, 1.5); aim.set(0, -5.2, -9); ease = 1.1; }
    else if (step === 'flag') { const k = MathUtils.smoothstep(since < 0 ? 9 : since, 0.4, 4.4); eye.set(p.x + 5.5, 1.7, p.z + 9 * tall); aim.set(POLE.x + 8 * k, 6 + 74 * k, POLE.z); ease = 1.5; }
    else if (step === 'docked') { eye.set(JETTY.x - 11, 3.1, berth.z + 9.5); aim.set(p.x + 1, 1.3, p.z - 1); ease = 1.4; }
    else { eye.set(p.x + Math.sin(a) * 8.4 * tall, 3.0 + run * 0.4 + look.pitch * -4, p.z + Math.cos(a) * 8.4 * tall); aim.set(p.x - s * 3.4, 0.95, p.z - c * 3.4); }
    if (camera.position.y < -1 && step !== 'moored') camera.position.copy(eye);
    camera.position.lerp(eye, 1 - Math.exp(-dt * ease)); if (step !== 'moored') camera.position.y = Math.max(camera.position.y, height(camera.position.x, camera.position.z, now) + 0.7);
    goal.lerp(aim, 1 - Math.exp(-dt * (ease + 1.5))); camera.lookAt(goal);
  };
  const goal = new Vector3(66, 1, 54); camera.position.set(84, 3, 55); goals(); hud.main(t('اربط', 'Tie up'), 'idle'); hud.say(t('قُد القارب نحو القطع العائمة وارفعها من الماء.', 'Steer to the floating pieces and lift them out of the water.'));
  hud.pads([[t('يسار', 'Left'), (on) => { side = on ? 1 : 0; }, 'left'], [t('انطلق', 'Go'), (on) => { gas = on; }, 'go'], [t('يمين', 'Right'), (on) => { side = on ? -1 : 0; }, 'right'], [t('للخلف', 'Back'), (on) => { back = on; }, 'back']]);
  return { press, release() {}, debug: { get step() { return step; }, get got() { return got; }, put(where) { const [x, z, yaw] = { litter: [0, 34, 0], buoy: [5, 12, 0], pole: [view.x, view.z + 2, 0], berth: [berth.x, berth.z, 0] }[where]; if (where === 'litter') bits.filter((o) => o.visible).slice(0, need - got).forEach((o) => o.position.set(x, 0, z)); boat.position.set(x, 0, z); boat.rotation.y = yaw; speed = 0; }, run(n, y) { speed = n; if (y !== undefined) boat.rotation.y = y; gas = true; } }, stop() { over = true; look.off(); removeEventListener('keydown', down); removeEventListener('keyup', up); boat.userData.driven = false; } };
}
