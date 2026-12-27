// The camera behind the player. It follows softly, comes closer when a wall is in the way, never goes under the ground, and stays on the right side of the water.
import { Vector3 } from 'three';
import { ground, onQuay, QUAY_Y } from './ground.js';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function makeChase(stage, phys, player, boats) {
  const cam = stage.camera, aim = new Vector3(), dir = new Vector3(), side = new Vector3(), from = new Vector3(); let real = 4, free = 0, first = true;
  const chase = { yaw: Math.PI, pitch: 0.2, zoom: 1, shake: 0, cut() { first = true; }, steady: matchMedia('(prefers-reduced-motion: reduce)').matches,
    tick(dt, input) {
      const s = player.state, boat = player.boat; chase.yaw += input.turnX; chase.pitch = Math.min(1.2, Math.max(-0.75, chase.pitch + input.turnY)); chase.zoom = Math.min(1.8, Math.max(0.55, chase.zoom + input.zoom * 0.12)); if (input.turnX || input.turnY || input.looking) free = 0; else free += dt; input.turnX = input.turnY = input.zoom = 0;
      // when nobody steers the camera it drifts back behind the one who moves
      if (!input.looking && free > (boat ? 1.1 : 1.6) && !chase.held) { const speed = boat ? Math.abs(boat.speed) : player.speed; if (speed > 0.7) { const d = wrap((boat ? boat.turn : player.turn) - chase.yaw), limit = boat ? 1 : Math.abs(input.x) > 0.2 || boat ? 0.55 : 0.9; if (boat || Math.abs(d) < 2.4) chase.yaw += d * (1 - Math.exp(-dt * limit)); if (s !== 'dive') chase.pitch += (0.2 - chase.pitch) * (1 - Math.exp(-dt * 0.5)); } }
      const tall = player.actor.tall, up = boat ? 1.5 + boat.spec.L * 0.1 + (boat.spec.roof ?? 0) : s === 'dive' ? 1.05 : s === 'swim' ? 1.55 : s === 'sit' ? 1.05 : 1.52 * tall, want = (boat ? boat.spec.L * 0.72 + 3.4 : s === 'dive' ? 3.7 : s === 'swim' ? 4.4 : s === 'sit' ? 3.4 : 3.9) * chase.zoom;
      from.set(player.x, player.y + up, player.z); if (first) { aim.copy(from); real = want; } else { aim.x += (from.x - aim.x) * (1 - Math.exp(-dt * 16)); aim.z += (from.z - aim.z) * (1 - Math.exp(-dt * 16)); aim.y += (from.y - aim.y) * (1 - Math.exp(-dt * 9)); }
      const cp = Math.cos(chase.pitch), shift = boat || s === 'sit' ? 0 : 0.28; dir.set(Math.sin(chase.yaw) * cp, Math.sin(chase.pitch), Math.cos(chase.yaw) * cp); side.set(Math.cos(chase.yaw) * shift, 0, -Math.sin(chase.yaw) * shift); from.copy(aim).add(side);
      const skip = boat ? boat.mover.skip : player.mover.skip; let d = want; const hit = phys.ray(from, dir, want + 0.3, { skip }); if (hit !== null) d = Math.max(0.55, hit - 0.3); real = first ? d : d < real ? real + (d - real) * (1 - Math.exp(-dt * 22)) : real + (d - real) * (1 - Math.exp(-dt * 3)); cam.position.copy(from).addScaledVector(dir, real);
      const p = cam.position, floor = (onQuay(p.x, p.z) ? QUAY_Y : ground(p.x, p.z)) + 0.28; if (p.y < floor) p.y = floor; const sea = boats.sea(p.x, p.z, stage.time); if (s === 'dive' && player.y + 0.93 < sea - 0.75) p.y = Math.min(p.y, Math.max(floor, sea - 0.25)); else if (s !== 'dive' && p.y < sea + 0.32) p.y = sea + 0.32;
      if (chase.shake > 0.01 && !chase.steady) { p.x += Math.sin(stage.time * 61) * chase.shake * 0.1; p.y += Math.sin(stage.time * 47) * chase.shake * 0.08; } chase.shake *= Math.exp(-dt * 6);
      const speed = boat ? Math.abs(boat.speed) : player.speed;
      if (!chase.steady && s === 'ground' && speed > 0.8) { const bob = Math.min(1, speed / 4.2); p.y += Math.sin(stage.time * (speed > 3 ? 11 : 7)) * 0.025 * bob; }
      const baseFov = cam.aspect < 1 ? 70 : 56, boost = Math.min(7, (boat ? Math.max(0, speed - 3) * 0.7 : Math.max(0, speed - 2.4) * 2.1));
      const wantFov = baseFov + (chase.steady ? 0 : boost);
      if (Math.abs(cam.fov - wantFov) > 0.05) { cam.fov += (wantFov - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
      cam.lookAt(aim.x + side.x * 0.6, aim.y + (boat ? 0 : 0.05), aim.z + side.z * 0.6);
      if (player.actor.pivot) player.actor.pivot.visible = real > 0.75 || Boolean(boat); first = false; stage.focus.set(player.x - Math.sin(chase.yaw) * 13, player.y, player.z - Math.cos(chase.yaw) * 13);
    } };
  return chase;
}
