// Collisions. A Rapier world holds every solid thing: ground, walls, trees, rocks, boats, people.
// People and boats move with Rapier's character controller: it sweeps their shape through the world, stops at solids and slides along them.
import RAPIER from '@dimforge/rapier3d-compat';

const bit = { land: 1, prop: 2, person: 4, boat: 8, reef: 16 }, ALL = 0xffff, group = (own, sees = ALL) => ((own << 16) | sees) >>> 0;
const yaw = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

export async function makePhysics() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }), names = new Map();
  const put = (desc, x, y, z, turn, kind, name) => { const c = world.createCollider(desc.setTranslation(x, y, z).setRotation(yaw(turn)).setCollisionGroups(group(bit[kind]))); if (name) names.set(c.handle, name); return c; };
  const phys = {
    world, names, count: () => world.colliders.len(),
    box: (x, y, z, w, h, d, turn = 0, name = '', kind = 'prop') => put(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2), x, y, z, turn, kind, name),
    post: (x, y, z, r, h, name = '', kind = 'prop') => put(RAPIER.ColliderDesc.cylinder(h / 2, r), x, y + h / 2, z, 0, kind, name),
    ball: (x, y, z, r, name = '', kind = 'prop') => put(RAPIER.ColliderDesc.ball(r), x, y, z, 0, kind, name),
    hull: (points, name = '', kind = 'prop') => { const d = RAPIER.ColliderDesc.convexHull(points); return d && put(d, 0, 0, 0, 0, kind, name); },
    // heights: rows along z, columns along x, on an even grid
    field(rows, cols, heights, box) { const data = new Float32Array(heights.length); for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) data[r + c * (rows + 1)] = heights[r * (cols + 1) + c]; return put(RAPIER.ColliderDesc.heightfield(rows, cols, data, { x: box.x1 - box.x0, y: 1, z: box.z1 - box.z0 }), (box.x0 + box.x1) / 2, 0, (box.z0 + box.z1) / 2, 0, 'land', 'ground'); },
    // Something that moves by itself: a person standing about, a boat. Others bump into it.
    moving(desc, kind, name) { const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()), list = [desc].flat().map((d) => { const c = world.createCollider(d.setCollisionGroups(group(bit[kind])), body); if (name) names.set(c.handle, name); return c; });
      return { body, colliders: list, set(x, y, z, turn = 0) { body.setTranslation({ x, y, z }, true); body.setRotation(yaw(turn), true); }, on(is) { list.forEach((c) => c.setEnabled(is)); }, remove() { world.removeRigidBody(body); } }; },
    person: (name) => phys.moving(RAPIER.ColliderDesc.capsule(0.56, 0.3).setTranslation(0, 0.88, 0), 'person', name),
    vessel: (half, r, height, name) => phys.moving([RAPIER.ColliderDesc.cuboid(r, height / 2, half * 0.72).setTranslation(0, height / 2 - 0.5, half * 0.2), RAPIER.ColliderDesc.cuboid(r * 0.55, height / 2, half * 0.95).setTranslation(0, height / 2 - 0.5, 0)], 'boat', name),
    // Moves a shape through the world. Returns how far it really got and what it hit.
    mover({ radius, half = 0, lying = false, step = 0.4, climb = 50, sees = ALL }) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()), desc = lying ? RAPIER.ColliderDesc.capsule(half, radius).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }) : RAPIER.ColliderDesc.capsule(half, radius), collider = world.createCollider(desc.setCollisionGroups(group(bit.person, sees)), body), ctl = world.createCharacterController(0.03);
      ctl.setSlideEnabled(true); ctl.setMaxSlopeClimbAngle((climb * Math.PI) / 180); ctl.setMinSlopeSlideAngle((climb * Math.PI) / 180); if (step) { ctl.enableAutostep(step, 0.18, false); ctl.enableSnapToGround(0.35); }
      const out = { x: 0, y: 0, z: 0, grounded: false, hits: [] }, skip = new Set([collider.handle]);
      return {
        collider, body, skip, put(x, y, z, turn = 0) { const p = { x, y, z }; body.setTranslation(p, true); body.setNextKinematicTranslation(p); body.setRotation(yaw(turn), true); collider.setTranslation(p); },
        snap(is) { if (step && is) ctl.enableSnapToGround(0.35); else ctl.disableSnapToGround(); }, on(is) { collider.setEnabled(is); }, resize(r, h) { collider.setRadius(r); collider.setHalfHeight(h); },
        go(dx, dy, dz) { ctl.computeColliderMovement(collider, { x: dx, y: dy, z: dz }, undefined, group(bit.person, sees), (c) => !skip.has(c.handle)); const m = ctl.computedMovement(); out.x = m.x; out.y = m.y; out.z = m.z; out.grounded = ctl.computedGrounded(); out.hits.length = 0; for (let i = 0; i < ctl.numComputedCollisions(); i++) { const c = ctl.computedCollision(i); if (c?.collider) out.hits.push({ name: names.get(c.collider.handle) ?? '', nx: c.normal1.x, ny: c.normal1.y, nz: c.normal1.z }); } return out; },
      };
    },
    // Distance to the first solid along a line, or null.
    ray(o, d, max, { skip, people = false } = {}) { const hit = world.castRay(new RAPIER.Ray(o, d), max, true, undefined, group(1, people ? ALL : ALL & ~bit.person), undefined, undefined, skip && ((c) => !skip.has(c.handle))); return hit ? hit.timeOfImpact : null; },
    // Is this upright capsule free of everything solid?
    free(x, y, z, r = 0.3, half = 0.5, skip) { return !world.intersectionWithShape({ x, y, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(half, r), undefined, group(1, ALL & ~bit.land), undefined, undefined, skip && ((c) => !skip.has(c.handle))); },
    boxFree(x, y, z, hx, hy, hz, turn, skip) { return !world.intersectionWithShape({ x, y, z }, yaw(turn), new RAPIER.Cuboid(hx, hy, hz), undefined, group(1), undefined, undefined, skip && ((c) => !skip.has(c.handle))); },
    step(dt) { world.timestep = Math.min(0.05, Math.max(0.001, dt)); world.step(); },
    dispose() { world.free(); },
  };
  return phys;
}
