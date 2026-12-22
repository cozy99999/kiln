// A swallowtail tiled roof traced from two silhouette curves (mirrored about the centre line).
import * as THREE from 'three';
import { P, M, line, tube, sheet } from './kit.js';

/** eave, top: [[offset px from centre, py]], zE/zT depths, cx centre pixel, pitch column spacing in px. */
export function roof({ F, T }, R, { eave, top, zE, zT, cx = 1105, pitch = 23, soffit = 2.6, sag = 16 }) {
  const e = line(eave), t = line(top), half = eave[eave.length - 1][0];
  const pt = (o, v, lift = 0, dz = 0) => {
    const a = Math.abs(o), o2 = o * 0.955, y0 = e(a), y1 = t(Math.abs(o2));
    const run = Math.min(1, Math.max(0, (y0 - y1) / 90));
    return P(cx + o + (o2 - o) * v, y0 + (y1 - y0) * v + sag * run * 4 * v * (1 - v) + lift, zE + (zT - zE) * v + dz);
  };
  const n = Math.round(half * 2 / pitch), xs = Array.from({ length: n + 1 }, (_, i) => -half + i * 2 * half / n);
  const tiles = ['#bd5c40', '#c4664a', '#b5553c', '#c97050', '#ad503a'];
  sheet(T, [0, 0.25, 0.5, 0.75, 1].map((v) => xs.map((o) => pt(o, v, 3, -0.1))), '#7c3328');
  sheet(T, [xs.map((o) => pt(o, 0, 12, -soffit)), xs.map((o) => pt(o, 0, 12, -0.05))], '#5a1d16');
  const disc = new THREE.CylinderGeometry(M(9.5, zE), M(9.5, zE), 0.12, 12).rotateX(Math.PI / 2);
  const boss = new THREE.CylinderGeometry(M(4, zE), M(4, zE), 0.16, 8).rotateX(Math.PI / 2);
  const drip = new THREE.ConeGeometry(M(9, zE), M(17, zE), 3).rotateX(Math.PI);
  for (let i = 0; i <= n; i++) {
    const o = xs[i], rows = Math.max(1, Math.round((e(Math.abs(o)) - t(Math.abs(o))) / 24));
    for (let k = 0; k < rows; k++) {
      const a = k / rows, b = (k + 1.08) / rows;
      tube(F, [pt(o, a), pt(o, (a + b) / 2), pt(o, Math.min(1, b), -2.5)], M(7.6, zE), R.pick(tiles), { seg: 2, sides: 7, taper: 0.16 });
    }
    F.add(disc, '#c8a27a', { at: pt(o, 0, 0, 0.04) });
    F.add(boss, '#7a3a28', { at: pt(o, 0, 0, 0.07) });
    if (i < n) F.add(drip, '#3f7f68', { at: pt(o + half / n, 0, 13, 0.02) });
  }
  const along = (v, lift, dz) => xs.map((o) => pt(o, v, lift, dz));
  tube(F, along(0, 23, -0.1), M(7, zE), '#8e2418', { seg: n });
  tube(F, along(0, 33, -0.14), M(3.5, zE), '#c99a2e', { seg: n });
  tube(F, along(1, -5, 0.1), M(9, zT), '#e9e4d8', { seg: n, sides: 8 });
  tube(F, along(1, 8, 0.12), M(5, zT), '#2f6f58', { seg: n });
  // painted porcelain band along the upswept hips
  const petals = ['#e8e2d0', '#d9622a', '#d9a62a', '#c8372a', '#3f9c6a', '#d96a8a'];
  for (const d of [-1, 1]) {
    const from = half * 0.6, steps = Math.round((half - from) / 9);
    const rows = (lift) => Array.from({ length: steps + 1 }, (_, i) => pt(d * (from + i * (half - from) / steps), 1, lift * Math.min(1, i / 8), 0.16));
    sheet(T, [rows(2), rows(-24)], '#24468f');
    tube(F, rows(-27), M(4, zT), '#e9e4d8', { seg: steps });
    for (let i = 3; i < steps; i++) {
      const [x, y, z] = pt(d * (from + i * (half - from) / steps), 1, -11 + (R() - 0.5) * 12, 0.22), r = M(4 + R() * 2, zT), c = R.pick(petals);
      for (let k = 0; k < 5; k++) F.ball(r, c, { at: [x + Math.cos(k * 1.257) * r * 1.2, y + Math.sin(k * 1.257) * r * 1.2 - r, z], scale: [1, 1, 0.6], detail: 0 });
      if (i % 3 === 0) tube(F, [[x, y, z], [x - d * r * 3, y + r * 2.5, z], [x - d * r * 5, y + r * 1.2, z]], M(2.4, zT), '#2c8a58', { sides: 4, taper: 0.6 });
    }
  }
  return { e, t, pt };
}

/** The two roofs of the main hall, in photo pixels. */
export const TOP = {
  eave: [[0, 440], [245, 438], [395, 430], [515, 418], [615, 385], [685, 310], [730, 215]],
  top: [[0, 325], [195, 318], [315, 305], [395, 280], [420, 300], [465, 350], [520, 395], [595, 360], [675, 285], [730, 215]],
  zE: 1, zT: -3.4,
};
export const LOWER = {
  eave: [[0, 680], [345, 680], [545, 678], [695, 668], [815, 640], [925, 585], [1035, 478]],
  top: [[0, 582], [495, 582], [595, 597], [695, 575], [795, 540], [895, 505], [1035, 478]],
  zE: 2.5, zT: -2,
};
