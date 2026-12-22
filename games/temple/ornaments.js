// Temple ornament: cloud scrolls, ridge dragons, finial, ridge flowers, gilt carving.
import * as THREE from 'three';
import { P, M, tube } from './kit.js';

/** A curling scroll fan on a roof tip. dir: +1 points right, -1 left. size in photo pixels. */
export function scroll(F, px, py, z, dir, size, R) {
  const cols = ['#1f4f9e', '#1d7a55', '#b8261c', '#d9a62a', '#2a7fb0', '#e8e2d0'];
  for (let k = 0; k < 6; k++) {
    let a = -0.2 + k * 0.36, x = px - dir * k * size * 0.09, y = py + k * size * 0.04, step = size * (0.17 - k * 0.012);
    const pts = [P(x, y, z + k * 0.05)];
    for (let i = 0; i < 9; i++) {
      x += dir * Math.cos(a) * step; y -= Math.sin(a) * step;
      a += 0.14 + i * 0.075; step *= 0.91;
      pts.push(P(x, y, z + k * 0.05));
    }
    tube(F, pts, M(size * 0.055, z), cols[k], { taper: 0.75, sides: 6 });
    // side curls and flame leaves
    for (const i of [2, 4, 6]) {
      const c = cols[(k + i) % 5], [qx, qy, qz] = pts[i], s = M(size * 0.13, z) * (1 - i * 0.07), sg = (k + i / 2) % 2 ? 1 : -1;
      const curl = [pts[i]];
      let ang = 1.6 * sg, cx = qx, cy = qy, st = s;
      for (let j = 0; j < 6; j++) { cx += Math.cos(ang) * st * dir; cy += Math.sin(ang) * st; ang += 0.75 * sg; st *= 0.82; curl.push([cx, cy, qz + 0.03]); }
      tube(F, curl, M(size * 0.026, z), c, { taper: 0.8, sides: 5 });
    }
  }
}

export function dragon(G, px, py, z, dir, R) {
  const s = (dx, dy, dz = 0) => P(px + dir * dx * K, py + dy * K, z + dz);
  const K = 0.62, m = (v) => M(v * K, z);
  const body = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; body.push(s(-150 + t * 215, Math.sin(t * 9.4) * 20 - t * t * 22 + 8, Math.cos(t * 9.4) * 0.18)); }
  tube(G, body, m(13), '#c99a2e', { seg: 80, sides: 8, taper: 0 });
  for (let i = 0; i < 46; i++) { const c = new THREE.CatmullRomCurve3(body.map((p) => new THREE.Vector3(...p))), u = i / 46, p = c.getPointAt(u), t = c.getTangentAt(u);
    G.add(new THREE.TorusGeometry(m(13), m(2.2), 4, 10), i % 2 ? '#2f7a4c' : '#b8861f', { at: [p.x, p.y, p.z], rot: [0, Math.PI / 2, Math.atan2(t.y, t.x)], order: 'ZYX' }); }
  for (let i = 1; i < body.length - 1; i++) { const [x, y, zz] = body[i]; G.cone(m(6), m(20), '#e8c24a', { at: [x, y + m(8), zz], seg: 5 }); }
  for (let i = 0; i < 5; i++) tube(G, [s(-148, 8), s(-172, -4 - i * 9), s(-188 + i * 6, -22 - i * 10)], m(4), '#b8321f', { taper: 0.8 });
  const [hx, hy, hz] = s(72, -18);
  G.ball(m(19), '#d6a634', { at: [hx, hy - m(19), hz], scale: [1.35, 0.9, 1] });
  tube(G, [s(78, -20), s(100, -22), s(112, -34)], m(8), '#d6a634', { taper: 0.5 });
  tube(G, [s(76, -6), s(98, 0), s(110, 4)], m(6), '#b8321f', { taper: 0.5 });
  for (const d of [0, 14]) tube(G, [s(68 - d, -32), s(52 - d, -56), s(34 - d, -62)], m(3.5), '#e8e2d0', { taper: 0.8 });
  for (let i = 0; i < 6; i++) tube(G, [s(60, -14 + i * 5), s(36, -20 + i * 9), s(20, -10 + i * 10)], m(3.5), i % 2 ? '#1d7a55' : '#b8321f', { taper: 0.8 });
  for (const lx of [-90, -5]) tube(G, [s(lx, 10), s(lx + 16, 34, 0.2), s(lx + 30, 42, 0.25)], m(6), '#c99a2e', { taper: 0.5 });
  G.ball(m(4), '#201008', { at: [hx + dir * m(8), hy, hz + m(19)] });
}

