// Tank classes and battlefield layouts. Pure data and math, used by sim.js and view.js.
import { noise2 } from '../../engine/rng.js';

export const TANKS = [
  { id: 'scout', name: 'Kestrel', kind: 'light', hp: 100, speed: 6, gas: 90, blurb: 'Light: fast, long range on gas, thin armour' },
  { id: 'medium', name: 'Warden', kind: 'medium', hp: 160, speed: 4.5, gas: 65, blurb: 'Medium: balanced' },
  { id: 'heavy', name: 'Bulwark', kind: 'heavy', hp: 240, speed: 3, gas: 45, blurb: 'Heavy: slow, thick armour' },
];

export const X0 = -180, Z0 = -70, NX = 361, NZ = 141; // 1 m terrain grid

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));

// Block materials: hp = blast strength needed, span = how far a block can hang sideways from support.
export const MATS = {
  stone: { hp: 2, span: 5 },
  brick: { hp: 1, span: 3 },
  concrete: { hp: 4, span: 6 },
  rock: { hp: 3, span: 4 },
  wood: { hp: 1, span: 3 },
  rooftile: { hp: 1, span: 3 },
};

// A grid of blocks. fill(x, y, z) says whether a block sits at that cell centre.
function grid(mat, min, max, cell, fill, bond = false) {
  const [sx, sy, sz] = cell;
  const n = [0, 1, 2].map((i) => Math.max(1, Math.round((max[i] - min[i]) / cell[i])));
  const g = { mat, x0: min[0], y0: min[1], z0: min[2], sx, sy, sz, nx: n[0], ny: n[1], nz: n[2], stagger: bond && (n[2] > n[0] ? 'z' : 'x'), hp: new Uint8Array(n[0] * n[1] * n[2]) };
  for (let iy = 0; iy < g.ny; iy++)
    for (let iz = 0; iz < g.nz; iz++)
      for (let ix = 0; ix < g.nx; ix++) {
        const half = iy & 1 ? 0.5 : 0; // every other course is offset half a block, along the wall
        const x = g.x0 + (ix + 0.5 + (g.stagger === 'x' ? half : 0)) * sx, z = g.z0 + (iz + 0.5 + (g.stagger === 'z' ? half : 0)) * sz;
        if (fill(x, g.y0 + (iy + 0.5) * sy, z)) g.hp[ix + g.nx * (iz + g.nz * iy)] = MATS[mat].hp;
      }
  return g;
}

const wallGrid = (mat, x, y, z, w, h, d, cell = [1.2, 0.6, 1.2]) =>
  grid(mat, [x - w / 2, y, z - d / 2], [x + w / 2, y + h, z + d / 2], cell, () => true, true);

// A house: hollow walls with windows, then a stepped gable roof.
function house(x, y, z, w, h, d, wall = 'brick') {
  const walls = grid(wall, [x - w / 2, y, z - d / 2], [x + w / 2, y + h, z + d / 2], [1, 0.75, 1], (px, py, pz) => {
    const edgeX = Math.abs(px - x) > w / 2 - 1, edgeZ = Math.abs(pz - z) > d / 2 - 1;
    if (py > y + h - 0.75) return true; // ceiling
    if (!edgeX && !edgeZ) return false;
    const u = edgeX ? pz - z : px - x, v = (py - y) % 3;
    return !(v > 0.8 && v < 2.3 && Math.abs(((u + 20) % 3) - 1.5) < 0.6);
  });
  const roof = grid('rooftile', [x - w / 2, y + h, z - d / 2], [x + w / 2, y + h + d / 2, z + d / 2], [1, 0.5, 0.5], (px, py, pz) => {
    const up = py - (y + h), in_ = d / 2 - Math.abs(pz - z);
    return up <= in_ && up > in_ - 1.2;
  });
  return [walls, roof];
}

