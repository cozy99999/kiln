// Road tiles: 16 connection variants x 3 looks. Patched asphalt, worn paint, slabbed pavements and street clutter.
import * as THREE from 'three';
import { Forge } from '../../engine/forge.js';
import { rng } from '../../engine/rng.js';

const T = 4, TOP = 0.14, WALK = 0.24;
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // bits 1,2,4,8
export const VARIANTS = 3;
const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const decal = (f, x, y, z, w, d, color, o = {}) => f.add(flat, color, { at: [x, y, z], scale: [w, 1, d], ...o });

/** u runs along side k, v is the distance out from the tile centre. */
const place = ([dx, dz], u, v) => (dx ? [dx * v, u] : [u, dz * v]);
const size = ([dx], along, across) => (dx ? [across, along] : [along, across]);
function box(f, side, u, v, y, along, h, across, color, o = {}) {
  const [x, z] = place(side, u, v), [w, d] = size(side, along, across);
  f.box(w, h, d, color, { at: [x, y, z], ...o });
}
function mark(f, side, u, v, y, along, across, color, o) {
  const [x, z] = place(side, u, v), [w, d] = size(side, along, across);
  decal(f, x, y, z, w, d, color, o);
}

const CLUTTER = {
  hydrant(f, S, u) {
    const [x, z] = place(S, u, 1.52);
    f.cyl(0.035, 0.042, 0.11, '#7e2a20', { at: [x, WALK, z], seg: 8 });
    f.ball(0.036, '#7e2a20', { at: [x, WALK + 0.085, z] });
  },
  trash(f, S, u, R) {
    for (let i = R.int(3, 6); i > 0; i--) {
      const [x, z] = place(S, u + R.range(-0.2, 0.2), 1.54 + R() * 0.12);
      f.ball(0.06, R() < 0.8 ? '#17181a' : '#c9c6bc', { at: [x, WALK - 0.02, z], scale: [1, R.range(0.65, 0.95), 1], rot: [0, R() * 6, 0], detail: 0 });
    }
  },
  can(f, S, u) {
    const [x, z] = place(S, u, 1.54);
    f.cyl(0.06, 0.048, 0.15, '#3c4a42', { at: [x, WALK, z], seg: 9, mat: 'metal' });
  },
  mailbox(f, S, u) {
    box(f, S, u, 1.56, WALK + 0.05, 0.13, 0.15, 0.11, '#1f3a68');
    box(f, S, u, 1.56, WALK, 0.09, 0.05, 0.07, '#16233c');
  },
  news(f, S, u, R) {
    for (let i = 0; i < 3; i++) box(f, S, u + i * 0.11, 1.53, WALK, 0.085, R.range(0.13, 0.18), 0.09, R.pick(['#9a2b22', '#1d4f86', '#c58a14', '#dad6ca', '#2d5a3a']));
  },
  cones(f, S, u) {
    for (let i = 0; i < 4; i++) {
      const [x, z] = place(S, u + i * 0.22, 1.25);
      f.cone(0.045, 0.14, '#d65a18', { at: [x, TOP, z], seg: 8 });
      f.cyl(0.027, 0.033, 0.025, '#e8e4da', { at: [x, TOP + 0.045, z], seg: 8 });
    }
    box(f, S, u - 0.3, 1.22, TOP + 0.07, 0.3, 0.09, 0.03, '#d8d4c8');
    for (const e of [-0.12, 0, 0.12]) box(f, S, u - 0.3 + e, 1.2, TOP + 0.07, 0.05, 0.09, 0.03, '#d65a18');
    box(f, S, u - 0.3, 1.22, TOP, 0.24, 0.07, 0.02, '#2a2c2e');
  },
  /** Sidewalk shed: the plywood-and-pipe tunnel that stands in front of half of Manhattan. */
  shed(f, S) {
    for (let u = -1.2; u <= 1.21; u += 0.6) for (const v of [1.46, 1.96]) box(f, S, u, v, WALK, 0.028, 0.56, 0.028, '#5d666a', { mat: 'metal' });
    box(f, S, 0, 1.71, WALK + 0.56, 2.5, 0.045, 0.58, '#3f4a3c', { mat: 'planks' });
    box(f, S, 0, 1.43, WALK + 0.6, 2.5, 0.2, 0.025, '#31513f', { mat: 'planks' });
    for (let u = -0.9; u <= 0.91; u += 0.6) box(f, S, u, 1.71, WALK + 0.53, 0.06, 0.015, 0.06, '#f4e2b0', { glow: 0.8 });
  },
  shelter(f, S, u) {
    for (const e of [-0.28, 0.28]) box(f, S, u + e, 1.68, WALK, 0.022, 0.42, 0.022, '#2b2f32');
    box(f, S, u, 1.62, WALK + 0.42, 0.66, 0.025, 0.24, '#2b2f32');
    box(f, S, u, 1.72, WALK + 0.06, 0.56, 0.3, 0.012, '#38505c', { gloss: 0.6 });
    box(f, S, u + 0.3, 1.64, WALK + 0.07, 0.02, 0.3, 0.15, '#d9d2bd', { glow: 0.5 });
  },
  cart(f, S, u, R) {
    box(f, S, u, 1.55, WALK + 0.05, 0.3, 0.14, 0.15, '#b8bcbd', { mat: 'metal' });
    for (const e of [-0.11, 0.11]) box(f, S, u + e, 1.55, WALK, 0.05, 0.05, 0.17, '#17181a');
    const [x, z] = place(S, u, 1.55);
    f.cyl(0.008, 0.008, 0.24, '#555', { at: [x, WALK + 0.18, z], seg: 5 });
    f.cone(0.21, 0.09, R.pick(['#8c2a22', '#1f4f7a', '#b98716']), { at: [x, WALK + 0.4, z], seg: 8, mat: 'fabric' });
  },
  stack(f, S, u) {
    const [x, z] = place(S, u, 0.75);
    for (let i = 0; i < 5; i++) f.cyl(0.055 - i * 0.003, 0.058 - i * 0.003, 0.09, i % 2 ? '#e6e2d8' : '#cf5a1c', { at: [x, TOP + i * 0.09, z], seg: 10 });
  },
};

