import { BufferAttribute, BufferGeometry, DoubleSide, Group, Line, LineBasicMaterial, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { dragLook, height, uniforms } from './world.js';
import { float, FLOOR } from './boat.js';
import { dance, makeCrew, walk } from './people.js';
import { BERTH, JETTY, POLE, QUAY } from './shore.js';
import { shoreZ } from './water.js';
import { paint } from './textures.js';
import { litter } from './cruise.js';
import { makeAngler } from './fishing.js';
import { makeBasket, makeMarket, SPOTS, WALK } from './market.js';
import { makeUi } from './game-ui.js';
import { SPECIES } from './fish.js';
import { closed, WHERE } from '../lib/game-data.js';
import { keep, load } from '../lib/save.js';
import { t } from '../lib/core.js';

// Where the schools are in the bay (metres, as the scene is drawn).
export const GROUNDS = { sand: { x: -95, z: -95 }, edge: { x: 140, z: 0 }, open: { x: 20, z: 60 } };
const ARRIVE = { sand: [-78, -84, 1.2], edge: [122, 8, -1.2], open: [28, 42, 0.4], port: [70, -84, 0.35] };

function gulls() { // three gulls over a school show where the fish are
  const g = new Group(), mat = new MeshBasicMaterial({ color: '#f4f6f7', side: DoubleSide }); g.userData.birds = [0, 1, 2].map((i) => {
    const b = new Group(); b.userData.k = i * 2.1; for (const s of [-1, 1]) { const w = new BufferGeometry(); w.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -0.16, 0, 0, 0.16, s * 0.6, 0.04, -0.02, s * 1.15, 0, 0.16]), 3)); w.setIndex([0, 1, 2, 1, 3, 2]); const m = new Mesh(w, mat); m.userData.s = s; b.add(m); } g.add(b); return b; });
  g.userData.tick = (now) => { for (const b of g.userData.birds) { const a = now * 0.5 + b.userData.k; b.position.set(Math.cos(a) * (4 + b.userData.k), 5.5 + Math.sin(now * 0.7 + b.userData.k * 3) * 1.1, Math.sin(a) * (4 + b.userData.k)); b.rotation.y = -a + Math.PI; for (const w of b.children) w.rotation.z = w.userData.s * (0.15 + Math.sin(now * 6 + b.userData.k) * 0.42); } }; return g;
}

