// Island generation: heights, tile types, coastline. Pure data, shared by sim and view.
import { rng, noise2 } from '../../engine/rng.js';

export const N = 72;          // tiles per side
export const TILE = 4;        // world units per tile
export const SEA = 0;
export const LAND_Y = 1.2;    // buildable plateau height
export const WATER = 0, SAND = 1, GRASS = 2, FOREST = 3, HILL = 4, ROCK = 5;

export const worldX = (i) => (i - N / 2 + 0.5) * TILE;
export const id = (x, z) => z * N + x;
export const inside = (x, z) => x >= 0 && z >= 0 && x < N && z < N;

export function makeIsland(seed) {
  const n1 = noise2(seed + 11), n2 = noise2(seed + 23), n3 = noise2(seed + 37), R = rng(seed + 5);
  const V = N + 1, h = new Float32Array(V * V);
  const hillA = R.range(0, Math.PI * 2);
  const hx = N / 2 + Math.cos(hillA) * N * 0.27, hz = N / 2 + Math.sin(hillA) * N * 0.27;
  for (let z = 0; z < V; z++)
    for (let x = 0; x < V; x++) {
      const dx = (x - N / 2) / (N / 2), dz = (z - N / 2) / (N / 2);
      const d = Math.hypot(dx, dz) + (n1.fbm(x / 13, z / 13) - 0.5) * 0.55;
      // The rim push keeps the island clear of the grid edge, so the sea there is always deep.
      const rim = Math.max(0, Math.max(Math.abs(dx), Math.abs(dz)) - 0.84) * 4;
      const coast = Math.min(1, Math.max(-1, (0.82 - d - rim) * 5));  // <0 sea, >0 land
      let y = coast > 0 ? Math.min(LAND_Y, coast * 2.6) : coast * 5;
      const k = Math.max(0, 1 - Math.hypot(x - hx, z - hz) / (N * 0.2));
      if (coast > 0.45) y += k * k * (13 + n2.fbm(x / 6, z / 6) * 16); // one mountain
      h[z * V + x] = y;
    }
  const type = new Uint8Array(N * N), flat = new Uint8Array(N * N), height = new Float32Array(N * N);
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      const c = [h[z * V + x], h[z * V + x + 1], h[(z + 1) * V + x], h[(z + 1) * V + x + 1]];
      const lo = Math.min(...c), hi = Math.max(...c), avg = (c[0] + c[1] + c[2] + c[3]) / 4, i = id(x, z);
      height[i] = avg;
      flat[i] = lo > LAND_Y - 0.05 && hi < LAND_Y + 0.05 ? 1 : 0;
      type[i] = avg < 0.1 ? WATER : avg < 0.95 ? SAND : hi > 14 ? ROCK : hi > LAND_Y + 0.4 ? HILL
        : n3.fbm(x / 7, z / 7) > 0.6 ? FOREST : GRASS;
    }
  return { h, V, type, flat, height };
}
