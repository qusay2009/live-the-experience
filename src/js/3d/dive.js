import { Color, Group, MathUtils, Matrix4, PerspectiveCamera, PointLight, Vector3 } from 'three';
import { dragLook, uniforms } from './world.js';
import { bed } from './reef.js';
import { SPECIES, TURTLE } from './fish.js';
import { makeDiver } from './people.js';
import { h, t } from '../lib/core.js';
import { CORAL_KEYS, CORALS } from '../lib/game-data.js';
import { keep, load } from '../lib/save.js';

const WANTED = ['goldie', 'clown', 'butterfly', 'puffer', 'turtle'], info = (k) => (k === 'turtle' ? TURTLE : CORALS[k] ?? SPECIES[k]), ALL = WANTED.length + CORAL_KEYS.length;
// One lesson for each time the diver touches the reef. Sources: docs/SOURCES.md.
const LESSONS = [
  [['لمست المرجان، وهو حيوان حي', 'You touched the coral. It is a living animal'], ['المرجان ليس صخراً. جلده طبقة حية رقيقة جداً، واللمسة تجرحها، والجرح يفتح باباً للمرض وقد يموت المرجان. سرّعنا الشحوب هنا لتراه، ففي البحر يحدث أبطأ بكثير.', 'Coral is not rock. Its skin is a very thin living layer. A touch wounds it, disease can enter through the wound, and the coral may die. We sped up the paling here so you can see it. In the sea it is much slower.'], ['أبتعد وأراقب فقط', 'I will back off and only look']],
  [['انكسر غصن من المرجان', 'A coral branch broke'], ['أسرع الأغصان ينمو 10 سم في السنة على الأكثر، والمرجان الكتلي من 0.3 إلى 2 سم فقط. ضربة زعنفة واحدة تمحو نمو سنوات. ارفع زعنفتيك وابقَ أفقياً.', 'The fastest branches grow 10 cm a year at most, and boulder corals only 0.3 to 2 cm. One kick of a fin wipes out years of growth. Keep your fins up and your body level.'], ['أرفع زعنفتيّ', 'I will lift my fins']],
  [['كلنا نتعلم، لكن المرجان لا ينتظر', 'We all learn, but the coral cannot wait'], ['لو لمسه كل غواص مرة واحدة، لما بقي مرجان نزوره. في الغطسة الحقيقية يبقى المرشد بجانبك حتى تتقن الطفو.', 'If every diver touched it just once, there would be no reef left to visit. On a real dive the guide stays beside you until you master floating.'], ['أكمل بهدوء', 'I will go on gently']],
];

