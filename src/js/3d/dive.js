import { MathUtils, Vector3 } from 'three';
import { dragLook, uniforms } from './world.js';
import { bed, clearance } from './reef.js';
import { SPECIES, TURTLE } from './fish.js';
import { t } from '../lib/core.js';

const WANTED = ['goldie', 'clown', 'butterfly', 'puffer', 'turtle'], info = (k) => (k === 'turtle' ? TURTLE : SPECIES[k]);
// Swim the reef with a camera. Five animals to find, one rule: look, don't touch.
export function dive(world, hud) {
  const { camera, renderer } = world, canvas = renderer.domElement, v = new Vector3(), move = new Vector3(), way = new Vector3(), shots = new Map(), keys = new Set();
  uniforms.uReef.value = 1; uniforms.uChop.value = 1; world.boat.position.set(-3, 0, 2.5); world.boat.rotation.y = 0.5; camera.rotation.order = 'YXZ'; camera.position.set(0.5, -3.2, 5);
  const look = dragLook(canvas, { up: 0.9, down: 1.0, onTap: snap });
  let air = 1, breath = 0, touches = 0, warned = 0, over = false, swim = false, rise = 0, focus = null;
  const list = () => hud.list(WANTED.map((k) => [t(info(k).ar, info(k).en), shots.has(k)]));
  const each = (k) => (k === 'turtle' ? [world.turtle.position] : world.shoals.filter((s) => s.key === k).flatMap((s) => s.fish.map((f) => f.p)));
  function best(k) { // the animal of this kind closest to the middle of the frame
    let top = null; camera.getWorldDirection(way);
    for (const p of each(k)) { v.copy(p).sub(camera.position); const d = v.length(), a = v.angleTo(way); if (!top || a < top.a) top = { a, d, p }; }
    return top && { k, ...top, ok: top.d < (k === 'turtle' ? 6.5 : 4.2) && top.a < 0.17 + 0.12 / top.d };
  }
  function snap() {
    if (over) return;
    world.sound.shutter(); hud.flash();
    if (!focus) { hud.say(t('لا شيء في المنتصف. اقترب بهدوء ووجّه الإطار نحو كائن.', 'Nothing in the frame. Move closer, gently, and point at an animal.')); return; }
    const k = focus.k, s = info(k), fresh = !shots.has(k);
    renderer.render(world.scene, camera);
    const c = document.createElement('canvas'), w = canvas.width, q = canvas.height, cut = Math.min(w, q) * 0.62; c.width = c.height = 420; c.getContext('2d').drawImage(canvas, (w - cut) / 2, (q - cut) / 2, cut, cut, 0, 0, 420, 420);
    shots.set(k, { name: t(s.ar, s.en), src: c.toDataURL('image/jpeg', 0.82) }); list(); hud.progress(t(`${shots.size} من ${WANTED.length}`, `${shots.size} of ${WANTED.length}`));
    if (fresh) { world.sound.good(); hud.photo(shots.get(k).src, t(s.ar, s.en), t(s.noteAr, s.noteEn), s.latin); }
    if (shots.size === WANTED.length) setTimeout(() => finish(true), 3600);
  }
  function finish(all) {
    if (over) return; over = true;
    hud.finish({ title: all ? t('ألبومك من البحر الأحمر جاهز', 'Your Red Sea album is ready') : t('انتهى الهواء، حان وقت الصعود', 'Low on air, time to go up'), photos: [...shots.values()], text: touches ? t(`اقتربت من المرجان أكثر من اللازم ${touches} مرات. في الغطسة الحقيقية يساعدك المرشد على ضبط الطفو.`, `You came too close to the coral ${touches} times. On a real dive the guide helps you hold your buoyancy.`) : t('لم تلمس المرجان ولا مرة. هكذا يغوص أصدقاء البحر.', 'You never touched the coral. That is how friends of the sea dive.') });
  }
  const key = (on) => (e) => { const k = { ArrowUp: 'f', KeyW: 'f', KeyR: 'u', KeyF: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowDown: 'b', KeyS: 'b' }[e.code]; if (!k || e.target.closest?.('input,select,textarea')) return; e.preventDefault(); on ? keys.add(k) : keys.delete(k); };
  const down = key(true), up = key(false); addEventListener('keydown', down); addEventListener('keyup', up);

  world.onTick = (dt, now) => {
    if (keys.has('l')) look.yaw += dt * 1.3; if (keys.has('r')) look.yaw -= dt * 1.3;
    camera.rotation.set(look.pitch + Math.sin(now * 0.7) * 0.012, look.yaw, Math.sin(now * 0.5) * 0.02); camera.getWorldDirection(way);
    const f = (swim || keys.has('f') ? 1.5 : 0) - (keys.has('b') ? 0.8 : 0), lift = rise || (keys.has('u') ? 1 : 0) - (keys.has('d') ? 1 : 0);
    v.copy(way).multiplyScalar(over ? 0.12 : f); v.y += (over ? 0.35 : lift * 0.9) + Math.sin(now * 1.1) * 0.05; move.lerp(v, Math.min(1, dt * 2)); camera.position.addScaledVector(move, dt);
    const p = camera.position, R = Math.hypot(p.x, p.z + 9); if (R > 24) { p.x *= 24 / R; p.z = (p.z + 9) * (24 / R) - 9; }
    p.y = MathUtils.clamp(p.y, bed(p.x, p.z) + 0.55, over ? -0.6 : -0.9);
    const gap = clearance(world.reef.userData.mounds, p);
    if (gap < 0) { p.y += dt * 1.1; move.multiplyScalar(0.7); if (now - warned > 4) { warned = now; touches++; world.sound.bad(); navigator.vibrate?.(120); hud.say(t('انتبه! أنت قريب جداً من المرجان. ارتفع قليلاً.', 'Careful! You are too close to the coral. Rise a little.'), 'warn'); } }
    breath += dt; if (breath > 3.6) { breath = 0; if (!over) world.bubbles(p.clone().addScaledVector(way, 0.5).add(new Vector3(0.25, -0.15, 0)), 10); }
    world.scare = p.clone().addScaledVector(way, 0.4);
    if (over) return;
    air -= dt / 210; hud.air(air); if (air <= 0) { finish(false); return; }
    const seen = WANTED.map(best).filter((x) => x?.ok).sort((a, b) => Number(shots.has(a.k)) - Number(shots.has(b.k)) || a.a - b.a)[0] ?? null;
    if (seen?.k !== focus?.k) hud.focus(seen && t(info(seen.k).ar, info(seen.k).en), seen && shots.has(seen.k)); focus = seen;
    // a small compass towards the nearest animal still missing
    const left = WANTED.filter((k) => !shots.has(k)).map((k) => { let n = null; for (const q of each(k)) { const d = q.distanceTo(p); if (!n || d < n.d) n = { d, q }; } return { k, ...n }; }).sort((a, b) => a.d - b.d)[0];
    if (left) { v.copy(left.q).sub(p); hud.compass(-MathUtils.euclideanModulo(Math.atan2(-v.x, -v.z) - look.yaw + Math.PI, 2 * Math.PI) + Math.PI, `${t(info(left.k).ar, info(left.k).en)} · ${Math.round(left.d)} ${t('م', 'm')}`); } else hud.compass(null);
  };
  list(); hud.progress(t(`0 من ${WANTED.length}`, `0 of ${WANTED.length}`)); hud.say(t('اسحب لتنظر حولك، واضغط «اسبح» لتتقدّم. ضع الكائن داخل الإطار وصوّره.', 'Drag to look around and hold “Swim” to move. Put an animal in the frame and take its photo.'));
  hud.main(t('صوّر', 'Take photo'), ''); hud.pads([[t('اسبح', 'Swim'), (on) => { swim = on; }], [t('اصعد', 'Up'), (on) => { rise = on ? 1 : 0; }], [t('انزل', 'Down'), (on) => { rise = on ? -1 : 0; }]]); hud.frame(true);
  return { press: snap, release() {}, debug: { finish, aim(k) { const q = each(k)[0]; camera.position.copy(q).add(new Vector3(0, 0.1, 1.6)); look.yaw = 0; look.pitch = -0.06; } }, stop() { over = true; look.off(); removeEventListener('keydown', down); removeEventListener('keyup', up); } };
}
