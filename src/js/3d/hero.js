import { Vector3 } from 'three';
import { createWorld, dragLook, height } from './world.js';
import { oneFish } from './fish.js';
import { FLOOR } from './boat.js';
import { makeCrew } from './people.js';

const ABOVE = { p: new Vector3(-1, 1.75, 1.6), yaw: 0, pitch: 0.03 }, BELOW = { p: new Vector3(1.2, -4.0, -0.4), yaw: 0.16, pitch: -0.14 };
const ease = (k) => k * k * (3 - 2 * k);

// The opening scene. Look around, touch the water, dive under and come back up.
export async function idleScene(canvas, { onSurface } = {}) {
  const world = await createWorld(canvas), { camera } = world, boat = world.boat;
  const side = document.dir === 'rtl' && innerWidth > 760 ? -1 : 1; // the boat floats beside the headline, not behind it
  boat.position.set(innerWidth > 760 ? side * 2.9 - 0.4 : -1.2, 0, -9.4);
  if (innerWidth <= 760) ABOVE.pitch = -0.13; // phones: lift the horizon above the text
  world.land.userData.moveShore(innerWidth > 760 ? side * 90 : 4, innerWidth > 760 ? -150 : -190);
  boat.rotation.y = 0.95 * side; camera.rotation.order = 'YXZ';
  let from = ABOVE, to = ABOVE, k = 1, leap = null, crew = null;
  makeCrew(boat, FLOOR).then((c) => { crew = c; }).catch(() => {}); // people come aboard when they have loaded; the scene does not wait
  const look = dragLook(canvas, { limitYaw: 1.5, up: 0.45, down: 0.35, onTap: tap });
  world.onSurface = (under) => { if (under) world.bubbles(camera.position.clone().add(new Vector3(0, -0.4, -1)), 50); else world.splash(camera.position.x, camera.position.z - 1.5, 1.2); onSurface?.(under); };
  function tap(e) {
    if (world.under) { const r = world.pick(e); world.bubbles(r.origin.clone().addScaledVector(r.direction, 2.2), 14); return; }
    const p = world.onWater(e); if (!p) return;
    world.splash(p.x, p.z, 0.8);
    if (!leap && p.distanceTo(camera.position) < 40) { leap = { fish: oneFish('jack'), p, t: 0, dir: Math.random() * 6.28 }; leap.fish.scale.multiplyScalar(1.5); world.scene.add(leap.fish); }
  }
  world.onTick = (dt, t) => {
    crew?.tick(t, { look: 0.5 * side, wave: Math.sin(t * 0.35) > 0.55 ? 1 : 0 });
    k = Math.min(1, k + dt / 3.4); const q = ease(k);
    camera.position.lerpVectors(from.p, to.p, q); camera.position.x += Math.sin(t * 0.21) * 0.22; camera.position.y += Math.sin(t * 0.5) * 0.06 + (to === ABOVE && k === 1 ? height(camera.position.x, camera.position.z, t) * 0.5 : 0);
    const dip = Math.sin(q * Math.PI) * (from === to ? 0 : -0.35);
    camera.rotation.set(from.pitch + (to.pitch - from.pitch) * q + look.pitch + dip, from.yaw + (to.yaw - from.yaw) * q + look.yaw + Math.sin(t * 0.13) * 0.03, 0);
    if (!look.held) { look.yaw *= 1 - dt * 0.12; look.pitch *= 1 - dt * 0.25; }
    if (world.under && look.x) { const r = world.pick({ clientX: look.x, clientY: look.y }); world.scare = r.origin.clone().addScaledVector(r.direction, 5); } else world.scare = null;
    if (leap) { leap.t += dt; const s = leap.t / 1.05, f = leap.fish; f.position.set(leap.p.x + Math.cos(leap.dir) * s * 1.6, Math.sin(s * Math.PI) * 1.25 - 0.2, leap.p.z + Math.sin(leap.dir) * s * 1.6); f.lookAt(f.position.x + Math.cos(leap.dir), f.position.y + Math.cos(s * Math.PI) * 1.5, f.position.z + Math.sin(leap.dir)); if (s >= 1) { world.splash(f.position.x, f.position.z, 0.6); world.scene.remove(f); leap = null; } }
  };
  world.dive = (down) => { from = { p: camera.position.clone(), yaw: to.yaw, pitch: to.pitch }; to = down ? BELOW : ABOVE; k = 0; };
  const end = world.dispose; world.dispose = () => { look.off(); end(); };
  return world;
}
