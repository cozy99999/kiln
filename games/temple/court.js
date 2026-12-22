// The courtyard: paving, terrace steps and ramps, incense burner, potted cloud trees, stone lanterns.
import * as THREE from 'three';
import { CAM, tube, foliage } from './kit.js';

const stone = { mat: 'concrete', tile: 1.4 };
const at = (px, z, y = 0) => [(px - CAM.cx) * (CAM.z - z) / CAM.f, y, z];
const lathe = (F, prof, color, p, o = {}) => F.add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), o.seg || 28), color, { at: p, ...stone, ...o });

function paving(F, R, x0, x1, z0, z1, y, sw, sd, cols) {
  F.box(x1 - x0, 0.3, z1 - z0, '#4e4a45', { at: [(x0 + x1) / 2, y - 0.32, (z0 + z1) / 2] });
  for (let z = z0, row = 0; z < z1 - 0.01; z += sd, row++)
    for (let x = x0 - (row % 2) * sw / 2; x < x1; x += sw) {
      const a = Math.max(x0, x), b = Math.min(x1, x + sw), d = Math.min(sd, z1 - z);
      if (b - a > 0.1) F.box(b - a - 0.035, 0.1, d - 0.035, R.pick(cols), { at: [(a + b) / 2, y - 0.1, z + d / 2], mat: 'concrete', tile: 3 });
    }
}

function pot({ F, T }, R, p, w, treeH) {
  const r = w / 2, c = '#7f7c73';
  lathe(F, [[0, 0], [r * 0.62, 0], [r * 0.66, r * 0.14], [r * 0.42, r * 0.24], [r * 0.38, r * 0.4], [r * 0.6, r * 0.48], [r * 0.95, r * 0.7], [r, r * 0.9], [r * 1.06, r * 0.96], [r * 0.9, r], [0, r * 0.97]], c, p);
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * 6.283;
    F.ball(r * 0.085, '#827d74', { at: [p[0] + Math.cos(a) * r * 0.93, p[1] + r * 0.66, p[2] + Math.sin(a) * r * 0.93], scale: [1, 1.5, 1] });
    F.ball(r * 0.06, '#aaa59a', { at: [p[0] + Math.cos(a) * r * 0.64, p[1] + r * 0.08, p[2] + Math.sin(a) * r * 0.64] });
  }
  const base = p[1] + r * 0.95;
  const clouds = [[0, 1, 0, 0.5], [-0.75, 0.62, 0.1, 0.44], [0.8, 0.5, -0.1, 0.42], [0.3, 0.28, 0.45, 0.34], [-0.35, 0.2, -0.3, 0.34]];
  for (const [dx, dy, dz, s] of clouds) {
    const e = [p[0] + dx * r, base + dy * treeH, p[2] + dz * r];
    tube(F, [[p[0], base - 0.1, p[2]], [p[0] - dx * r * 0.25, base + dy * treeH * 0.45, p[2]], [p[0] + dx * r * 0.7, base + dy * treeH * 0.8, p[2] + dz * r * 0.5], e], 0.07 + s * 0.08, '#5a4332', { taper: 0.6, mat: 'bark', seg: 14 });
    foliage(T, e, [s * r * 1.45, s * r * 0.78, s * r * 1.45], R, { count: Math.round(900 + s * 2400 * r), size: 0.085 });
  }
}

function burner({ F, G }, R, p) {
  const c = '#66665f', [x, y, z] = p;
  lathe(F, [[0, 0], [1.25, 0], [1.3, 0.22], [1.05, 0.3], [1.1, 0.55], [0.55, 0.85], [0.45, 1.35], [0.62, 1.6], [0.5, 1.75]], c, p);
  lathe(F, [[0.4, 1.7], [1.0, 1.95], [1.22, 2.35], [1.15, 2.6], [1.3, 2.72], [1.0, 2.8], [0, 2.8]], '#565650', p);
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; F.ball(0.17, '#a5a095', { at: [x + Math.cos(a) * 1.08, y + 0.28, z + Math.sin(a) * 1.08], scale: [1, 1.6, 1], mat: 'stone' }); F.ball(0.1, '#69645c', { at: [x + Math.cos(a) * 1.19, y + 2.2, z + Math.sin(a) * 1.19] }); }
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * 6.283 + 0.52, cx = x + Math.cos(a) * 0.72, cz = z + Math.sin(a) * 0.72;
    F.cyl(0.09, 0.1, 0.95, c, { at: [cx, y + 2.8, cz], mat: 'stone' });
    tube(G, [[x, y + 4.3, z], [x + Math.cos(a) * 0.75, y + 3.95, z + Math.sin(a) * 0.75], [x + Math.cos(a) * 1.3, y + 3.8, z + Math.sin(a) * 1.3], [x + Math.cos(a) * 1.5, y + 4.02, z + Math.sin(a) * 1.5]], 0.06, '#7d776d', { taper: 0.5 });
  }
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 14; i++) { const a = (i + ring / 2) / 14 * 6.283, rr = 0.72 + ring * 0.3; F.ball(0.2, '#74746c', { at: [x + Math.cos(a) * rr, y + 1.55 + ring * 0.28, z + Math.sin(a) * rr], scale: [0.7, 1.5, 0.7], ...stone }); }
  F.cyl(0.6, 0.6, 0.9, '#2b2724', { at: [x, y + 2.8, z], seg: 6 });
  lathe(F, [[1.85, 3.9], [1.7, 3.78], [1.2, 3.9], [0.7, 4.05], [0.35, 4.35], [0, 4.45]], '#6b6c66', p, { seg: 8 });
  F.cyl(0.14, 0.2, 0.2, c, { at: [x, y + 4.4, z] });
  F.ball(0.26, '#ece7da', { at: [x, y + 4.55, z], detail: 3 });
}

