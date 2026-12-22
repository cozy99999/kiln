// Everything in the bay, built from Forge parts.
import * as THREE from 'three';
import { Forge } from '../../engine/forge.js';
import { rng } from '../../engine/rng.js';

const CREAM = '#f4ead6', RED = '#d9483b', WOOD = '#a9764a', DARK = '#5a4638', ROCK = '#8d776b', ROCK2 = '#a58d7c', GRASS = '#7ba855', YELLOW = '#ffc22e', SKIN = '#f0b98d';
const SKIN_MAP = { [ROCK]: 'rock', [ROCK2]: 'rock', [GRASS]: 'grass', [WOOD]: 'planks', [DARK]: 'bark', [CREAM]: 'plaster' };

export function boat() {
  const f = new Forge(SKIN_MAP);
  // bow points +x
  f.rbox(3.6, 0.9, 1.9, RED, { at: [-0.3, -0.25, 0], mat: 'planks' });
  f.cyl(0.95, 0.95, 0.9, RED, { at: [1.5, -0.25, 0], seg: 3, rot: [0, Math.PI / 2, 0], scale: [1, 1, 1.25] });
  f.box(3.9, 0.16, 2.1, CREAM, { at: [-0.3, 0.62, 0] });
  f.cyl(1.04, 1.04, 0.16, CREAM, { at: [1.5, 0.62, 0], seg: 3, rot: [0, Math.PI / 2, 0], scale: [1, 1, 1.25] });
  f.box(3.3, 0.06, 1.5, WOOD, { at: [-0.35, 0.78, 0] });
  f.rbox(1.2, 1.25, 1.25, CREAM, { at: [-1.25, 0.8, 0] });
  f.box(1.5, 0.18, 1.55, YELLOW, { at: [-1.2, 2.05, 0] });
  f.box(0.06, 0.5, 0.95, '#ffe7a8', { at: [-0.63, 1.35, 0], glow: 1 });
  f.cyl(0.05, 0.05, 1.6, DARK, { at: [-1.6, 2.2, 0] });
  f.box(0.7, 0.4, 0.05, YELLOW, { at: [-1.25, 3.35, 0] });
  f.ball(0.16, '#fff1b8', { at: [-0.7, 2.23, 0], glow: 1 });
  // the keeper
  f.cyl(0.24, 0.32, 0.7, YELLOW, { at: [0.15, 0.8, 0] }).ball(0.24, SKIN, { at: [0.15, 1.45, 0] }).cone(0.36, 0.3, YELLOW, { at: [0.15, 1.82, 0] });
  for (const z of [-1.03, 1.03]) for (const x of [-1, 0.6]) f.add(new THREE.TorusGeometry(0.28, 0.1, 6, 12), CREAM, { at: [x, 0.25, z] });
  return f.build();
}

/** An upturned dinghy, keel to the sky. */
export function wreck() {
  const f = new Forge(SKIN_MAP);
  f.rbox(2.6, 0.7, 1.3, '#4f86a8', { at: [-0.2, -0.25, 0] });
  f.cyl(0.66, 0.66, 0.7, '#4f86a8', { at: [1.1, -0.25, 0], seg: 3, rot: [0, Math.PI / 2, 0], scale: [1, 1, 1.15] });
  f.rbox(2.3, 0.5, 0.8, '#3f6f90', { at: [-0.1, 0.25, 0] });
  f.box(2.6, 0.16, 0.14, CREAM, { at: [0, 0.75, 0] });
  return f.build();
}

export function passenger() {
  return new Forge(SKIN_MAP).cyl(0.22, 0.3, 0.55, '#ff7a2f').ball(0.22, SKIN, { at: [0, 0.55, 0] }).ball(0.2, DARK, { at: [-0.05, 0.75, 0], scale: [1, 0.6, 1] }).build();
}

