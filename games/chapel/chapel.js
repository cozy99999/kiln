import * as THREE from 'three';
import { sheet, tube } from '../../engine/kit.js';
import { R, rough, wall, quoin, tiles, arch } from './masonry.js';
import { porch, door } from './porch.js';

/** A plain gabled block of rubble from z0 back to z1. */
function hall(F, x0, x1, z0, z1, eave, apex) {
  const cx = (x0 + x1) / 2, w = x1 - x0, d = z0 - z1;
  wall(F, { outline: [[x0, -0.5], [x1, -0.5], [x1, eave], [cx, apex], [x0, eave]], origin: [0, 0, z0], thick: 0.4 });
  wall(F, { outline: [[-x1, -2], [-x0, -2], [-x0, eave], [-cx, apex], [-x1, eave]], origin: [0, 0, z1], rot: Math.PI, thick: 0.4 });
  const side = [[0, -2], [d, -2], [d, eave], [0, eave]];
  wall(F, { outline: side, origin: [x0, 0, z1], rot: -Math.PI / 2 });
  wall(F, { outline: side, origin: [x1, 0, z0], rot: Math.PI / 2 });
  for (const s of [-1, 1]) {
    tiles(F, [cx, apex + 0.05], [cx + s * (w / 2 + 0.25), eave - 0.02], z0 + 0.1, z1 - 0.1);
    quoin(F, s < 0 ? x0 : x1, -0.3, eave, z0, -s);
  }
  for (let z = z0; z > z1; z -= 0.42) F.add(rough(0.24, 0.16, 0.4, 0.15), '#a98a6c', { at: [cx, apex + 0.12, z - 0.2], mat: 'plaster' });
}
/** The bell gable: two stone piers, an arch, a little pointed cap, the bell and the iron cross. */
function belfry(F) {
  const z = -4.6;
  const outline = [[-4.41, 6.45], [-2.35, 6.45], [-2.42, 7.2], [-2.55, 7.5], [-2.6, 8.5], [-2.46, 8.55], [-2.46, 8.75], [-3.35, 9.25], [-4.25, 8.75], [-4.25, 8.55], [-4.12, 8.5], [-4.15, 7.5], [-4.35, 7.2]];
  const hole = [[-3.71, 6.95], [-2.99, 6.95]];
  for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; hole.push([-3.35 + Math.cos(a) * 0.36, 8.3 + Math.sin(a) * 0.36]); }
  wall(F, { outline, holes: [hole], origin: [0, 0, z + 0.3], thick: 0.6, mortar: '#aba28e', course: 0.17, stones: ['#c4bca9', '#a9a190', '#d4ccb8', '#8d877a', '#b7ab8f'], proud: 0.03 });
  for (const [x, y, w] of [[-3.35, 6.9, 2.1], [-4.12, 8.55, 0.55], [-2.58, 8.55, 0.55]]) F.add(rough(w, 0.14, 0.75, 0.05), '#d8cfba', { at: [x, y, z], mat: 'stone' });
  for (const s of [-1, 1]) F.add(rough(1.06, 0.13, 0.75, 0.05), '#c7bba2', { at: [-3.35 + s * 0.46, 9.04, z], rot: [0, 0, -s * 0.51], mat: 'stone' });
  // bell
  const bell = new THREE.LatheGeometry([[0, 0.5], [0.1, 0.49], [0.17, 0.4], [0.19, 0.18], [0.24, 0.06], [0.3, 0], [0.26, 0.01]].map((p) => new THREE.Vector2(...p)), 18);
  F.add(bell, '#4a3d2c', { at: [-3.35, 7.62, z + 0.1], mat: 'metal', gloss: 0.6 });
  F.box(0.66, 0.16, 0.18, '#4b3423', { at: [-3.35, 8.1, z + 0.1], mat: 'wood' });
  F.box(0.76, 0.05, 0.05, '#2b2622', { at: [-3.35, 8.2, z + 0.1] });
  F.ball(0.06, '#2b2622', { at: [-3.35, 7.5, z + 0.1] });
  // iron cross with scrolls
  const iron = '#1d1a18', t = (pts, r = 0.028) => tube(F, pts.map(([x, y]) => [-3.35 + x, y, z]), r, iron, { seg: pts.length * 6, sides: 5 });
  t([[0, 9.2], [0, 10.1], [0, 11.0]], 0.04);
  t([[-0.5, 10.6], [0, 10.6], [0.5, 10.6]], 0.035);
  for (const [x, y] of [[-0.5, 10.6], [0.5, 10.6], [0, 11.0]]) F.ball(0.065, iron, { at: [-3.35 + x, y - 0.065, z] });
  for (const s of [-1, 1]) {
    t([[0, 9.85], [s * 0.18, 9.62], [s * 0.34, 9.4], [s * 0.48, 9.42], [s * 0.46, 9.58], [s * 0.36, 9.55]]);
    t([[0, 10.6], [s * 0.2, 10.42], [s * 0.1, 10.3], [0, 10.34]], 0.018);
    t([[0, 9.3], [s * 0.2, 9.32], [s * 0.24, 9.45]], 0.02);
  }
}
export function chapel(F) {
  porch(F);
  hall(F, -7.3, 0.7, -4.62, -13, 5.3, 6.8);
  hall(F, -6.5, -0.5, -13, -16.5, 4.2, 5.4);
  // oculus on the nave gable
  F.add(new THREE.CircleGeometry(0.35, 18), '#17130f', { at: [-3.35, 5.7, -4.52] });
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; F.add(rough(0.22, 0.16, 0.14, 0.1), '#d8cfba', { at: [-3.35 + Math.cos(a) * 0.45, 5.7 + Math.sin(a) * 0.45, -4.5], rot: [0, 0, a + Math.PI / 2], mat: 'stone' }); }
  belfry(F);
  // the rubble wall running off to the right, with its plain door
  wall(F, {
    outline: [[-0.35, -2.4], [13, -2.4], [13, 2.1], [12.2, 2.2], [6.9, 2.65], [5.6, 3.4], [3.0, 4.25], [-0.35, 4.5]],
    holes: [[[5.4, -0.35], [6.5, -0.35], [6.5, 2.1], [5.4, 2.1]]], origin: [0, 0, -5], thick: 0.55,
    stones: ['#8f836f', '#7d725f', '#9b8a6c', '#6e6556', '#a39880'],
  });
  for (let x = -0.2; x < 13; x += 0.45) {
    const y = x < 3 ? 4.5 - (x + 0.33) * 0.075 : x < 5.6 ? 4.25 - (x - 3) * 0.33 : x < 6.9 ? 3.4 - (x - 5.6) * 0.58 : 2.65 - (x - 6.9) * 0.085;
    F.add(rough(0.5, 0.17, 0.66, 0.25), R.pick(['#bcae93', '#a5987f', '#cfc5ae']), { at: [x, y + 0.02, -5.27], mat: 'rock' });
  }
  door(F, 5.95, 0.55, 2.1, 2.12, -5.3, '#4a241a');
  F.box(1.55, 0.26, 0.2, '#d6ccb6', { at: [6.0, 2.1, -4.98], mat: 'stone' });
  for (const [x, w] of [[5.2, 0.34], [6.7, 0.42]]) for (let y = -0.3; y < 2.05; y += 0.47) F.add(rough(w + R() * 0.12, 0.45, 0.2, 0.08), '#d0c5ac', { at: [x, y + 0.23, -4.98], mat: 'stone' });
}
