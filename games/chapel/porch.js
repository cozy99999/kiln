import * as THREE from 'three';
import { sheet } from '../../engine/kit.js';
import { R, rough, wall, quoin, tiles, arch } from './masonry.js';

const BEIGE = '#cbb48f', APRICOT = '#d9964f';
/** The porch: rubble front with the wide arch, side walls, vault, back wall and door, roof. */
export function porch(F) {
  const front = [[-7.75, -0.4], [-0.28, -0.4], [-0.28, 4.4], [-3.9, 5.47], [-7.75, 4.1]];
  const mouth = arch(-4.1, 2.36, -0.39, 2.14, 4.16);
  wall(F, { outline: front, holes: [mouth], thick: 0.55 });
  // the ring of the arch: narrow dressed stones standing a little proud
  for (let i = 0; i <= 28; i++) {
    const a = Math.PI - Math.PI * i / 28, x = -4.1 + Math.cos(a) * 2.53, y = 2.14 + Math.sin(a) * 2.17;
    F.add(rough(0.34, 0.25, 0.5, 0.16), R.pick(['#d6cbb4', '#c2b498', '#b5a488']), { at: [x, y, -0.16], rot: [0, 0, Math.atan2(Math.sin(a) * 2.36, Math.cos(a) * 2.02)], mat: 'stone', tile: 1.8 });
  }
  quoin(F, -7.75, -0.3, 4.1, 0, 1);
  quoin(F, -0.28, -0.3, 4.4, 0, -1);
  quoin(F, -6.46, -0.1, 2.0, -0.02, -1, undefined, false);
  quoin(F, -1.74, -0.1, 2.0, -0.02, 1, undefined, false);
  // side walls: rubble outside, beige plaster inside
  const side = [[0, -0.4], [4.5, -0.4], [4.5, 4.3], [0, 4.3]];
  wall(F, { outline: side, origin: [-7.75, 0, -4.5], rot: -Math.PI / 2, thick: 0.4 });
  wall(F, { outline: side, holes: [arch(2.2, 1.2, -0.39, 1.5, 2.5)], origin: [-0.28, 0, 0], rot: Math.PI / 2, thick: 0.4 });
  for (const [u, v] of [[1.0, 0], [3.4, 0]]) F.box(0.25, 1.5, 0.3, '#d3c8b0', { at: [-0.25, v, -u], mat: 'stone' });
  // inner faces
  const liner = (x, z0, z1, color) => F.box(0.06, 2.45, z0 - z1, color, { at: [x, -0.2, (z0 + z1) / 2], mat: 'plaster', tile: 2 });
  liner(-6.5, -0.55, -4.5, BEIGE);
  liner(-1.7, -0.55, -1.1, BEIGE);
  liner(-1.7, -3.5, -4.5, BEIGE);
  // vault: rows of the arch's curve from the back of the front wall to the back wall
  const rows = [];
  for (let k = 0; k <= 6; k++) {
    const z = -0.53 - k * (3.97 / 6);
    rows.push(arch(-4.1, 2.4, 2.14, 2.14, 4.19, 20).slice(1, -1).map((p) => [p[0], p[1], z]));
  }
  sheet(F, rows, APRICOT, { mat: 'plaster', tile: 2.5, glow: 0.07 });
  // back wall
  const back = [[-6.5, -0.4], [-1.7, -0.4], [-1.7, 2.2], [-2.3, 3.6], [-4.1, 4.3], [-5.9, 3.6], [-6.5, 2.2]];
  F.add(new THREE.ShapeGeometry(new THREE.Shape(back.map((p) => new THREE.Vector2(...p)))), BEIGE, { at: [0, 0, -4.48], mat: 'plaster', tile: 2.5, glow: 0.03 });
  door(F, -3.6, 0.6, 2.05, 2.65, -4.44, '#43291d');
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI - Math.PI * i / 14;
    F.add(rough(0.3, 0.3, 0.16, 0.12), R.pick(['#cbbb9c', '#bba787']), { at: [-3.6 + Math.cos(a) * 0.82, 2.05 + Math.sin(a) * 0.82, -4.42], rot: [0, 0, a - Math.PI / 2], mat: 'stone' });
  }
  for (const s of [-1, 1]) for (let y = 0; y < 2.0; y += 0.4) F.add(rough(0.32 + R() * 0.15, 0.38, 0.14, 0.08), R.pick(['#cbbb9c', '#bba787']), { at: [-3.6 + s * 0.8, y + 0.2, -4.42], mat: 'stone' });
  F.box(0.8, 0.65, 0.05, '#3a352f', { at: [-5.16, 1.13, -4.45] });
  F.box(0.68, 0.52, 0.02, '#57504a', { at: [-5.16, 1.2, -4.42] });
  // floor and step
  F.box(5, 0.16, 4.4, '#b9ad96', { at: [-4.1, -0.15, -2.3], mat: 'concrete', tile: 2 });
  F.add(rough(3.0, 0.24, 0.7, 0.06), '#cfc5b0', { at: [-4.6, -0.13, 0.25], mat: 'stone' });
  // coping slabs and roof
  for (const [a, b] of [[[-3.9, 5.47], [-7.95, 4.03]], [[-3.9, 5.47], [-0.1, 4.35]]]) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), n = Math.round(len / 0.55);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      F.add(rough(len / n * 0.97, 0.13, 0.75, 0.08), R.pick(['#c9bda3', '#b7a98e', '#d5ccb8']), { at: [a[0] + dx * t, a[1] + dy * t + 0.07, -0.25], rot: [0, 0, Math.atan(dy / dx)], mat: 'stone' });
    }
  }
  tiles(F, [-3.9, 5.4], [-8.0, 3.98], -0.5, -4.5);
  tiles(F, [-3.9, 5.4], [-0.05, 4.3], -0.5, -4.5);
}
/** A round-topped plank door facing +z. */
export function door(F, x, half, spring, apex, z, color) {
  const shape = new THREE.Shape(arch(x, half, -0.2, spring, apex, 14).map((p) => new THREE.Vector2(...p)));
  F.add(new THREE.ShapeGeometry(shape), color, { at: [0, 0, z], mat: 'planks', tile: 1.2 });
  for (let u = -half + 0.2; u < half; u += 0.2) F.box(0.016, spring + Math.sqrt(1 - (u / half) ** 2) * (apex - spring), 0.015, '#24150e', { at: [x + u, -0.1, z + 0.008] });
  F.box(0.03, spring + (apex - spring), 0.04, '#24150e', { at: [x, -0.1, z + 0.02] });
}