export function swimmerBody(hair) {
  return new Forge(SKIN_MAP).rbox(0.95, 0.75, 0.75, '#ff7a2f', { at: [0, -0.4, 0] }).box(1, 0.14, 0.8, CREAM, { at: [0, -0.02, 0] })
    .ball(0.38, SKIN, { at: [0, 0.35, 0] }).ball(0.36, hair, { at: [-0.08, 0.72, 0], scale: [1, 0.65, 1] }).build();
}
export function arm() {
  return new Forge(SKIN_MAP).cyl(0.11, 0.14, 0.95, SKIN).ball(0.17, SKIN, { at: [0, 0.85, 0] }).cyl(0.17, 0.17, 0.35, '#ff7a2f').build();
}

/** A lumpy rock: stacked, jittered icosahedra. */
export function rock(seed, r, top = false) {
  const R = rng(seed), f = new Forge(SKIN_MAP);
  const lump = (x, y, z, s, c) => f.add(new THREE.IcosahedronGeometry(s, 0), c, { at: [x, y, z], rot: [R() * 3, R() * 3, R() * 3], scale: [1, R.range(0.7, 1.1), 1] });
  lump(0, -0.2, 0, r * 0.82, ROCK);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + R(); lump(Math.cos(a) * r * 0.62, -0.3, Math.sin(a) * r * 0.62, r * R.range(0.3, 0.46), i % 2 ? ROCK : ROCK2); }
  lump(r * 0.15, r * 0.5, 0, r * 0.48, ROCK2);
  if (top) lump(r * 0.15, r * 0.9, 0, r * 0.2, GRASS);
  return f.build();
}

/** The keeper's islet: skirt of rocks, grass top at y=3, cottage, dock. Origin at the islet centre. */
export function islet(r) {
  const R = rng(5), f = new Forge(SKIN_MAP);
  f.cyl(r * 0.86, r * 1.02, 5, ROCK, { at: [0, -2.4, 0], seg: 11 });
  f.cyl(r * 0.82, r * 0.86, 0.45, GRASS, { at: [0, 2.6, 0], seg: 11 });
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * 6.283;
    f.add(new THREE.IcosahedronGeometry(R.range(1.3, 2.7), 0), i % 3 ? ROCK : ROCK2, { at: [Math.cos(a) * r * 0.95, R.range(-0.5, 0.9), Math.sin(a) * r * 0.95], rot: [R() * 3, R() * 3, 0] });
  }
  // cottage
  f.box(5, 2.8, 3.6, CREAM, { at: [5, 3, -1] }).gable(5.6, 1.9, 4.3, RED, { at: [5, 5.8, -1], mat: 'rooftile' }).box(0.7, 1.6, 0.7, ROCK, { at: [6.4, 6.3, -1.6] });
  f.box(0.9, 1.7, 0.1, WOOD, { at: [4.2, 3, 0.85] });
  for (const x of [3.1, 5.6, 6.7]) f.box(0.75, 0.8, 0.1, '#ffd98a', { at: [x, 3.9, 0.82], glow: 1 });
  // bonfire for the rescued
  for (let i = 0; i < 4; i++) f.cyl(0.18, 0.18, 1.8, DARK, { at: [0.5, 2.5, 6], rot: [1.15, i * 1.6, 0] });
  f.cone(0.55, 1.3, '#ff9a2e', { at: [0.5, 3.1, 6], glow: 1, seg: 7 }).cone(0.3, 0.9, '#ffe27a', { at: [0.5, 3.5, 6], glow: 1, seg: 6 });
  // steps and dock, running toward +z
  for (let i = 0; i < 5; i++) f.box(2.4, 0.5, 1, ROCK2, { at: [1.5, 2.4 - i * 0.45, 9.6 + i * 0.8] });
  f.box(2.6, 0.3, 6, WOOD, { at: [1.5, 0.55, 15] });
  for (const x of [0.3, 2.7]) for (const z of [12.4, 14.8, 17.6]) f.cyl(0.2, 0.2, 3, DARK, { at: [x, -1.6, z] });
  f.cyl(0.1, 0.1, 1.8, DARK, { at: [2.7, 0.8, 17.6] }).ball(0.28, '#ffe7a8', { at: [2.7, 2.55, 17.6], glow: 1 });
  return f.build();
}

