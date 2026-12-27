import { CylinderGeometry, Group, MathUtils, Mesh, SphereGeometry, Vector3 } from 'three';
import { dragLook, height, uniforms } from './world.js';
import { REEF } from './reef.js';
import { float } from './boat.js';
import { solid } from './water.js';
import { t } from '../lib/core.js';

function buoy(color) { const g = new Group(), b = new Mesh(new SphereGeometry(0.42, 22, 14), solid(color, { roughness: 0.35 })), top = new Mesh(new CylinderGeometry(0.05, 0.05, 0.7, 8), solid('#20262b')); top.position.y = 0.6; g.add(b, top); return g; }
function litter(i) { const g = new Group(), m = solid(['#e8f4f7', '#ffb400', '#ff6b4a', '#7cc4ff'][i % 4], { roughness: 0.3 }); const b = new Mesh(new CylinderGeometry(0.13, 0.14, 0.5, 14), m); b.rotation.z = 1.5; g.add(b); if (i % 2) { const c = new Mesh(new SphereGeometry(0.24, 12, 8), solid('#f4f7f8')); c.scale.set(1.3, 0.35, 1); c.position.x = 0.4; g.add(c); } return g; }

// Drive the boat: pick up floating litter, keep off the shallow reef, tie up to a buoy instead of dropping an anchor.
export function cruise(world, hud) {
  const { camera, boat, scene } = world, keys = new Set(), need = 5, bits = [], extra = new Group(), aim = new Vector3(), eye = new Vector3();
  uniforms.uReef.value = 1; uniforms.uChop.value = 1; boat.userData.driven = true; boat.position.set(-6, 0, 64); boat.rotation.y = -0.1; camera.rotation.order = 'YXZ'; scene.add(extra);
  const look = dragLook(world.renderer.domElement, { limitYaw: 2.4, up: 0.25, down: 0.3 });
  [[-9, 47], [5, 38], [-14, 30], [12, 24], [-4, 19], [18, 9], [-19, 6]].forEach(([x, z], i) => { const o = litter(i); o.position.set(x, 0, z); extra.add(o); bits.push(o); });
  const moor = buoy('#ff8a1f'); moor.position.set(3, 0, 8.5); extra.add(moor); for (let i = 0; i < 9; i++) { const a = -2.7 + i * 0.68, b = buoy('#f3f6f7'); b.scale.setScalar(0.6); b.position.set(REEF.x + Math.sin(a) * 14, 0, REEF.z - Math.cos(a) * 14); if (b.position.distanceTo(moor.position) > 5) extra.add(b); }
  let speed = 0, turn = 0, gas = false, side = 0, got = 0, hits = 0, warned = -9, over = false, tied = 0, spray = 0;
  const key = (on) => (e) => { const k = { ArrowUp: 'f', KeyW: 'f', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' }[e.code]; if (!k || e.target.closest?.('input,select,textarea')) return; e.preventDefault(); on ? keys.add(k) : keys.delete(k); };
  const down = key(true), up = key(false); addEventListener('keydown', down); addEventListener('keyup', up);
  const near = () => boat.position.distanceTo(moor.position) < 5.2;
  function press() {
    if (tied || over) return;
    if (!near()) { hud.say(t('اقترب من العوّامة البرتقالية أولاً.', 'Come closer to the orange buoy first.')); return; }
    if (got < need) { hud.say(t(`بقي ${need - got} قطع في الماء. اجمعها ثم ارجع واربط.`, `${need - got} pieces are still in the water. Collect them, then come back to tie up.`)); return; }
    tied = 0.001; world.showReef = true; hud.main('', 'gone'); hud.pads([]); world.sound.good(); hud.say(t('ربطنا بالعوّامة، فلا مرساة تكسر المرجان. والآن انظر تحتك...', 'Tied to a buoy, so no anchor breaks the coral. Now look below...')); setTimeout(finish, 9500);
  }
  function finish() { if (over) return; over = true; hud.finish({ title: t('رحلة هادئة وبحر أنظف', 'A calm trip and a cleaner sea'), text: hits ? t(`جمعت ${got} قطع، لكن القارب دخل فوق الشعاب الضحلة ${hits} مرات. القبطان المحلي يعرف الممرات الآمنة.`, `You collected ${got} pieces, but the boat crossed the shallow reef ${hits} times. A local captain knows the safe channels.`) : t(`جمعت ${got} قطع ولم تقترب من الشعاب الضحلة. قبطان ممتاز!`, `You collected ${got} pieces and kept clear of the shallow reef. Excellent captain!`) }); }
  const count = () => hud.progress(t(`${got} من ${need} قطع`, `${got} of ${need} pieces`));

  world.onTick = (dt, now) => {
    const drive = !tied && (gas || keys.has('f')), steer = tied ? 0 : side || (keys.has('l') ? 1 : 0) - (keys.has('r') ? 1 : 0);
    speed += ((drive ? 7.2 : 0) - speed) * Math.min(1, dt * (drive ? 0.7 : 0.5)); turn += (steer * Math.min(1, speed / 2.6) * 0.95 - turn) * Math.min(1, dt * 2.6);
    if (tied) { tied += dt; speed *= 1 - dt * 2; boat.position.x += (moor.position.x + 2 - boat.position.x) * dt * 0.5; boat.position.z += (moor.position.z + 3 - boat.position.z) * dt * 0.5; }
    boat.rotation.y += turn * dt; const s = Math.sin(boat.rotation.y), c = Math.cos(boat.rotation.y); boat.position.x -= s * speed * dt; boat.position.z -= c * speed * dt;
    const d = Math.hypot(boat.position.x - REEF.x, boat.position.z - REEF.z);
    if (d < 13 && !tied) { const k = 13 / d; boat.position.x = REEF.x + (boat.position.x - REEF.x) * k; boat.position.z = REEF.z + (boat.position.z - REEF.z) * k; speed *= 0.9; if (now - warned > 5) { warned = now; hits++; world.sound.bad(); navigator.vibrate?.(150); hud.say(t('ابتعد! الشعاب هنا ضحلة وراء العوّامات البيضاء.', 'Steer away! The reef is shallow behind the white buoys.'), 'warn'); } }
    if (Math.hypot(boat.position.x, boat.position.z - 25) > 85) { boat.rotation.y += dt * 0.9; hud.say(t('ارجع نحو الخليج.', 'Turn back towards the bay.')); }
    float(boat, height, now, dt, { heel: turn * 0.22 * (speed / 7), trim: speed * 0.014, sink: 0.02 });
    extra.children.forEach((o, i) => { if (!o.visible) return; o.position.y = height(o.position.x, o.position.z, now); o.rotation.z = Math.sin(now * 1.3 + i) * 0.18; });
    for (const o of bits) if (o.visible && boat.position.distanceTo(o.position) < 2.6) { o.visible = false; got++; count(); world.sound.good(); world.ring(o.position.x, o.position.z, 1); hud.toast(got === need ? t('اكتملت! اتجه إلى العوّامة البرتقالية.', 'That is all of it! Head for the orange buoy.') : t('قطعة أقل في البحر', 'One less in the sea')); if (got === need) hud.say(t('الآن اربط القارب بالعوّامة البرتقالية.', 'Now tie the boat to the orange buoy.')); }
    spray += dt * speed; if (spray > 0.9) { spray = 0; world.ring(boat.position.x + s * 3.3, boat.position.z + c * 3.3, 0.4); }
    if (!tied) { hud.main(near() ? t('اربط بالعوّامة', 'Tie to the buoy') : t('اربط', 'Tie up'), near() && got >= need ? 'hot' : 'idle'); const to = got < need ? bits.filter((o) => o.visible).sort((a, b) => a.position.distanceTo(boat.position) - b.position.distanceTo(boat.position))[0] : moor; if (to) { const a = Math.atan2(boat.position.x - to.position.x, boat.position.z - to.position.z) - boat.rotation.y; hud.compass(-(MathUtils.euclideanModulo(a + Math.PI, 2 * Math.PI) - Math.PI), `${to === moor ? t('العوّامة', 'Buoy') : t('مخلفات', 'Litter')} · ${Math.round(to.position.distanceTo(boat.position))} ${t('م', 'm')}`); } } else hud.compass(null);
    // camera follows from behind, then slips under the hull at the end
    const a = boat.rotation.y + look.yaw; if (!look.held) look.yaw *= 1 - dt * 0.8;
    if (tied > 2.6) { eye.set(2.6, -3.5, 1.5); aim.set(0, -5.2, -9); } else { eye.set(boat.position.x + Math.sin(a) * 9.2, 3.5 + look.pitch * -4, boat.position.z + Math.cos(a) * 9.2); aim.set(boat.position.x - s * 3, 0.7, boat.position.z - c * 3); }
    camera.position.lerp(eye, 1 - Math.exp(-dt * (tied ? 1 : 3.2))); if (!tied || tied < 2.6) camera.position.y = Math.max(camera.position.y, height(camera.position.x, camera.position.z, now) + 0.7);
    camera.lookAt(aim);
  };
  camera.position.set(-6, 3.5, 74); count(); hud.main(t('اربط', 'Tie up'), 'idle'); hud.say(t('قُد القارب واجمع المخلفات العائمة، ثم اربط بالعوّامة البرتقالية.', 'Drive the boat, pick up the floating litter, then tie up to the orange buoy.'));
  hud.pads([[t('يسار', 'Left'), (on) => { side = on ? 1 : 0; }, 'left'], [t('انطلق', 'Go'), (on) => { gas = on; }, 'go'], [t('يمين', 'Right'), (on) => { side = on ? -1 : 0; }, 'right']]);
  return { press, release() {}, debug: { collect() { got = need; bits.forEach((o) => { o.visible = false; }); count(); boat.position.set(4, 0, 12); }, get got() { return got; } }, stop() { over = true; look.off(); removeEventListener('keydown', down); removeEventListener('keyup', up); boat.userData.driven = false; } };
}
