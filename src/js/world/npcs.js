// People who live here: they walk, sit, work, dance, play, talk to each other, turn to you when you come near, and are solid.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { simsimiyya } from '../3d/market.js';
import { gearUp } from '../3d/people.js';
import { makeActor } from './actors.js';
import { FISHERS } from './beach.js';
import { PEOPLE } from '../lib/world-data.js';
import { coast } from './ground.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), A = Math.PI;
// at: [x, z]; face: where they look; does: motions they turn through; walk: a round of points; seat: the seat they take; min: quality from which they appear
export const cast = (seats) => { const at = (x, z, kind) => seats.filter((s) => (kind ? s.kind === kind : true)).reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)), ring = seats.filter((s) => s.group === 'circle'); return [
  { id: 'omar', at: [-46, -164], walk: [[-60, -190], [-66, -193], [-66, -199], [-58, -196]], does: ['look', 'idle'], pause: 6 },
  { id: 'diver', at: [-193.2, -193.6], face: A, does: ['breathe', 'idle', 'look'], gear: true },
  { id: 'captain', at: [FISHERS.x + 3.4, FISHERS.z + 1.6], face: 2.2, does: ['idle', 'talk', 'look'] },
  { id: 'elder', seat: ring[1], pose: 'sitRelax' }, { id: 'player', seat: ring[3], pose: 'sit', lyre: true }, { id: 'fahd', at: [-62.2, -179.4], face: A, does: ['workMid', 'workMid', 'look'] },
  { id: 'sami', at: [93.4, -153.4], face: A, does: ['idle', 'look', 'breathe'] }, { id: 'merchant', at: [87, -159.4 - 2.8], face: A, does: ['workTable', 'idle', 'talk2'] }, { id: 'cook', at: [107, -162.2], face: A, does: ['workTable', 'idleF'] }, { id: 'shopkeeper', at: [117, -162.2], face: A, does: ['idle', 'look', 'workTable'] },
  { id: 'tourist', walk: [[-112, -192], [-168, -192], [-168, -189], [-112, -189]], does: ['photo', 'look'], pause: 5, min: 0 },
  { id: 'laila', seat: at(-104, coast(-104) - 11, 'lounge'), pose: 'lounge' }, { id: 'visitor', seat: at(-139, -206, 'sit'), pose: 'sitThink' },
  { id: 'girl', walk: [[-124, coast(-124) - 4], [-116, coast(-116) - 3.5], [-109, coast(-109) - 4.5], [-117, coast(-117) - 6.5]], run: 2.9, does: ['crouch', 'idle'], pause: 3 }, { id: 'boy', walk: [[-121, coast(-121) - 6], [-112, coast(-112) - 6.5], [-108, coast(-108) - 3.5], [-118, coast(-118) - 3.6]], run: 2.7, does: ['crouch', 'idle'], pause: 4 },
  // more people where the machine can carry them
  { id: 'sami2', look: 'sami', tint: '#ffd9b0', at: [-229, -188.4], face: A, does: ['cheer', 'idle', 'clap'], min: 1 }, { id: 'omar2', look: 'omar', tint: '#bfe0ff', at: [-223.4, -179.2], face: 0, does: ['clap', 'idle', 'cheer'], min: 1 },
  { id: 'guest', look: 'tourist', tint: '#ffe9c9', seat: at(-145, -203, 'sit'), pose: 'sitF', min: 2 }, { id: 'walker', look: 'laila', tint: '#e8c8e0', walk: [[-34, -160], [40, -160], [40, -164], [-34, -164]], does: ['idleF', 'look'], pause: 5, min: 1 }, { id: 'host', look: 'shopkeeper', at: [-140, -210.3], face: A, does: ['workTable', 'idle'], min: 2 }, { id: 'plazaman', look: 'visitor', tint: '#cfe8c8', walk: [[20, -170], [28, -195], [-8, -198], [-12, -172]], does: ['photo', 'look'], pause: 7, min: 2 },
]; };

