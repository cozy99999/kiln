// The valley: shared by the rules and the picture. No three.js here.
import { noise2 } from '../../engine/rng.js';

const hills = noise2(7);
export const BOUNDS = { x0: -34, x1: 34, z0: -12, z1: 122 };
export const pathX = (z) => Math.sin(z * 0.055) * 5 + Math.sin(z * 0.021 + 1) * 3 - Math.sin(1) * 3;
export function height(x, z) {
  const off = Math.abs(x - pathX(z));
  const side = Math.max(0, off - 22);
  return (hills.fbm(x * 0.03, z * 0.03, 3) - 0.5) * 2.2 * Math.min(1, 0.35 + off / 20) + side * side * 0.018
    + (hills.fbm(x * 0.11 + 7, z * 0.11, 3) - 0.5) * Math.min(14, side) * 0.7;
}
export const TORII = { z: 26, x: pathX(26), half: 2.3 };
export const CAMP = { z: 76, x: pathX(76) };
export const ARENA = { z: 104, x: pathX(104), r: 11 };

// solid things, as circles [x, z, r]
export const SOLIDS = [
  [TORII.x - TORII.half, TORII.z, 0.3], [TORII.x + TORII.half, TORII.z, 0.3],
];
export const MAPLES = [[-9, 14], [10, 33], [-12, 52], [11, 66], [-13, 82], [14, 90], [-15, 106], [14, 112], [3, 120], [-4, 124], [19, 8], [-20, 30], [21, 52]]
  .map(([dx, z], i) => [pathX(z) + dx, z, 3 + (i * 7 % 5) * 0.12]);
for (const [x, z] of MAPLES) SOLIDS.push([x, z, 0.4]);
export const ROCKS = [[-6, 8, 0.8], [7, 20, 0.7], [-7, 40, 1], [8, 47, 0.8], [-10, 68, 0.9], [13, 74, 1.1], [-12, 98, 1], [12, 101, 0.8]]
  .map(([dx, z, r]) => [pathX(z) + dx, z, r]);
SOLIDS.push(...ROCKS);
export const FIRE = [CAMP.x, CAMP.z];
SOLIDS.push([FIRE[0], FIRE[1], 0.8]);