function lantern({ F }, p, h) {
  const [x, y, z] = p, c = '#6d7f70';
  F.cyl(0.34, 0.42, h * 0.12, c, { at: p, seg: 8, mat: 'stone' });
  F.cyl(0.13, 0.19, h * 0.5, c, { at: [x, y + h * 0.12, z], seg: 8, mat: 'stone' });
  F.cyl(0.38, 0.2, h * 0.07, c, { at: [x, y + h * 0.62, z], seg: 8, mat: 'stone' });
  F.cyl(0.24, 0.24, h * 0.16, '#e8dcb8', { at: [x, y + h * 0.69, z], seg: 6 });
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; F.cyl(0.035, 0.035, h * 0.16, c, { at: [x + Math.cos(a) * 0.24, y + h * 0.69, z + Math.sin(a) * 0.24] }); }
  F.cone(0.52, h * 0.11, '#59695c', { at: [x, y + h * 0.85, z], seg: 6, mat: 'stone' });
  F.ball(0.11, c, { at: [x, y + h * 0.94, z] });
}

export function court(M3, R) {
  const { F } = M3;
  const granite = ['#a9a59d', '#b3afa6', '#9f9b93', '#aca79c', '#b0aca5'];
  paving(F, R, -30, 30, -8, 10.6, 0, 1.7, 1.15, granite);
  paving(F, R, -34, 34, 10.6, 38, -1.25, 2.6, 1.1, ['#b4ada0', '#bbb4a7', '#aca598', '#b7b0a2']);
  // steps
  const x0 = -6.95, x1 = 7.7;
  for (let i = 0; i < 6; i++) {
    const y = -1.25 + i * 1.25 / 6, z = 12 - i * 1.4 / 6;
    for (let x = x0, k = 0; x < x1 - 0.05; x += 1.83, k++) F.box(Math.min(1.8, x1 - x), 1.25 / 6, z - 10.6 + 0.04, R.pick(granite), { at: [x + Math.min(1.8, x1 - x) / 2, y, (10.6 + z) / 2], mat: 'concrete', tile: 2 });
    F.box(x1 - x0, 0.05, 0.09, '#d3cdc0', { at: [(x0 + x1) / 2, y + 1.25 / 6 - 0.04, z] });
  }
  const slope = Math.atan2(1.25, 1.55), len = Math.hypot(1.25, 1.55);
  for (const px of [850, 1410]) {
    const x = at(px, 11.3)[0];
    F.rbox(1.15, 0.16, len, '#87837b', { at: [x, -0.66, 11.33], rot: [slope, 0, 0], mat: 'stone', r: 0.05 });
    for (const d of [-0.66, 0.66]) F.rbox(0.18, 0.26, len, '#bcb7ad', { at: [x + d, -0.68, 11.33], rot: [slope, 0, 0], mat: 'stone', r: 0.06 });
  }
  // terrace face beside the steps
  for (const [a, b] of [[-30, x0], [x1, 30]]) {
    F.box(b - a, 1.25, 0.5, '#8d8981', { at: [(a + b) / 2, -1.25, 10.35], mat: 'stone', tile: 2.4 });
    F.box(b - a, 0.14, 0.75, '#b6b1a7', { at: [(a + b) / 2, -0.11, 10.35], mat: 'stone' });
  }
  burner(M3, R, at(1105, 8));
  for (const px of [180, 2150]) pot(M3, R, at(px, 18.3, -1.25), 2.5, 2.1);
  for (const px of [445, 1835]) pot(M3, R, at(px, 12.8, -1.25), 2.1, 1.9);
  for (const px of [885, 1335]) pot(M3, R, at(px, 4.9), 1.75, 2.3);
  pot(M3, R, at(215, 11.5), 2.2, 4.2);
  pot(M3, R, at(2120, 11.5), 2.2, 3.6);
  for (const [px, z, y, h] of [[525, 9.6, 0, 3], [1760, 9.6, 0, 3], [185, 8, 0, 3.2], [2040, 8, 0, 3.2]]) lantern(M3, at(px, z, y), h);
}