export async function makePeople(stage, phys, player, seats, quality, step) {
  const rank = { low: 0, medium: 1, high: 2 }[quality], roles = cast(seats).filter((r) => (r.min ?? 0) <= rank && r.id !== player.who), list = [], scene = stage.scene; let done = 0;
  await Promise.all(roles.map(async (r) => {
    const a = await makeActor(r.look ?? r.id), body = phys.person(r.id); if (r.tint) a.person.skins.find((m) => m.name === 'body').material.color.multiply(new Color(r.tint)); if (r.gear) { a.rest(); gearUp(a.person); const p = a.person; p.camera.visible = false; for (const o of p.fins) o.visible = false; a.geared = true; }
    if (r.lyre) { const l = simsimiyya(), face = new Group(); l.position.set(0.02, 0.72, 0.27); l.rotation.set(-0.25, 0.2, 0.32); face.rotation.y = Math.PI; face.add(l); a.person.root.add(face); }
    if (['laila', 'girl', 'cook'].includes(r.look ?? r.id)) { a.idle = 'idleF'; a.gait = 'walkF'; }
    const n = { ...r, who: r.look ?? r.id, actor: a, body, x: 0, y: 0, z: 0, turn: 0, face: r.face ?? 0, leg: 0, wait: Math.random() * 3, act: 0, talking: 0, speed: 0, back: 0, late: Math.random() * 0.2 };
    if (r.seat) { r.seat.taken = r.id; Object.assign(n, { x: r.seat.x, y: r.seat.y, z: r.seat.z, turn: r.seat.turn, face: r.seat.turn }); body.set(n.x, n.y - 0.35, n.z); a.play(r.pose); } else { const p = r.walk ? r.walk[0] : r.at; n.x = p[0]; n.z = p[1]; n.y = player.floorAt(n.x, n.z, 2.2); n.turn = n.face; body.set(n.x, n.y, n.z, n.turn); a.play(r.does[0]); }
    a.place(n.x, n.y, n.z, n.turn); a.tick(Math.random()); scene.add(a.pivot); list.push(n); step?.(++done / roles.length);
  }));
  const people = { list, get: (id) => list.find((n) => n.id === id), dancing: false,
    // Everyone near turns and speaks with their hands while a talk is open.
    talk(n) { n.talking = 1; n.speed = 0; }, hush(n) { if (n) { n.talking = 0; n.wait = 1.5; n.actor.play(n.seat ? n.pose : n.does[0]); } },
    tick(dt, t) {
      const eye = stage.camera.position, reach = stage.quality.reach;
      for (const n of list) {
        const a = n.actor, dx = player.x - n.x, dz = player.z - n.z, near = Math.hypot(dx, dz), far = Math.hypot(eye.x - n.x, eye.z - n.z); a.pivot.visible = far < reach && !stage.under; n.late += dt; if (far > 45 ? n.late < 0.1 : far > 22 ? n.late < 0.045 : false) continue; const d = Math.min(n.late, 0.2); n.late = 0; if (far > reach * 1.3) continue;
        let want = n.face;
        if (n.seat) { const m = n.talking ? (n.id === 'elder' ? 'sitRelax' : n.pose) : n.id === 'player' ? 'sit' : people.dancing && near < 14 && n.id !== 'laila' ? 'sit' : n.pose; a.play(m); }
        else if (n.talking) { want = Math.atan2(-dx, -dz); if (!['talk', 'talk2', 'talkF', 'listen'].includes(a.motion)) a.play(a.idle === 'idleF' ? 'talkF' : n.talking % 2 ? 'talk' : 'talk2', { quick: 4 }); }
        else if (people.dancing && near < 14) { want = Math.atan2(-dx, -dz); a.play(n.id.length % 2 ? 'clap' : 'danceCool', { quick: 4 }); }
        else if (n.walk) {
          const to = n.walk[(n.leg + 1) % n.walk.length], X = to[0] - n.x, Z = to[1] - n.z, left = Math.hypot(X, Z); if (n.wait > 0) { n.wait -= d; n.speed = 0; a.play(near < 3 ? (n.waved ? a.idle : ((n.waved = true), 'wave')) : n.does[n.act % n.does.length], { quick: 4, then: a.idle }); want = near < 4 ? Math.atan2(-dx, -dz) : n.turn; }
          else if (left < 0.4) { n.leg = (n.leg + 1) % n.walk.length; n.act++; n.wait = n.act % 2 ? n.pause : 0.01; n.waved = false; } else { const ahead = near < 1.15 && (dx * X + dz * Z) / (near * left + 1e-3) > 0.2; const top = ahead ? 0 : (n.run ?? 1.35) * a.tall; n.speed += (top - n.speed) * Math.min(1, d * 5); const k = Math.min(left, n.speed * d) / left; n.x += X * k; n.z += Z * k; n.y = player.floorAt(n.x, n.z, n.y); want = Math.atan2(-X, -Z); a.go(n.speed); if (ahead) { n.blocked = (n.blocked ?? 0) + d; if (n.blocked > 4) { n.leg = (n.leg + n.walk.length - 2 + n.walk.length) % n.walk.length; n.blocked = 0; } } }
        } else { n.wait -= d; if (n.wait < 0) { n.act++; n.wait = 5 + Math.random() * 6; } const hail = near < 4.5 && near > 0.4; if (hail) want = Math.atan2(-dx, -dz); a.play(hail && !n.does[n.act % n.does.length].startsWith('work') ? a.idle : n.does[n.act % n.does.length], { quick: 3 }); }
        const turn = wrap(want - n.turn); n.turn += turn * (1 - Math.exp(-d * (n.walk && !n.wait ? 8 : 3.5))); a.place(n.x, n.y, n.z, n.turn); a.tick(d); n.body.set(n.x, n.y - (n.seat ? 0.35 : 0), n.z, n.turn);
      }
      void t;
    },
    near(out) { for (const n of list) { if (!PEOPLE[n.id]) continue; const d = Math.hypot(player.x - n.x, player.z - n.z); if (d < 2.5 && Math.abs(player.y - n.y) < 1.6) out.push({ d: d - 0.25, person: n }); } },
  };
  return people;
}

