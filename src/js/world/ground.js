// The shape of the land and of the sea floor, in metres. The picture, the physics and the map all read it from here.
// x runs along the coast (the city beach is on the negative side), z grows out to sea, y is up and 0 is the sea.
import { bed } from '../3d/reef.js';
import { shoreZ } from '../3d/water.js';
import { fbm, noise } from '../3d/textures.js';

export const BOX = { x0: -404, x1: 300, z0: -264, z1: 200 };
export const QUAY_Y = 1.7, REEF_AT = { x: -190, z: -84 }, WRECK_AT = { x: -92, z: 6 };
export const EDGE = { left: -318, right: 128, back: -236 }; // how far a person can walk
const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
export const coast = (x) => (x > -50 ? -150 : shoreZ(x));
export const onQuay = (x, z) => x > -50 && z < -150;

export function ground(x, z) {
  const out = z - shoreZ(Math.min(x, -50)); // metres out from the waterline
  let y;
  if (out < 0) y = Math.min(1.7, -out * 0.085) + 0.13 * noise(x * 0.16, 0, z * 0.16) * smooth(3, 14, -out) + 0.03 * noise(x * 0.8, 3, z * 0.8);
  else y = -(Math.min(out, 22) * 0.105 + Math.max(0, Math.min(out, 105) - 22) * 0.062 + Math.max(0, Math.min(out, 190) - 105) * 0.16 + Math.max(0, Math.min(out, 300) - 190) * 0.11) + fbm(x * 0.05, 7, z * 0.05, 3) * 0.7 * smooth(8, 40, out);
  y = y + (Math.min(y, -3.2 - Math.max(0, z + 150) * 0.05) - y) * smooth(-64, -51, x) * smooth(-172, -158, z); // the harbour is dredged deep enough for boats
  const w = 1 - smooth(24, 48, Math.hypot(x - REEF_AT.x, z - REEF_AT.z));
  return w > 0 ? y + (bed(x - REEF_AT.x, z - REEF_AT.z - 9) - y) * w : y;
}
export const NURSERY_AT = { x: -226, z: -104 };