// The Aqaba fisher: an open game. Sail, fish, sort the catch, park, walk to the market, talk, sell, and come back.
export async function game(world, hud) {
  const { camera, boat, scene } = world, save = load(), keys = new Set(), aim = new Vector3(), eye = new Vector3(), v = new Vector3(), goal = new Vector3(), [crew, market] = await Promise.all([makeCrew(boat, FLOOR), makeMarket()]), man = crew.guest;
  uniforms.uReef.value = 0; uniforms.uChop.value = 0.85; world.reef.visible = false; world.shoals.forEach((s) => { s.mesh.visible = false; }); world.turtle.visible = false; camera.rotation.order = 'YXZ'; boat.userData.driven = true; scene.add(market);
  const basket = makeBasket(1); basket.position.set(-0.42, FLOOR, -0.55); boat.add(basket);
  const birds = Object.values(GROUNDS).map((s) => { const g = gulls(); g.position.set(s.x, 0, s.z); scene.add(g); return g; });
  const spot = new Mesh(new PlaneGeometry(3.2, 8), new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, map: paint(128, 320, (g) => { g.strokeStyle = '#ffe08a'; g.lineWidth = 9; g.setLineDash([26, 14]); g.strokeRect(8, 8, 112, 304); g.fillStyle = 'rgba(255,224,138,.14)'; g.fillRect(8, 8, 112, 304); }) })); spot.rotation.x = -Math.PI / 2; spot.renderOrder = 3; scene.add(spot);
  const rope = new Line(new BufferGeometry(), new LineBasicMaterial({ color: '#efe2bd' })); rope.geometry.setAttribute('position', new BufferAttribute(new Float32Array(36), 3)); rope.frustumCulled = false; rope.visible = false; scene.add(rope);
  let mode = 'sail', since = 0, speed = 0, turn = 0, gas = false, back = false, side = 0, warned = -9, over = false, jet = 0, ring = 0, idle = 0, dancing = 0, phase = 0, pace = 0, facing = 0, near = '', talking = '', look = null, bits = [], drawn = 0, slowSaid = false, start = 0;

  // ---------- saved game
  const store = (say) => { const won = keep(save); basket.userData.fill(save.basket); ui.refresh(); if (say) hud.toast(say); for (const m of won) { world.sound.good(); hud.toast(t(`أنجزت مهمة: ${m.text[0]}`, `Mission done: ${m.text[1]}`)); } };
  const where = () => { const p = boat.position; return p.z > -20 ? (p.x > 85 ? 'edge' : 'open') : p.x > 85 ? 'edge' : 'sand'; }, school = () => Math.min(...Object.values(GROUNDS).map((s) => Math.hypot(boat.position.x - s.x, boat.position.z - s.z)));
  const tooClose = () => boat.position.z < -112 && boat.position.x > -62;
  const angler = makeAngler(world, hud, { boat, man, save, where, near: () => MathUtils.clamp(1.4 - school() / 28, 0, 1),
    onSeen(f) { save.stats.caught++; const o = save.fish[f.key] ??= { n: 0, best: 0 }; o.n++; o.best = Math.max(o.best, f.cm); if (o.n === 1) hud.toast(t(`نوع جديد في دفترك: ${SPECIES[f.key].ar}`, `New in your book: ${SPECIES[f.key].en}`)); store(); },
    onKeep(f) { save.basket.push({ key: f.key, cm: f.cm }); store(t('في السلة. نأخذ حاجتنا فقط.', 'In the basket. We take only what we need.')); },
    onFree(f, why) { save.stats.freed++; save.sea += why === 'full' ? 1 : 3; store(t('أحسنت! عادت إلى البحر.', 'Well done! Back in the sea.')); },
    onLitter() { save.stats.litter++; save.sea += 2; store(t('قطعة أقل في البحر', 'One less in the sea')); } });
  const scatter = () => { for (const o of bits) scene.remove(o); bits = [[-20, -60], [48, -30], [-55, 10], [95, 45], [-120, -50], [10, 105], [70, -70], [150, -45]].map(([x, z], i) => { const o = litter(i); o.position.set(x + (Math.random() - 0.5) * 24, 0, z + (Math.random() - 0.5) * 24); scene.add(o); return o; }); };

  // ---------- modes
  const relook = (opt) => { look?.off(); look = opt ? dragLook(world.renderer.domElement, opt) : null; };
  const drive = () => hud.pads([[t('يسار', 'Left'), (on) => { side = on ? 1 : 0; }, 'left'], [t('انطلق', 'Go'), (on) => { gas = on; }, 'go'], [t('يمين', 'Right'), (on) => { side = on ? -1 : 0; }, 'right'], [t('للخلف', 'Back'), (on) => { back = on; }, 'back']]);
  const seated = () => { man.root.removeFromParent(); boat.add(man.root); man.root.position.set(-0.3, FLOOR, 0.5); man.root.rotation.set(0, 0, 0); };
  function enter(next, say = '') { // every change of mode goes through here
    if (mode === 'fish') angler.close(); gas = back = false; side = 0; mode = next; since = idle = 0; near = ''; hud.compass(null); hud.meter(null); hud.el.dataset.mode = next;
    if (next === 'sail') { seated(); relook({ limitYaw: 2.8, up: 0.25, down: 0.3 }); drive(); rope.visible = false; }
    if (next === 'fish') { relook(null); hud.pads([[t('عُد إلى القيادة', 'Back to driving'), (on) => { if (!on && mode === 'fish' && !hud.busy()) enter('sail'); }, 'wide']]); angler.open(); start = 0; }
    if (next === 'walk') { relook({ limitYaw: 3.1, up: 0.3, down: 0.3 }); drive(); }
    hud.say(say); ui.refresh();
  }
  function dock() {
    world.sound.good(); mode = 'tied'; since = 0; speed = 0; rope.visible = true; hud.pads([]); hud.main('', 'gone'); hud.compass(null); hud.say(t('ربطنا الحبل. تفضّل إلى السوق.', 'The rope is tied. Off to the market.')); save.stats.docked++; store();
  }
  function ashore() { man.root.removeFromParent(); scene.add(man.root); man.root.position.set(JETTY.x - 0.5, 1.23, BERTH.z); facing = 0; man.root.rotation.y = 0; enter('walk', t('امشِ على الرصيف إلى السوق أمامك.', 'Walk along the jetty to the market ahead.')); }
  function aboard() {
    save.day++; scatter(); enter('sail'); store(); boat.position.x -= 1.4; hud.say(closed(save.day) ? t('اليوم موسم التكاثر: المسموح التونة المهاجرة فقط.', 'It is spawning season: only migrating tuna may be kept.') : t('يوم جديد. إلى أين يا ريّس؟', 'A new day. Where to, captain?'));
  }
  function talk(who) { talking = who; hud.pads([]); hud.main('', 'gone'); hud.compass(null); hud.say(''); ui.talk(who, () => { talking = ''; drive(); }); }
  function party(on) { if (on === (dancing > 0)) return; if (on && (mode === 'fish' || (mode !== 'sail' && mode !== 'walk'))) { hud.toast(t('اترك الصنارة أولاً، ثم ارقص.', 'Put the rod down first, then dance.')); return; } dancing = on ? 0.01 : 0; hud.compass(null); if (on) { save.stats.danced++; store(); if (mode === 'sail') { man.root.position.set(0, FLOOR, -0.35); hud.say(t('الكل يرقص على «أبو الليل»!', 'Everybody dances on Abu Al-Layl!')); } } else if (mode === 'sail') { man.root.position.set(-0.3, FLOOR, 0.5); man.root.rotation.y = 0; crew.captain.root.position.set(0.47, FLOOR, 2.16); hud.say(''); } }
  function travel(to) {
    if (to === 'dive') { hud.go('dive'); return; } if (mode === 'walk') { hud.toast(t('ارجع إلى القارب أولاً.', 'Go back to the boat first.')); return; }
    party(false); const [x, z, y] = ARRIVE[to]; enter('sail', to === 'port' ? t('صُفّ القارب في المكان المخطط بالأصفر.', 'Park the boat in the yellow outline.') : t(`وصلنا: ${WHERE[to][0]}. الطيور تدلّك على السمك.`, `Here we are: ${WHERE[to][1].toLowerCase()}. The gulls show you the fish.`)); boat.position.set(x, 0, z); boat.rotation.y = y; speed = turn = 0; camera.position.set(x + Math.sin(y) * 9, 4, z + Math.cos(y) * 9);
  }
  const ui = makeUi({ world, hud, save, store, travel, party, isDancing: () => dancing > 0, state: () => ({ mode, x: mode === 'walk' ? man.root.position.x : boat.position.x, z: mode === 'walk' ? man.root.position.z : boat.position.z, turn: mode === 'walk' ? facing : boat.rotation.y, bits: bits.filter((o) => o.visible).map((o) => o.position) }) });

  const atBerth = () => Math.hypot(boat.position.x - BERTH.x, boat.position.z - BERTH.z) < 3.4, lined = () => Math.abs(Math.sin(boat.rotation.y)) < 0.45;
  function press() {
    if (over || hud.busy()) return; if (dancing) { party(false); return; }
    if (mode === 'fish') { start = 1; angler.press(); return; }
    if (mode === 'walk') { if (near === 'boat') aboard(); else if (near) talk(near); return; }
    if (mode !== 'sail') return;
    if (atBerth()) { if (Math.abs(speed) > 1.9) hud.say(t('خفّف أولاً، ثم اربط الحبل.', 'Slow down first, then tie up.')); else if (!lined()) hud.say(t('اجعل القارب موازياً للرصيف.', 'Turn the boat to lie along the jetty.')); else dock(); return; }
    if (tooClose()) { hud.say(t('هنا سبّاحون وقوارب. ابتعد قليلاً لترمي الصنارة.', 'Swimmers and boats here. Move away a little before you cast.'), 'warn'); return; }
    if (Math.abs(speed) > 2.5) { hud.say(t('خفّف السرعة أولاً.', 'Slow down first.')); return; } enter('fish');
  }
  const release = () => { if (mode === 'fish' && start) angler.release(); };
  const key = (on) => (e) => { const k = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' }[e.code]; if (!k || e.target.closest?.('input,select,textarea,.leaflet-container')) return; e.preventDefault(); on ? keys.add(k) : keys.delete(k); }, down = key(true), up = key(false); addEventListener('keydown', down); addEventListener('keyup', up);

  function bounds(now) {
    const p = boat.position, say = (text) => { if (now - warned > 5) { warned = now; hud.say(text, 'warn'); } };
    const edge = p.x < QUAY.x0 ? shoreZ(p.x) + 8 : QUAY.z + 3.6; if (p.z < edge) { p.z = edge; speed *= 0.6; say(t('وصلت إلى الشاطئ. ارجع قليلاً.', 'You reached the shore. Back up a little.')); }
    const lx = p.x - JETTY.x; if (p.z < JETTY.tip + 2.6 && Math.abs(lx) < 2.95) { p.x = JETTY.x + Math.sign(lx || -1) * 2.95; if (Math.abs(speed) > 1.8) say(t('على مهلك! صدمت الرصيف.', 'Easy! You bumped the jetty.')); speed *= 0.8; }
    if (Math.hypot(p.x - 20, p.z + 20) > 200) { boat.rotation.y += 0.02; say(t('ارجع نحو الخليج، أو افتح الخريطة لتنتقل.', 'Turn back towards the bay, or open the map to travel.')); }
  }
  function sail(dt, now) {
    const free = mode === 'sail' && !hud.busy() && !dancing, go = free && (gas || keys.has('f')), astern = free && (back || keys.has('b')), steer = free ? side || (keys.has('l') ? 1 : 0) - (keys.has('r') ? 1 : 0) : 0, p = boat.position, top = p.z < -100 ? 4 : 11.5;
    if (p.z < -100 && !slowSaid && go) { slowSaid = true; hud.say(t('خفّفنا السرعة قرب الشاطئ: هنا سبّاحون.', 'Slowing down near the shore: swimmers.')); }
    speed += ((go ? top : astern ? -1.6 : 0) - speed) * Math.min(1, dt * (go ? 0.6 : astern ? 1.1 : 0.5)); turn += (steer * Math.min(1, Math.abs(speed) / 2.2 + 0.12) * (speed < -0.2 ? -0.6 : 0.8) - turn) * Math.min(1, dt * 2.4);
    if (rope.visible) { speed = turn = 0; p.x += (JETTY.x - 2.9 - p.x) * Math.min(1, dt * 1.6); p.z += (BERTH.z - p.z) * Math.min(1, dt); const to = Math.round(boat.rotation.y / Math.PI) * Math.PI; boat.rotation.y += (to - boat.rotation.y) * Math.min(1, dt * 1.8); }
    boat.rotation.y += turn * dt; const s = Math.sin(boat.rotation.y), c = Math.cos(boat.rotation.y); p.x -= s * speed * dt; p.z -= c * speed * dt; if (!rope.visible) bounds(now);
    const run = Math.max(0, speed) / 11.5; float(boat, height, now, dt, { heel: turn * 0.26 * run + (dancing ? Math.sin(now * 2.8) * 0.02 : 0), trim: run * 0.075 + (go && speed < 5 ? 0.03 : 0), sink: 0.02 - run * 0.1 }); world.wind = run * 2; world.sound.engine(mode === 'sail' && !dancing ? run : -1);
    v.set(p.x + s * 3.35, 0, p.z + c * 3.35); world.wake.tick(dt, now, v, s, c, Math.max(0, speed)); jet += dt * Math.max(0, speed - 2.5) * 8;
    for (; jet > 1; jet--) { const q = Math.random() < 0.5 ? 1 : -1, f = 1.5 + Math.random() * 1.1, x = p.x - s * f + c * q * 0.8, z = p.z - c * f - s * q * 0.8, k = (0.7 + Math.random()) * (0.4 + run); world.spray(x, height(x, z, now) + 0.1, z, c * q * 2.1 * k - s * speed * 0.55, 1.5 * k + Math.random() * 0.8, -s * q * 2.1 * k - c * speed * 0.55, 0.45 + Math.random() * 0.3); }
    ring += dt * 0.5; if (ring > 1.4 && Math.abs(speed) < 2) { ring = 0; world.ring(p.x, p.z, 1.5); }
    return { go, astern, steer, run, free };
  }
  function stroll(dt, now) {
    const free = !hud.busy() && !dancing, p = man.root.position, turnBy = free ? side || (keys.has('l') ? 1 : 0) - (keys.has('r') ? 1 : 0) : 0, want = free ? (gas || keys.has('f') ? 2.5 : 0) - (back || keys.has('b') ? 1.1 : 0) : 0; facing += turnBy * dt * 1.9; pace += (want - pace) * Math.min(1, dt * 7);
    const s = Math.sin(facing), c = Math.cos(facing); p.x -= s * pace * dt; p.z -= c * pace * dt; phase += pace * dt * 2.35;
    if (p.z > WALK.front) { p.x = MathUtils.clamp(p.x, JETTY.x - 1.35, JETTY.x + 1.35); p.z = Math.min(p.z, JETTY.tip - 0.4); } else { p.x = MathUtils.clamp(p.x, WALK.x0, WALK.x1); p.z = Math.max(p.z, WALK.back); if (Math.abs(p.x - JETTY.x) > 1.35) p.z = Math.min(p.z, WALK.front - 0.02); }
    p.y += ((p.z > WALK.front + 0.35 ? 1.23 : QUAY.top) - p.y) * Math.min(1, dt * 9); man.root.rotation.y = facing;
    if (dancing) dance(man, now); else walk(man, phase, Math.min(1, Math.abs(pace) / 2.3), now);
    near = Math.hypot(p.x - JETTY.x, p.z - BERTH.z) < 2.6 && since > 1.5 ? 'boat' : Object.keys(SPOTS).find((n) => Math.abs(p.x - SPOTS[n].x) < 2.6 && p.z < -153) ?? '';
    if (talking) { const to = Math.atan2(p.x - SPOTS[talking].x, p.z - SPOTS[talking].z); facing += Math.atan2(Math.sin(to - facing), Math.cos(to - facing)) * Math.min(1, dt * 5); }
    else if (!dancing) { const who = near && near !== 'boat'; hud.main(near === 'boat' ? t('ارجع إلى القارب', 'Board the boat') : who ? t(`احكِ مع ${ui.nameOf(near)}`, `Talk to ${ui.nameOf(near)}`) : t('امشِ نحو السوق', 'Walk to the market'), near ? 'hot' : 'idle'); }
  }

  world.onTick = (dt, now) => {
    since += dt; if (over) return; const m = sail(dt, now), p = boat.position, music = ui.music(), tall = camera.aspect < 1 ? 1.35 : 1;
    crew.tick(now, { turn, lean: m.run, look: Math.sin(now * 0.33) * 0.5, wave: 0, alone: mode === 'fish' || mode === 'walk' || dancing > 0, music: music && Math.abs(speed) < 1 });
    if (dancing) { dancing += dt; hud.compass(null); hud.main(t('كفاية رقص', 'Stop dancing'), ''); if (mode === 'sail') { crew.captain.root.position.set(0.05, FLOOR, 1.35); dance(crew.captain, now + 1.1); dance(man, now); man.root.rotation.y = Math.sin(now * 0.4) * 0.7; } }
    for (const [i, o] of bits.entries()) if (o.visible) { o.position.y = height(o.position.x, o.position.z, now); o.rotation.z = Math.sin(now * 1.3 + i) * 0.18; if (mode === 'sail' && Math.hypot(o.position.x - p.x, o.position.z - p.z) < 3.1) { o.visible = false; save.stats.litter++; save.sea += 2; world.sound.good(); store(t('قطعة أقل في البحر', 'One less in the sea')); } }
    for (const b of birds) if (Math.hypot(b.position.x - camera.position.x, b.position.z - camera.position.z) < 160) b.userData.tick(now);
    spot.visible = mode === 'sail'; spot.position.set(BERTH.x, height(BERTH.x, BERTH.z, now) + 0.12, BERTH.z); const seen = mode === 'walk' || mode === 'tied' || p.z < -60; market.visible = seen; if (seen) market.userData.tick(now, { talking, music, near: near === 'boat' ? '' : near });
    if (rope.visible) { const P = rope.geometry.attributes.position, a = v.set(0, 0.8, Math.cos(boat.rotation.y) > 0 ? -2.9 : 2.9).applyMatrix4(boat.matrixWorld).clone(), b = new Vector3(JETTY.x - 1.45, 1.5, Math.round((a.z - JETTY.tip + 1.5) / 3.6) * 3.6 + JETTY.tip - 1.5); for (let i = 0; i < 12; i++) { const k = i / 11; P.setXYZ(i, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * 0.18, a.z + (b.z - a.z) * k); } P.needsUpdate = true; }
    if (mode === 'tied' && since > 2.2) ashore();
    if (mode === 'fish') angler.tick(dt, now); if (mode === 'walk') stroll(dt, now);
    if ((drawn += dt) > 0.12) { drawn = 0; ui.radar(); }

    if (mode === 'sail' && !dancing) {
      idle = m.go || m.astern || m.steer ? 0 : idle + dt; if (music && idle > 7 && Math.abs(speed) < 0.6 && !hud.busy()) { idle = -20; party(true); }
      const berth = atBerth(), d = school(); hud.main(berth ? t('صُفّ واربط الحبل', 'Park and tie up') : t('ارمِ الصنارة', 'Cast a line'), berth ? 'hot' : tooClose() || Math.abs(speed) > 2.5 ? 'idle' : d < 24 ? 'hot' : '');
      const full = save.basket.length && (save.basket.length >= ui.room() || p.z < -60), to = full ? BERTH : Object.values(GROUNDS).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0], far = Math.hypot(p.x - to.x, p.z - to.z);
      if (far > 8) { const a = Math.atan2(p.x - to.x, p.z - to.z) - boat.rotation.y; hud.compass(-(MathUtils.euclideanModulo(a + Math.PI, 2 * Math.PI) - Math.PI), `${full ? t('المرسى', 'Jetty') : t('سمك', 'Fish')} · ${Math.round(far)} ${t('م', 'm')}`); } else hud.compass(null);
    }
    // ---------- camera
    if (mode === 'fish') { goal.copy(p); return; }
    if (!look) return; if (!look.held) look.yaw *= 1 - dt * 0.7; let ease = 3.4;
    if (mode === 'walk') {
      const q = man.root.position, a = facing + look.yaw;
      if (talking) { const s = SPOTS[talking]; eye.set(q.x + 1.5, 2.25 + QUAY.top - 0.55, q.z + 1.9 * tall); aim.set(s.x + (tall > 1 ? -0.3 : 0.85), QUAY.top + (s.seat ? 0.75 : 1.15) - (tall > 1 ? 0.45 : 0.2), s.z); ease = 2.6; }
      else { eye.set(q.x + Math.sin(a) * 3.5 * tall, q.y + 2.0 - look.pitch * 3, q.z + Math.cos(a) * 3.5 * tall); aim.set(q.x - Math.sin(facing) * 2.4, q.y + 1.25, q.z - Math.cos(facing) * 2.4); ease = 4.2; }
      if (dancing) { eye.set(q.x + Math.sin(now * 0.3) * 3.4, q.y + 1.5, q.z + 3 + Math.cos(now * 0.3)); aim.set(q.x, q.y + 1.05, q.z); }
    } else if (mode === 'tied') { eye.set(JETTY.x - 11, 3.1, BERTH.z + 9.5); aim.set(p.x + 1, 1.3, p.z - 1); ease = 1.4; }
    else if (dancing) { const a = boat.rotation.y + 0.9 + Math.sin(now * 0.16) * 0.8; eye.set(p.x + Math.sin(a) * 5.4 * tall, 2.7, p.z + Math.cos(a) * 5.4 * tall); aim.set(p.x, 1.25, p.z); ease = 1.8; }
    else { const a = boat.rotation.y + look.yaw, s = Math.sin(boat.rotation.y), c = Math.cos(boat.rotation.y); eye.set(p.x + Math.sin(a) * 8.4 * tall, 3 + m.run * 0.4 + look.pitch * -4, p.z + Math.cos(a) * 8.4 * tall); aim.set(p.x - s * 3.4, 0.95, p.z - c * 3.4); }
    camera.position.lerp(eye, 1 - Math.exp(-dt * ease)); if (mode !== 'walk') camera.position.y = Math.max(camera.position.y, height(camera.position.x, camera.position.z, now) + 0.7); goal.lerp(aim, 1 - Math.exp(-dt * (ease + 1.5))); camera.lookAt(goal);
  };
  scatter(); boat.position.set(-40, 0, -40); boat.rotation.y = -0.35; camera.position.set(-46, 3.4, -31); goal.set(POLE.x, 6, -90); basket.userData.fill(save.basket); enter('sail', closed(save.day) ? t('اليوم موسم التكاثر: المسموح التونة المهاجرة فقط.', 'It is spawning season: only migrating tuna may be kept.') : t('قُد نحو الطيور، فتحتها السمك، ثم ارمِ الصنارة.', 'Steer to the gulls, there are fish below, then cast.'));
  return { press, release, debug: { save, ui, angler: angler.debug, talk, travel, party, get mode() { return mode; }, get state() { return angler.state; }, put(x, z, y = boat.rotation.y) { boat.position.set(x, 0, z); boat.rotation.y = y; speed = 0; }, berth() { boat.position.copy(BERTH); boat.rotation.y = 0; speed = 0; }, step(x, z) { man.root.position.x = x; man.root.position.z = z; }, face(a) { facing = a; }, run(n) { speed = n; gas = true; } },
    stop() { over = true; if (mode === 'fish') angler.close(); look?.off(); ui.stop(); removeEventListener('keydown', down); removeEventListener('keyup', up); boat.userData.driven = false; } };
}