export function finial(F, G, px, z) {
  const at = (py) => P(px, py, z);
  G.ball(M(16, z), '#3a3f52', { at: [at(306)[0], at(306)[1] - M(10, z), z], scale: [1, 0.7, 1] });
  for (let i = 0; i < 7; i++) {
    const py = 298 - i * 10, r = 17 - i * 1.7;
    G.cyl(M(r * 0.55, z), M(r * 0.55, z), M(8, z), '#6e3a34', { at: at(py), seg: 6 });
    G.cyl(M(r * 0.6, z), M(r, z), M(4, z), '#9a7b35', { at: at(py - 6), seg: 6 });
  }
  G.cone(M(4, z), M(30, z), '#d6a634', { at: at(230) });
  for (const d of [-1, 1]) scroll(F, px + d * 14, 314, z, d, 40);
}

/** Rows of porcelain-shard flowers along a ridge band. yAt(px) gives the top of the band. */
export function flowers(F, x0, x1, yAt, z, R) {
  const petals = ['#e8e2d0', '#d9622a', '#d9a62a', '#c8372a', '#3f9c6a', '#d96a8a'];
  for (let x = x0; x <= x1; x += 19) {
    const [wx, wy] = P(x, yAt(x) + 25 + (R() - 0.5) * 14, z), r = M(5.5, z), c = R.pick(petals);
    for (let k = 0; k < 5; k++) F.ball(r, c, { at: [wx + Math.cos(k * 1.257) * r * 1.4, wy + Math.sin(k * 1.257) * r * 1.4 - r, z], scale: [1, 1, 0.6], detail: 0 });
    F.ball(r * 0.8, '#f0c030', { at: [wx, wy - r * 0.8, z + r], detail: 0 });
    tube(F, [P(x + 6, yAt(x) + 34, z), P(x + 15, yAt(x) + 18, z), P(x + 9, yAt(x) + 10, z)], M(2.5, z), '#2c8a58', { sides: 4 });
  }
}

/** Gilt openwork carving filling a pixel rectangle. */
export function gilt(G, x0, y0, x1, y1, z, R, density = 1) {
  const cols = ['#c99a2e', '#dcb24a', '#a8791f', '#c99a2e', '#b8321f', '#1d7a55'];
  const n = Math.round((x1 - x0) * (y1 - y0) / 190 * density);
  for (let i = 0; i < n; i++) {
    const x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0), r = 5 + R() * 7;
    G.add(new THREE.TorusGeometry(M(r, z), M(2.6, z), 5, 9, 3.5 + R() * 2.5), R.pick(cols), { at: P(x, y, z + R() * 0.08), rot: [0, 0, R() * 6.283] });
  }
}

/** A stack of stepped bracket arms under an eave. */
export function bracket(F, G, px, py, z, R) {
  const [x, y] = P(px, py, z);
  for (let i = 0; i < 3; i++) {
    const w = M(34 + (2 - i) * 22, z), h = M(13, z);
    F.rbox(w, h, 0.35 + (2 - i) * 0.18, i % 2 ? '#1d5a8a' : '#8e2418', { at: [x, y - M(i * 17, z), z + (2 - i) * 0.09] });
    for (const d of [-1, 1]) G.ball(M(7, z), '#d6a634', { at: [x + d * w / 2, y - M(i * 17, z), z + 0.3], detail: 1 });
  }
  gilt(G, px - 30, py - 8, px + 30, py + 44, z + 0.45, R, 1.3);
}
