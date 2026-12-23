// The destructible battlefield: terrain heights, block structures, trees.
import { LEVELS, MATS, makeGround, X0, Z0, NX, NZ } from './levels.js';
import { rng } from '../../engine/rng.js';

export function makeWorld(level, seed) {
  const L = LEVELS[level], { H, h } = makeGround(level, seed);
  const grids = L.build(h);
  const trees = L.trees(rng(seed * 97 + level + 1)).map((t) => ({ ...t, y: h(t.x, t.z), down: false }));
  const w = { level, L, H, grids, trees, water: L.water, wind: L.wind, version: 0 };
  trees.forEach((t) => (t.y = heightAt(w, t.x, t.z)));
  for (let g = 0; g < grids.length; g++) settle(w, grids[g], null); // drop anything built in mid-air
  return w;
}

export function heightAt(w, x, z) {
  const u = Math.min(NX - 1.001, Math.max(0, x - X0)), v = Math.min(NZ - 1.001, Math.max(0, z - Z0));
  const i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, k = i + NX * j, H = w.H;
  return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fz) + (H[k + NX] * (1 - fx) + H[k + NX + 1] * fx) * fz;
}

export function cellCentre(g, i) {
  const ix = i % g.nx, iz = Math.floor(i / g.nx) % g.nz, iy = Math.floor(i / (g.nx * g.nz));
  const half = iy & 1 ? 0.5 : 0;
  return [g.x0 + (ix + 0.5 + (g.stagger === 'x' ? half : 0)) * g.sx, g.y0 + (iy + 0.5) * g.sy, g.z0 + (iz + 0.5 + (g.stagger === 'z' ? half : 0)) * g.sz];
}

// The block occupying a point, as {g, i}, or null.
export function blockAt(w, x, y, z) {
  for (const g of w.grids) {
    const iy = Math.floor((y - g.y0) / g.sy);
    if (iy < 0 || iy >= g.ny) continue;
    const half = iy & 1 ? 0.5 : 0;
    const iz = Math.floor((z - g.z0) / g.sz - (g.stagger === 'z' ? half : 0));
    if (iz < 0 || iz >= g.nz) continue;
    const ix = Math.floor((x - g.x0) / g.sx - (g.stagger === 'x' ? half : 0));
    if (ix < 0 || ix >= g.nx) continue;
    const i = ix + g.nx * (iz + g.nz * iy);
    if (g.hp[i]) return { g, i };
  }
  return null;
}

// Remove blocks that no longer connect to the ground. A block can hang sideways at most MATS.span cells.
export function settle(w, g, fallen) {
  const { nx, nz, ny, hp } = g, n = hp.length, span = MATS[g.mat].span, cost = new Uint8Array(n).fill(255);
  const queue = Array.from({ length: span + 1 }, () => []);
  for (let i = 0; i < n; i++) {
    if (!hp[i]) continue;
    const [x, y, z] = cellCentre(g, i);
    const iy = Math.floor(i / (nx * nz));
    if (y - g.sy * 1.01 <= heightAt(w, x, z) || (iy === 0 && g.y0 <= heightAt(w, x, z) + 0.8) || restsOn(w, g, x, y - g.sy, z)) {
      cost[i] = 0; queue[0].push(i);
    }
  }
  const visit = (i, c) => {
    if (c <= span && hp[i] && c < cost[i]) { cost[i] = c; queue[c].push(i); }
  };
  for (let c = 0; c <= span; c++)
    for (let q = 0; q < queue[c].length; q++) {
      const i = queue[c][q];
      if (cost[i] !== c) continue;
      const ix = i % nx, iz = Math.floor(i / nx) % nz, iy = Math.floor(i / (nx * nz));
      if (ix > 0) visit(i - 1, c + 1);
      if (ix < nx - 1) visit(i + 1, c + 1);
      if (iz > 0) visit(i - nx, c + 1);
      if (iz < nz - 1) visit(i + nx, c + 1);
      if (iy < ny - 1) {
        const up = i + nx * nz, other = iy & 1 ? 1 : -1; // the second block a staggered one carries
        visit(up, c);
        if (g.stagger === 'x' && ix + other >= 0 && ix + other < nx) visit(up + other, c);
        if (g.stagger === 'z' && iz + other >= 0 && iz + other < nz) visit(up + other * nx, c);
      }
      if (iy > 0) visit(i - nx * nz, c + 2);
    }
  for (let i = 0; i < n; i++)
    if (hp[i] && cost[i] === 255) { hp[i] = 0; fallen?.push({ g, i }); }
}

// Is there a block of another grid under this point (roof on walls, spire on tower)?
function restsOn(w, self, x, y, z) {
  const hit = blockAt(w, x, y, z);
  return !!hit && hit.g !== self;
}

// Blow a bowl out of the ground with a low raised rim.
export function crater(w, x, z, radius, depth) {
  const R = radius * 1.35;
  for (let j = Math.max(0, Math.floor(z - Z0 - R)); j <= Math.min(NZ - 1, Math.ceil(z - Z0 + R)); j++)
    for (let i = Math.max(0, Math.floor(x - X0 - R)); i <= Math.min(NX - 1, Math.ceil(x - X0 + R)); i++) {
      const d = Math.hypot(X0 + i - x, Z0 + j - z) / radius, k = i + NX * j;
      if (d < 1) w.H[k] = Math.max(-8, w.H[k] - depth * (1 - d * d));
      else if (d < 1.35) w.H[k] += depth * 0.18 * Math.sin(((d - 1) / 0.35) * Math.PI);
    }
}

// Damage blocks near a blast. Returns the destroyed cells, including those that then collapse.
export function blastBlocks(w, x, y, z, radius, power) {
  const broken = [];
  for (const g of w.grids) {
    let hit = false;
    for (let i = 0; i < g.hp.length; i++) {
      if (!g.hp[i]) continue;
      const [cx, cy, cz] = cellCentre(g, i);
      const d = Math.hypot(cx - x, cy - y, cz - z);
      if (d > radius) continue;
      const dmg = d < radius * 0.55 ? power : Math.ceil(power / 2);
      g.hp[i] = Math.max(0, g.hp[i] - dmg);
      if (!g.hp[i]) { broken.push({ g, i }); hit = true; }
    }
    g.dirty = hit;
  }
  const fallen = [];
  // lower structures first, so what rests on them sees the holes
  for (const g of w.grids) settle(w, g, fallen);
  w.version++;
  return { broken, fallen };
}