const trees = (R, n, keep) => {
  const out = [];
  for (let i = 0; i < n * 4 && out.length < n; i++) {
    const x = R.range(-170, 170), z = R.range(-66, 66);
    if (keep(x, z)) out.push({ x, z, h: R.range(6, 11), r: R.range(0, 6.28), k: R.int(3) });
  }
  return out;
};
const clearLane = (x, z) => Math.abs(z) > 17 || (Math.abs(x) > 30 && Math.abs(x) < 75 && Math.abs(z) > 10);

// Each level: ground height h(x, z), tank start positions, block structures, trees.
export const LEVELS = [
  {
    name: 'Meadow Ridge', hint: 'A grassy ridge hides the enemy hull. Lob over it.',
    start: [{ x: -112, z: -2 }, { x: 112, z: 3 }], wind: 0, hour: 10.5,
    ground: (n) => (x, z) => 2 + n.fbm(x / 45, z / 45) * 6 + 13 * bump(x, 4, 26) * (0.75 + 0.5 * n(z / 30, 2)),
    build: () => [wallGrid('stone', -34, 5, -14, 12, 3, 1.2), wallGrid('stone', 40, 4, 12, 10, 3, 1.2)],
    trees: (R) => trees(R, 90, clearLane),
  },
  {
    name: 'The Old Bridge', hint: 'The enemy holds the bridge. Shoot out what carries it.',
    start: [{ x: -108, z: 0 }, { x: 62, z: 0 }], wind: 0, hour: 16.5, water: 1.2,
    ground: (n) => (x, z) => {
      const bank = 13 + n.fbm(x / 40, z / 40) * 3, river = smooth(26, 62, Math.abs(x - 40 - 6 * Math.sin(z / 40)));
      return -2 + (bank + 2) * river;
    },
    build: () => {
      const top = 14.6, z = 0;
      const deck = grid('stone', [6, -3, z - 4.8], [78, top, z + 4.8], [1.2, 0.8, 1.2], (px, py, pz) => {
        const spanU = ((px - 6) % 24) / 24; // three arches
        const pier = spanU < 0.13 || spanU > 0.87;
        const arch = 2 + 9.6 * Math.sqrt(Math.max(0, 1 - ((spanU - 0.5) / 0.37) ** 2));
        if (py > top - 0.8) return true;
        return pier || py > arch;
      });
      const kerbs = [-4.8, 3.6].map((k) => grid('stone', [6, top, k], [78, top + 0.8, k + 1.2], [1.2, 0.8, 1.2], (px) => (px % 4.8) < 3.6));
      return [deck, ...kerbs];
    },
    trees: (R) => trees(R, 110, (x, z) => Math.abs(x - 40) > 50 && clearLane(x, z)),
  },
  {
    name: 'The Wall', hint: 'A fortress wall stands between you. Arc over, or break through.',
    start: [{ x: -106, z: 4 }, { x: 108, z: -3 }], wind: 1.2, hour: 17.3,
    ground: (n) => (x, z) => 3 + n.fbm(x / 50, z / 50) * 4,
    build: () => {
      // the ends run half a block into the towers so no course leaves a slit; merlons crown the front face
      const w = grid('stone', [6, 1, -30.8], [10.8, 25, 30], [1.2, 0.8, 1.6], (px, py, pz) => py < 23.4 || (px < 7 && (pz + 30.9) % 4.8 < 3), true);
      const towers = [-34, 34].map((z) => grid('stone', [4.4, 1, z - 4], [12.4, 31, z + 4], [1.6, 1, 1.6], (px, py, pz) =>
        Math.abs(px - 8.4) > 2.4 || Math.abs(pz - z) > 2.4 || py > 29));
      return [w, ...towers];
    },
    trees: (R) => trees(R, 70, clearLane),
  },
  {
    name: 'Chapel Village', hint: 'Houses and a church tower shield the enemy.',
    start: [{ x: -110, z: 0 }, { x: 110, z: 0 }], wind: -0.8, hour: 9,
    ground: (n) => (x, z) => 3 + n.fbm(x / 60, z / 60) * 3 + 5 * smooth(30, 60, Math.abs(z)),
    build: (h) => {
      const at = (x, z) => Math.floor(h(x, z) - 0.4);
      const tower = grid('stone', [30, at(34, 0), -4], [38, at(34, 0) + 27, 4], [1, 0.75, 1], (px, py, pz) => {
        const e = Math.abs(px - 34) > 3 || Math.abs(pz) > 3, b = py - at(34, 0);
        return e && !(b > 20 && b < 24 && (Math.abs(px - 34) < 1 || Math.abs(pz) < 1));
      });
      const spire = grid('rooftile', [30, at(34, 0) + 27, -4], [38, at(34, 0) + 35, 4], [1, 1, 1], (px, py, pz) => {
        const r = 4 - (py - at(34, 0) - 27) * 0.5;
        return Math.abs(px - 34) < r && Math.abs(pz) < r;
      });
      return [tower, spire, ...house(-30, at(-30, -3), -3, 10, 6, 8), ...house(-6, at(-6, 9), 9, 12, 6, 8, 'stone'),
        ...house(8, at(8, -10), -10, 9, 9, 8), ...house(58, at(58, 8), 8, 11, 6, 8, 'stone'), ...house(72, at(72, -9), -9, 10, 6, 8)];
    },
    trees: (R) => trees(R, 80, (x, z) => Math.abs(z) > 24),
  },
  {
    name: 'Red Canyon', hint: 'A natural arch roofs the enemy. Go in flat, or bring the roof down.',
    start: [{ x: -114, z: 0 }, { x: 96, z: 0 }], wind: 0.9, hour: 15.5, desert: true,
    ground: (n) => (x, z) => 2 + n.fbm(x / 30, z / 30) * 2.5 + 26 * smooth(30, 46, Math.abs(z) + 8 * n(x / 25, 3)) + 7 * bump(x, -20, 14),
    build: () => [grid('rock', [86, 0, -22], [106, 24, 22], [2, 1.6, 2], (px, py, pz) => {
      const o = (pz / 15) ** 2 + ((py - 2) / 13) ** 2, outer = (pz / 22) ** 2 + ((py - 2) / 21) ** 2;
      return o > 1 && outer < 1;
    }), grid('rock', [-4, 2, -8], [6, 16, 8], [2, 1.6, 2], (px, py, pz) => (px - 1) ** 2 / 20 + pz * pz / 40 + (py - 2) ** 2 / 170 < 1)],
    trees: () => [],
  },
  {
    name: 'The Bunker', hint: 'Concrete roof and front slit. Find the angle or grind it open.',
    start: [{ x: -110, z: 0 }, { x: 100, z: 0 }], wind: -1.4, hour: 7.6,
    ground: (n) => (x, z) => 4 + n.fbm(x / 40, z / 40) * 4 + 6 * bump(x, -30, 18),
    build: (h) => {
      const y = Math.floor(h(100, 0));
      return [grid('concrete', [90.4, y - 1, -7.2], [108.4, y + 6.8, 7.2], [1.2, 0.8, 1.2], (px, py, pz) => {
        const b = py - y;
        if (b > 5.6) return true;
        const side = Math.abs(pz) > 5.8, front = px < 91.8;
        return side || (front && b < 1.4);
      }), wallGrid('brick', -2, Math.floor(h(-2, 16)), 16, 14, 5, 1.2)];
    },
    trees: (R) => trees(R, 60, clearLane),
  },
];

// Ground heights for a level, with the tank start pads levelled.
export function makeGround(level, seed) {
  const L = LEVELS[level], h = L.ground(noise2(seed * 31 + level + 7)), H = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) H[i + NX * j] = h(X0 + i, Z0 + j);
  for (const s of L.start) {
    if (L.water !== undefined && Math.abs(s.x - 40) < 40) continue;
    const y = h(s.x, s.z);
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const d = Math.hypot((X0 + i - s.x) / 2.2, Z0 + j - s.z), k = i + NX * j;
        H[k] += (y - H[k]) * (1 - smooth(5, 11, d));
      }
  }
  return { H, h };
}