// White gulls that circle over the harbour and the beach, all in one draw call.
export function makeGulls(scene, count) {
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0.02, 0.36, 0.07, 0, 0, -0.07, 0, 0, 0, 0.05, -0.3, 0.05, 0, 0.12, 0.62, 0.1, 0.02, 0.05, 0, -0.1, 1.15, 0, -0.14, -0.05, 0, 0.12, -0.62, 0.1, 0.02, -0.05, 0, -0.1, -1.15, 0, -0.14]), 3)); g.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6, 8, 10, 9, 9, 10, 11]); g.computeVertexNormals();
  const uTime = { value: 0 }, mat = new MeshBasicMaterial({ color: '#f1f4f5', side: DoubleSide }); mat.onBeforeCompile = (s) => { s.uniforms.uTime = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=instanceMatrix[3].x*.7+instanceMatrix[3].y;float w=abs(position.x);transformed.y+=sin(uTime*(5.+fract(ph))+ph)*w*.42*smoothstep(-.3,.4,sin(uTime*.4+ph));'); };
  const flock = new InstancedMesh(g, mat, count), at = Array.from({ length: count }, (_, i) => ({ x: [-60, 70, -190, 0][i % 4] + ((i * 37) % 30), z: -130 + ((i * 53) % 40), r: 9 + ((i * 17) % 18), h: 9 + ((i * 29) % 13), s: 0.16 + ((i * 7) % 5) * 0.03, k: i * 2.4 })), m = new Matrix4(), p = new Vector3(), q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1); flock.frustumCulled = false; scene.add(flock);
  return { mesh: flock, tick(t) { uTime.value = t; at.forEach((b, i) => { const a = t * b.s + b.k; flock.setMatrixAt(i, m.compose(p.set(b.x + Math.cos(a) * b.r, b.h + Math.sin(t * 0.3 + b.k) * 1.6, b.z + Math.sin(a) * b.r), q.setFromAxisAngle(up, -a), one)); }); flock.instanceMatrix.needsUpdate = true; } };
}