export function lighthouse() {
  const f = new Forge(SKIN_MAP);
  f.cyl(3, 3.4, 1.2, ROCK2, { seg: 14 });
  const n = 5, h = 2.7;
  for (let i = 0; i < n; i++) f.cyl(2.5 - (i + 1) * 0.22, 2.5 - i * 0.22, h, i % 2 ? RED : CREAM, { mat: 'plaster', at: [0, 1.2 + i * h, 0], seg: 16 });
  const y = 1.2 + n * h;
  f.cyl(2.1, 1.8, 0.45, DARK, { at: [0, y, 0], seg: 16 }).cyl(1.05, 1.05, 1.7, '#fff0a8', { at: [0, y + 0.45, 0], glow: 1 });
  for (let i = 0; i < 8; i++) { const a = i * 0.785; f.box(0.14, 1.7, 0.14, DARK, { at: [Math.cos(a) * 1.1, y + 0.45, Math.sin(a) * 1.1] }); }
  f.cone(1.6, 1.5, RED, { at: [0, y + 2.15, 0], seg: 16 }).ball(0.25, DARK, { at: [0, y + 3.5, 0] });
  f.box(1, 1.7, 0.3, WOOD, { at: [0, 1.2, 2.35] });
  for (let i = 1; i < 4; i++) f.box(0.5, 0.75, 0.2, '#ffd98a', { at: [0, 2 + i * h, 2.45 - i * 0.22], glow: 1 });
  return f.build();
}

/** One stretch of the headland that wraps the bay. */
export function cliff(seed) {
  const R = rng(seed), f = new Forge(SKIN_MAP);
  const h = R.range(6, 13), w = 17;
  f.cyl(w * 0.55, w * 0.72, h + 3, ROCK, { at: [0, -3, 0], seg: 7 });
  f.cyl(w * 0.5, w * 0.56, 1.2, GRASS, { at: [0, h - 0.2, 0], seg: 7 });
  for (let i = 0; i < 6; i++) f.add(new THREE.IcosahedronGeometry(R.range(2, 4), 0), i % 2 ? ROCK2 : ROCK, { at: [R.range(-8, 8), R.range(-0.5, 1.2), R.range(-8, 8)], rot: [R() * 3, R() * 3, 0] });
  for (let i = 0; i < 7; i++) {
    const x = R.range(-6, 6), z = R.range(-6, 6), s = R.range(0.8, 1.4);
    f.cyl(0.2, 0.25, 1, DARK, { at: [x, h + 1, z] }).cone(1.3 * s, 2.4 * s, '#3f7a5a', { at: [x, h + 1.7, z], seg: 7 }).cone(0.9 * s, 1.8 * s, '#4f9267', { at: [x, h + 1.7 + 1.2 * s, z], seg: 7 });
  }
  if (seed % 4 === 0) f.box(3, 2, 2.6, CREAM, { at: [0, h + 1, 3] }).gable(3.5, 1.3, 3.1, RED, { at: [0, h + 3, 3], mat: 'rooftile' }).box(0.7, 0.8, 0.1, '#ffd98a', { at: [0, h + 1.5, 4.35], glow: 1 });
  return f.build();
}

export function gull() {
  return new Forge(SKIN_MAP).ball(0.25, '#ffffff', { scale: [1.8, 0.8, 0.8] }).box(0.45, 0.06, 1.2, '#ffffff', { at: [0, 0.2, 0.65], rot: [-0.25, 0, 0] })
    .box(0.45, 0.06, 1.2, '#ffffff', { at: [0, 0.2, -0.65], rot: [0.25, 0, 0] }).cone(0.09, 0.3, YELLOW, { at: [0.5, 0.2, 0], rot: [0, 0, -1.57] }).build();
}