// A diver over the reef, seen from behind. Five animals and six corals to photograph and name, and one rule: look, don't touch.
export async function dive(world, hud) {
  const { camera, renderer, scene, reef } = world, canvas = renderer.domElement, v = new Vector3(), w = new Vector3(), move = new Vector3(), way = new Vector3(), side = new Vector3(), shots = new Map(), keys = new Set(), save = load();
  const diver = await makeDiver(), pivot = new Group(), lens = new PerspectiveCamera(46, 1, 0.05, 200), lamp = new PointLight('#fff3dc', 0, 7, 1.6), p = pivot.position, eye = new Vector3(), aim = new Vector3();
  uniforms.uReef.value = 1; uniforms.uChop.value = 1; world.boat.position.set(-3, 0, 2.5); world.boat.rotation.y = 0.5; camera.rotation.order = 'YXZ'; pivot.rotation.order = 'YXZ'; world.focus = p;
  diver.root.position.y = -0.98; pivot.add(diver.root); lamp.position.set(-0.2, 0.2, -1.2); pivot.add(lamp); scene.add(pivot); p.set(0.5, -3.3, 4.2);
  const look = dragLook(canvas, { up: 0.75, down: 0.8, onTap: snap });
  let air = 1, breath = 0, touches = 0, warned = 0, over = false, swim = false, rise = 0, focus = null, kick = 0.3, roll = 0, shoot = 0, flash = 0, lesson = null, calm = 0, heading = 0, tilt = 0, first = true;
  // every coral colony, so the one that is touched can turn pale
  const colonies = reef.userData.corals.flatMap((mesh, no) => { const m = new Matrix4(); return Array.from({ length: mesh.count }, (_, i) => { mesh.getMatrixAt(i, m); return { mesh, i, key: CORAL_KEYS[no >> 1], p: new Vector3().setFromMatrixPosition(m), from: null }; }); });

  const seenOf = (keysOf) => keysOf.filter((k) => shots.has(k)).length, list = () => { const a = seenOf(WANTED), c = seenOf(CORAL_KEYS); hud.list([[t(`كائنات البحر ${a}/${WANTED.length}`, `Sea animals ${a}/${WANTED.length}`), a === WANTED.length], [t(`أنواع المرجان ${c}/${CORAL_KEYS.length}`, `Kinds of coral ${c}/${CORAL_KEYS.length}`), c === CORAL_KEYS.length]]); hud.progress(t(`${shots.size} من ${ALL}`, `${shots.size} of ${ALL}`)); };
  const each = (k) => (k === 'turtle' ? [world.turtle.position] : world.shoals.filter((s) => s.key === k).flatMap((s) => s.fish.map((f) => f.p)));
  const aimLens = () => { pivot.updateMatrixWorld(); lens.position.set(0, 0.02, -1.0).applyMatrix4(pivot.matrixWorld); way.set(0, 0, -1).applyQuaternion(pivot.quaternion); };
  function best(k) { // the animal of this kind nearest to where the diver's camera points
    let top = null; for (const q of each(k)) { v.copy(q).sub(lens.position); const d = v.length(), a = v.angleTo(way); if (!top || a < top.a) top = { a, d, p: q }; }
    return top && { k, ...top, ok: top.d < (k === 'turtle' ? 6 : 3.9) && top.a < 0.30 + 0.12 / top.d };
  }
  // The coral head in front of the lens. Animals come first, because they swim away.
  function coral() { let top = null; for (const c of colonies) { v.copy(c.p); v.y += 0.18; v.sub(lens.position); const d = v.length(); if (d > 3.4) continue; const a = v.angleTo(way) + (shots.has(c.key) ? 0.18 : 0) + d * 0.02; if (a < 0.42 && (!top || a < top.a)) top = { k: c.key, a, d, p: c.p, ok: true }; } return top; }
  // The picture is what the diver's own camera saw: rendered from the lens, without the diver.
  function photo(target) {
    lens.aspect = canvas.width / canvas.height; lens.fov = MathUtils.clamp(2 * Math.atan(((target.k === 'turtle' ? 1.7 : CORALS[target.k] ? 1.9 : info(target.k).size * 3.2 + 0.35) / 2) / Math.max(0.5, target.d)) * 57.3 / 0.72, 14, 60); lens.updateProjectionMatrix(); lens.up.set(0, 1, 0); lens.lookAt(target.p); lens.updateMatrixWorld();
    const was = uniforms.uEye.value.clone(); uniforms.uEye.value.copy(lens.position); pivot.visible = false; const lit = lamp.intensity; scene.add(lamp); lamp.position.copy(lens.position); lamp.intensity = 4; renderer.render(scene, lens); pivot.add(lamp); lamp.position.set(-0.2, 0.2, -1.2); lamp.intensity = lit; pivot.visible = true; uniforms.uEye.value.copy(was);
    const c = document.createElement('canvas'), cut = Math.min(canvas.width, canvas.height) * 0.72; c.width = c.height = 420; c.getContext('2d').drawImage(canvas, (canvas.width - cut) / 2, (canvas.height - cut) / 2, cut, cut, 0, 0, 420, 420); return c.toDataURL('image/jpeg', 0.84);
  }
  function snap() {
    if (over || lesson || hud.busy()) return;
    shoot = 1; flash = 1; world.sound.shutter();
    if (!focus) { hud.say(t('لا كائن أمام العدسة. وجّه الغواص نحو كائن واقترب بهدوء.', 'No animal in front of the lens. Point the diver at one and move closer, gently.')); return; }
    const k = focus.k, s = info(k), fresh = !shots.has(k);
    shots.set(k, { name: t(s.ar, s.en), src: photo(focus) }); list();
    if (fresh && CORALS[k]) { world.sound.good(); save.corals[k] = 1; keep(save); hud.card(t(s.ar, s.en), [h('img', { class: 'coral-shot', src: shots.get(k).src, alt: '', width: 420, height: 420 }), h('b', null, t('هل يتضرر إذا لمسته؟ نعم. ', 'Does touching harm it? Yes. ')), t(...s.harm), h('span', { class: `verdict ${s.stings ? 'closed' : 'young'}` }, s.stings ? t('ويؤذيك أنت أيضاً: يلسع', 'It harms you too: it stings') : t('انظر وصوّر، ولا تلمس', 'Look, photograph, do not touch'))], [[t('عرفته', 'Got it'), () => { calm = Math.max(calm, 2); }, 1]], s.latin); }
    else if (fresh) { world.sound.good(); hud.photo(shots.get(k).src, t(s.ar, s.en), t(s.noteAr, s.noteEn), s.latin); }
    if (shots.size === ALL) setTimeout(() => finish(true), 3600);
  }
  function finish(all) {
    if (over) return; over = true; lesson = null; const care = Math.max(0, 100 - touches * 25);
    hud.finish({ title: all ? t('ألبومك من البحر الأحمر جاهز', 'Your Red Sea album is ready') : t('انتهى الهواء، حان وقت الصعود', 'Low on air, time to go up'), photos: [...shots.values()].slice(0, 10), text: touches ? t(`عنايتك بالمرجان: ${care}%. لمسته ${touches} مرات، وعرفت الآن ماذا تفعل اللمسة. في الغطسة الحقيقية يساعدك المرشد على ضبط الطفو.`, `Your coral care: ${care}%. You touched it ${touches} times, and now you know what a touch does. On a real dive the guide helps you hold your buoyancy.`) : t('عنايتك بالمرجان: 100%. لم تلمسه ولا مرة. هكذا يغوص أصدقاء البحر.', 'Your coral care: 100%. You never touched it. That is how friends of the sea dive.') });
  }
  const key = (on) => (e) => { const k = { ArrowUp: 'f', KeyW: 'f', KeyR: 'u', KeyF: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowDown: 'b', KeyS: 'b' }[e.code]; if (!k || e.target.closest?.('input,select,textarea')) return; e.preventDefault(); on ? keys.add(k) : keys.delete(k); };
  const down = key(true), up = key(false); addEventListener('keydown', down); addEventListener('keyup', up);

  // How far a point is from the nearest coral head; negative is inside it.
  const gap = (q) => { let near = null; for (const b of reef.userData.mounds) { const d = Math.hypot(q.x - b.x, (q.y - b.y) * (b.s / b.h), q.z - b.z) - b.s; if (!near || d < near.d) near = { d, b }; } return near; };
  const parts = [new Vector3(0, -0.12, -0.95), new Vector3(0, -0.2, -0.1), new Vector3(0.1, -0.1, 1.25)]; // hands, belly, fins
  function touch(at, fins) {
    touches++; world.sound.bad(); navigator.vibrate?.([120, 60, 120]); hud.say(t('لمست المرجان! انظر ماذا يحدث له...', 'You touched the coral! Watch what happens to it...'), 'warn'); hud.compass(null); hud.frame(false);
    const hurt = colonies.map((c) => ({ c, d: c.p.distanceTo(at) })).sort((a, b) => a.d - b.d).filter((x, i) => i < 2 || (x.d < 1.0 && i < 7)).map((x) => x.c), spot = hurt[0].p.clone();
    for (const c of hurt) c.from ??= c.mesh.instanceColor ? new Color().fromBufferAttribute(c.mesh.instanceColor, c.i) : new Color('#fff');
    side.copy(p).sub(spot).setY(0); if (side.lengthSq() < 0.01) side.set(0, 0, 1); side.normalize(); lesson = { t: 0, hurt, spot, away: side.clone(), told: false, no: fins && touches === 1 ? 1 : (touches - 1) % LESSONS.length };
    for (let i = 0; i < 3; i++) world.bubbles(spot, 5);
  }
  function teach(dt) { // the camera goes to the wounded colony while its colour drains away
    lesson.t += dt; const k = MathUtils.smoothstep(lesson.t, 0.7, 3.4), c = new Color(), pale = new Color('#f4f1e6').multiplyScalar(1.9);
    for (const o of lesson.hurt) { c.copy(o.from).lerp(pale, k * 0.94); o.mesh.setColorAt(o.i, c); o.mesh.instanceColor.needsUpdate = true; }
    p.addScaledVector(lesson.away, dt * 0.25); p.y += dt * 0.16; p.y = Math.min(p.y, -1.2);
    if (lesson.t > 3.5 && !lesson.told) { lesson.told = true; const [title, text, button] = LESSONS[lesson.no]; hud.card(t(...title), t(...text), [[t(...button), () => { lesson = null; calm = 5; p.y += 0.35; hud.frame(true); hud.say(t('ابقَ على بعد متر من المرجان، وصوّر دون لمس.', 'Stay a metre from the coral and photograph without touching.')); }, 1]]); }
  }

  world.onTick = (dt, now) => {
    const free = !over && !lesson && !hud.busy();
    if (keys.has('l')) look.yaw += dt * 1.3; if (keys.has('r')) look.yaw -= dt * 1.3;
    const spin = look.yaw - heading; heading += spin * Math.min(1, dt * 3.2); tilt += (look.pitch - tilt) * Math.min(1, dt * 3); roll += (MathUtils.clamp(-spin * 0.7, -0.5, 0.5) - roll) * Math.min(1, dt * 3);
    pivot.rotation.set(tilt, heading, roll); aimLens();
    const f = free ? (swim || keys.has('f') ? 1.35 : 0) - (keys.has('b') ? 0.7 : 0) : 0, lift = free ? rise || (keys.has('u') ? 1 : 0) - (keys.has('d') ? 1 : 0) : 0;
    v.copy(way).multiplyScalar(over ? 0.12 : f); v.y += (over ? 0.35 : lift * 0.85) + Math.sin(now * 1.1) * 0.04; move.lerp(v, Math.min(1, dt * 1.8)); if (!lesson) p.addScaledVector(move, dt);
    const R = Math.hypot(p.x, p.z + 9); if (R > 23) { p.x *= 23 / R; p.z = (p.z + 9) * (23 / R) - 9; } p.y = MathUtils.clamp(p.y, bed(p.x, p.z) + 0.7, over ? -0.9 : -1.1);
    kick += ((f ? 0.85 : lift ? 0.5 : 0.22) - kick) * Math.min(1, dt * 2); shoot = Math.max(0, shoot - dt * 0.8); flash = Math.max(0, flash - dt * 5); lamp.intensity = flash * 14; diver.camera.userData.bulb.material.emissiveIntensity = 0.7 + flash * 6;
    diver.swim(now, { kick, roll: roll * 0.3, bend: Math.max(0, tilt), shoot: focus ? 0.5 + shoot * 0.5 : shoot });
    if (lesson) teach(dt); else if (!over) {
      calm -= dt; pivot.updateMatrixWorld(); let close = null; parts.forEach((q, i) => { const at = v.copy(q).applyMatrix4(pivot.matrixWorld), g = gap(at); if (!close || g.d < close.d) close = { d: g.d, at: at.clone(), b: g.b, fins: i === 2 }; });
      if (close.d < 0.12) { // never pass through: slide off, and learn if the last lesson is a while ago
        w.copy(close.at).sub(v.set(close.b.x, close.b.y, close.b.z)).normalize(); p.addScaledVector(w, 0.14 - close.d); move.multiplyScalar(0.4); if (calm < 0 && !hud.busy()) touch(close.at, close.fins);
      } else if (close.d < 0.5 && now - warned > 5 && calm < 0) { warned = now; hud.say(t('أنت قريب جداً من المرجان. ارتفع قليلاً.', 'You are very close to the coral. Rise a little.'), 'warn'); }
      if (p.y < bed(p.x, p.z) + 0.78 && now - warned > 7) { warned = now; hud.say(t('زعانفك تثير الرمل، والرمل يخنق المرجان. ارتفع قليلاً.', 'Your fins stir up sand, and sand smothers coral. Rise a little.'), 'warn'); }
    }
    breath += dt; if (breath > 3.8) { breath = 0; world.bubbles(v.set(0.05, 0.16, -0.72).applyMatrix4(pivot.matrixWorld), 14); }
    world.scare = way.clone().multiplyScalar(0.3).add(p);

    // follow camera: behind and above, out of the coral, under the surface
    const tall = camera.aspect < 1 ? 1.25 : 1;
    if (lesson) { side.set(-lesson.away.z, 0, lesson.away.x); eye.copy(lesson.spot).addScaledVector(lesson.away, 1.5 * tall).addScaledVector(side, 1.0); eye.y += 0.85; aim.copy(lesson.spot); aim.y += 0.1; }
    else { side.set(Math.cos(heading), 0, -Math.sin(heading)); eye.copy(p).addScaledVector(way, -2.45 * tall).addScaledVector(side, 1.5 * (camera.aspect < 1 ? 0.45 : 1)); eye.y += 0.95 - tilt * 0.4; aim.copy(p).addScaledVector(way, 2.3); aim.y += 0.1; }
    const g = gap(eye); if (g.d < 0.45) eye.y += 0.45 - g.d; eye.y = MathUtils.clamp(eye.y, bed(eye.x, eye.z) + 0.4, -0.45);
    if (first) { camera.position.copy(eye); goal.copy(aim); first = false; } camera.position.lerp(eye, 1 - Math.exp(-dt * (lesson ? 1.8 : 4))); goal.lerp(aim, 1 - Math.exp(-dt * (lesson ? 2.4 : 6))); camera.lookAt(goal);
    if (over || lesson) return;

    if (free) { air -= dt / 240; hud.air(air); if (air <= 0) { finish(false); return; } }
    const beast = WANTED.map(best).filter((x) => x?.ok).sort((a, b) => Number(shots.has(a.k)) - Number(shots.has(b.k)) || a.a - b.a)[0], seen = beast && !shots.has(beast.k) ? beast : coral() ?? beast ?? null;
    if (seen?.k !== focus?.k) hud.focus(seen && t(info(seen.k).ar, info(seen.k).en), seen && shots.has(seen.k)); focus = seen;
    camera.updateMatrixWorld(); if (seen) v.copy(seen.p); else v.copy(lens.position).addScaledVector(way, 2.6); v.project(camera); hud.frameAt(v.x, v.y, Boolean(seen));
    const left = [...WANTED, ...CORAL_KEYS].filter((k) => !shots.has(k)).map((k) => { let n = null; for (const q of CORALS[k] ? colonies.filter((c) => c.key === k).map((c) => c.p) : each(k)) { const d = q.distanceTo(p); if (!n || d < n.d) n = { d, q }; } return { k, ...n }; }).sort((a, b) => a.d - b.d)[0];
    if (left) { v.copy(left.q).sub(p); hud.compass(-MathUtils.euclideanModulo(Math.atan2(-v.x, -v.z) - look.yaw + Math.PI, 2 * Math.PI) + Math.PI, `${t(info(left.k).ar, info(left.k).en)} · ${Math.round(left.d)} ${t('م', 'm')}`); } else hud.compass(null);
  };
  const goal = new Vector3();
  list(); hud.say(t('اسحب لتوجّه الغواص، واضغط «اسبح» ليتقدّم. عندما يظهر اسم المرجان أو الكائن، صوّره.', 'Drag to steer the diver and hold “Swim” to move. When the name of a coral or an animal appears, take its photo.'));
  hud.main(t('صوّر', 'Take photo'), ''); hud.pads([[t('اسبح', 'Swim'), (on) => { swim = on; }], [t('اصعد', 'Up'), (on) => { rise = on ? 1 : 0; }], [t('انزل', 'Down'), (on) => { rise = on ? -1 : 0; }]]); hud.frame(true);
  return { press: snap, release() {}, debug: { finish, get touches() { return touches; }, last: () => [...shots.values()].at(-1)?.src, touch() { const b = reef.userData.mounds[0]; p.set(b.x, b.y + b.h + 0.2, b.z + 1); calm = -1; first = true; },
    learn(k) { focus = { k, a: 0, d: 2.4, ok: true, p: colonies.find((c) => c.key === k).p }; lens.position.copy(focus.p).add(new Vector3(0.6, 0.9, 2)); calm = 9; snap(); },
    near(k) { const c = colonies.filter((x) => x.key === k).sort((a, b) => b.p.y - a.p.y)[0]; look.yaw = heading = 0; look.pitch = tilt = -0.3; p.copy(c.p).add(new Vector3(0, 1.1, 2.6)); calm = 9; move.set(0, 0, 0); first = true; },
    aim(k) { const q = each(k)[0]; look.yaw = heading = 0; look.pitch = tilt = 0; roll = 0; p.copy(q).add(new Vector3(0, 0, k === 'turtle' ? 4 : 2.6)); calm = 9; move.set(0, 0, 0); first = true; } }, stop() { over = true; look.off(); removeEventListener('keydown', down); removeEventListener('keyup', up); } };
}