function signal(f, sx, sz) {
  const x = sx * 1.52, z = sz * 1.52, pole = '#232628';
  f.cyl(0.022, 0.035, 1.15, pole, { at: [x, WALK, z], seg: 7 });
  f.box(0.85, 0.028, 0.028, pole, { at: [x - sx * 0.42, WALK + 1.08, z] });
  const hx = x - sx * 0.8;
  f.box(0.09, 0.22, 0.09, '#b98a12', { at: [hx, WALK + 0.86, z] });
  [['#ff3b30', 0.04, 1], ['#4a3a10', 0, 0], ['#0f3a22', -0.04, 0]].forEach(([c, dy, glow]) => {
    for (const face of [-1, 1]) f.box(0.012, 0.038, 0.038, c, { at: [hx + face * 0.047, WALK + 0.951 + dy * 1.4, z], glow });
  });
  f.box(0.34, 0.07, 0.012, '#1d5c3a', { at: [x, WALK + 0.9, z] });
  f.box(0.012, 0.07, 0.34, '#1d5c3a', { at: [x, WALK + 0.98, z] });
}

function tile(mask, variant) {
  const R = rng(1000 + mask * 7 + variant);
  const f = new Forge().box(T, TOP, T, '#35373a', { mat: 'asphalt', tile: 1.6 });
  const c = new Forge();
  const open = DIRS.filter((_, k) => mask & (1 << k)), n = open.length;

  // repairs, cracks sealed with tar, oil down the lanes, manholes
  for (let i = R.int(3, 6); i > 0; i--) decal(f, R.range(-1, 1), TOP + 0.001 + i * 0.0001, R.range(-1.6, 1.6), R.range(0.25, 1), R.range(0.2, 1.1), R.pick(['#26282b', '#2c2e31', '#46474a', '#3d3d3d']), { mat: 'asphalt', tile: 1 });
  for (let i = R.int(5, 10); i > 0; i--) decal(f, R.range(-1.3, 1.3), TOP + 0.002, R.range(-1.8, 1.8), 0.012, R.range(0.15, 0.7), '#141516', { rot: [0, R() * 3.14, 0] });
  for (const S of open) for (const lane of [-0.7, 0.7]) mark(f, S, lane, 1, TOP + 0.0025, 0.2, 2, '#2b2c2f', { mat: 'asphalt', tile: 0.7 });
  for (let i = R.int(1, 3); i > 0; i--) {
    const x = R.range(-1, 1), z = R.range(-1.5, 1.5);
    f.cyl(0.14, 0.14, 0.004, '#4c4a46', { at: [x, TOP, z], seg: 14, mat: 'metal', tile: 0.3 });
    f.cyl(0.1, 0.1, 0.005, '#2e2d2b', { at: [x, TOP, z], seg: 14, mat: 'metal', tile: 0.2 });
  }

  // paint, chipped: every stripe is laid in pieces of uneven brightness
  const worn = (S, u, v, along, across, color) => {
    const k = along > across ? 3 : 1, m = across > along ? 3 : 1;
    for (let i = 0; i < k; i++) for (let j = 0; j < m; j++) {
      if (R() < 0.07) continue;
      mark(f, S, u + (i - (k - 1) / 2) * along / k, v + (j - (m - 1) / 2) * across / m, TOP + 0.004, along / k, across / m, new THREE.Color(color).multiplyScalar(R.range(0.55, 1)));
    }
  };
  for (const S of open) {
    if (n <= 2) for (let v = 0.2; v < 2; v += 0.55) for (const e of [-0.04, 0.04]) worn(S, e, v, 0.035, 0.34, '#d9a81e');
    else {
      for (let u = -1.2; u <= 1.21; u += 0.3) worn(S, u, 1.62, 0.15, 0.5, '#e4e2da');
      worn(S, S[0] ? S[0] * 0.65 : -S[1] * 0.65, 1.95, 1.3, 0.07, '#e4e2da');
    }
    for (const u of [-1.33, 1.33]) mark(f, S, u, 1.7, TOP + 0.003, 0.14, 0.6, '#3a3c3e', { mat: 'asphalt' });
  }

  // pavements: kerb, concrete flags with joints, gum and stains
  const flags = (x0, z0, w, d) => {
    const nx = Math.max(1, Math.round(w / 0.3)), nz = Math.max(1, Math.round(d / 0.3));
    f.box(w, WALK - TOP - 0.004, d, '#55534f', { at: [x0, TOP, z0] });
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++)
      decal(f, x0 + (i + 0.5) * w / nx - w / 2, WALK, z0 + (j + 0.5) * d / nz - d / 2, w / nx - 0.012, d / nz - 0.012, new THREE.Color('#99968f').multiplyScalar(R.range(0.78, 1.08)), { mat: 'concrete', tile: 0.9 });
    for (let i = 0; i < 6; i++) decal(f, x0 + R.range(-0.45, 0.45) * w, WALK + 0.001, z0 + R.range(-0.45, 0.45) * d, 0.025, 0.025, '#3b3a37', { rot: [0, R() * 3, 0] });
  };
  DIRS.forEach((S, k) => {
    if (mask & (1 << k)) return;
    const [x, z] = place(S, 0, 1.7), [w, d] = size(S, 2.8, 0.6);
    flags(x, z, w, d);
    box(f, S, 0, 1.415, TOP, 2.8, WALK - TOP + 0.004, 0.035, '#b0ada5', { mat: 'concrete' });
  });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) flags(sx * 1.7, sz * 1.7, 0.6, 0.6);

  // furniture on the closed sides
  const stacks = [];
  DIRS.forEach((S, k) => {
    if (mask & (1 << k)) return;
    const shed = variant === 2 && R() < 0.6;
    if (shed) CLUTTER.shed(c, S);
    const picks = ['hydrant', 'trash', 'can', 'mailbox', 'news', 'trash', 'can', 'shelter', 'cart'];
    for (const u of [-0.85, 0.1, 0.8]) if (R() < (shed ? 0.3 : 0.75)) CLUTTER[shed ? R.pick(['trash', 'can']) : R.pick(picks)](c, S, u + R.range(-0.2, 0.2), R);
    if (variant === 1 && R() < 0.35) CLUTTER.cones(c, S, -0.3, R);
  });
  if (variant === 1 && n) { CLUTTER.stack(c, open[0], 0.5); stacks.push([...place(open[0], 0.5, 0.75)]); }
  if (n >= 3) { signal(c, 1, 1); signal(c, -1, -1); }
  else { const [x, z] = [1.55, 1.55]; c.cyl(0.014, 0.014, 0.6, '#55595c', { at: [x, WALK, z], seg: 6 }); c.box(0.18, 0.15, 0.012, '#d9d6cc', { at: [x, WALK + 0.55, z] }); }

  const extra = c.parts.length ? c.build() : null;
  return { road: f.build(), extra, stacks };
}

/** tiles[mask + 16 * variant] = { road, extra (clutter geometry), stacks: [[x, z]] } */
export function buildRoadKit() {
  return { tiles: Array.from({ length: 16 * VARIANTS }, (_, i) => tile(i % 16, i >> 4)) };
}
