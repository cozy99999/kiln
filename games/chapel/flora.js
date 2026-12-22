import * as THREE from 'three';
import { tube, foliage, line } from '../../engine/kit.js';
import { R, rough } from './masonry.js';
import { height } from './terrain.js';
import { VIEWS, at, onGround } from './kit.js';

/** One small pointed leaf, standing up. */
const leaf = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0.15], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  g.computeVertexNormals();
  return g;
})();
const GREENS = ['#3d4f22', '#4c602a', '#5d7032', '#6e7f3a', '#32431d'];
const CYPRESS = ['#1c2a17', '#24341b', '#2d3f20', '#374a26', '#172313', '#3a3a20'];

/** A cypress: a dark core inside thousands of small upright sprigs. */
export function cypress(F, L, [x, z], r, top, { density = 1, colors = CYPRESS, base = 0.7 } = {}) {
  const y0 = height(x, z) + base, h = top - y0;
  const prof = line([[0, 0.45], [0.12, 0.85], [0.35, 1], [0.6, 0.85], [0.82, 0.52], [1, 0.03]]);
  F.cyl(0.11, 0.2, h * 0.5 + base, '#5a4a3a', { at: [x, height(x, z) - 0.2, z], mat: 'bark' });
  F.add(new THREE.LatheGeometry(Array.from({ length: 14 }, (_, i) => new THREE.Vector2(prof(i / 13) * r * 0.62 + 0.001, i / 13 * h * 0.95)), 10), '#131d0f', { at: [x, y0, z] });
  const phase = R() * 9, n = Math.round(h * r * 760 * density);
  for (let i = 0; i < n; i++) {
    const t = R(), a = R() * Math.PI * 2;
    const bump = 1 + 0.24 * Math.sin(a * 2 + t * 23 + phase) + 0.18 * Math.sin(a * 5 - t * 47);
    const rr = prof(t) * r * bump * R.range(0.55, 1.05), s = R.range(0.08, 0.17) * (R() < 0.04 ? 1.8 : 1);
    L.add(leaf, R.pick(colors), { at: [x + Math.cos(a) * rr, y0 + t * h, z + Math.sin(a) * rr], rot: [R.range(-0.5, 0.5), R() * 3.14, R.range(-0.5, 0.5)], scale: [s * 0.55, s * 1.5, s] });
  }
}
/** Bare branching wood growing from p along d. */
export function twigs(F, p, d, len, r, depth, color = '#8d8478', ends) {
  const n = new THREE.Vector3(...d).normalize();
  const mid = p.map((v, i) => v + n.getComponent(i) * len * 0.5 + R.range(-0.12, 0.12) * len);
  const end = p.map((v, i) => v + n.getComponent(i) * len + R.range(-0.14, 0.14) * len);
  tube(F, [p, mid, end], r, color, { seg: 4, sides: depth > 1 ? 5 : 3, taper: 0.55 });
  if (depth <= 0) { ends?.push(end); return; }
  for (let i = 0; i < 3; i++) twigs(F, i ? mid : end, [n.x + R.range(-0.9, 0.9), n.y + R.range(-0.3, 0.8), n.z + R.range(-0.9, 0.9)], len * R.range(0.55, 0.8), r * 0.5, depth - 1, color, ends);
}
export function bush(L, x, y, z, rx, ry, rz, colors, count, size = 0.09) {
  foliage(L, [x, y, z], [rx, ry, rz], R, { count, size, colors });
}
export function planting(F, L) {
  cypress(F, L, [1.0, -3.0], 1.35, 12.4);
  cypress(F, L, [3.9, -3.6], 1.2, 11.1);
  cypress(F, L, [9.3, -3.0], 1.0, 9.4);
  cypress(F, L, [11.0, -3.8], 1.0, 8.0, { density: 0.7 });
  cypress(F, L, [2.5, -6.5], 0.9, 8.5, { density: 0.5 });
  // the left one has several stems
  cypress(F, L, [-11.8, -6], 1.4, 12.4, { base: 1.2 });
  cypress(F, L, [-12.9, -7.4], 1.0, 8.6, { density: 0.5 });
  for (const dx of [-0.3, 0.25]) tube(F, [[-11.8 + dx, -0.8, -5.9], [-11.8 + dx * 1.8, 1.5, -5.9], [-11.8 + dx * 1.4, 3.5, -6]], 0.08, '#6b5a47', { sides: 5 });
  // the half-bare grey tree: a pale trunk under a tall brush of fine dead twigs and a little dark leaf
  tube(F, [[7.2, -0.5, -3], [7.15, 2.5, -3], [7.3, 5.5, -3.1], [7.2, 8.4, -3]], 0.16, '#a89f91', { taper: 0.85, mat: 'bark' });
  const crown = line([[2.2, 0.7], [3.4, 1.25], [4.9, 1.6], [6.4, 1.2], [7.6, 0.75], [9, 0.2]]), ends = [];
  for (let i = 0; i < 90; i++) {
    const y = R.range(2.2, 8.7), a = R() * Math.PI * 2, out = crown(y);
    const dir = [Math.cos(a), R.range(0.5, 1.5), Math.sin(a) * 0.7];
    twigs(F, [7.2, y, -3], dir, out * R.range(0.7, 1.05), 0.028, 2, R.pick(['#5e564b', '#6f675b', '#4a443b']), ends);
  }
  for (const [x, y, z] of ends) if (R() < 0.22) for (let i = 0; i < 14; i++) L.add(leaf, R.pick(['#27321c', '#333d24', '#424630']), { at: [x + R.range(-0.2, 0.2), y + R.range(-0.25, 0.25), z + R.range(-0.2, 0.2)], rot: [R.range(-0.5, 0.5), R() * 3.14, R.range(-0.5, 0.5)], scale: [0.06, 0.13, 0.08] });
  // the leafy young tree in front of the rubble wall, a little forward of the first cypress
  const G1 = ['#5a7a26', '#74942f', '#47641d', '#90a844', '#35501a'];
  for (const [x, y, z, rx, ry, n] of [[0.5, 3.3, -1.3, 0.7, 1.0, 650], [1.15, 2.4, -1.2, 0.95, 1.0, 900], [0.35, 1.9, -1.1, 0.7, 0.9, 500], [1.45, 1.2, -1.2, 0.85, 0.85, 650], [0.6, 0.7, -1.1, 0.75, 0.7, 500], [1.0, 3.7, -1.4, 0.45, 0.7, 220]]) bush(L, x, y, z, rx, ry, rx * 0.7, G1, n, 0.085);
  for (const x of [0.6, 1.0, 1.4]) tube(F, [[x, -0.3, -1.3], [x + R.range(-0.2, 0.2), 1.2, -1.3], [x + R.range(-0.5, 0.5), 2.8, -1.3]], 0.035, '#73654f', { sides: 4 });
  bush(L, -0.2, 0.25, 0.3, 0.55, 0.5, 0.45, G1, 260, 0.07);
  bush(L, -8.4, height(-8.4, -1) + 0.3, -1, 0.45, 0.45, 0.45, ['#2f3f1d', '#435525', '#56662f', '#283618'], 700, 0.11);
  deadTree(F);
}
/** The twisted dead tree of the porch photograph, traced in that photograph's pixels. */
function deadTree(F) {
  const v = VIEWS.porch;
  const base = onGround(v, 1700, 1560, height) || at(v, 1700, 1560, 9);
  const d = (base[0] - v.pos[0]) * Math.sin(v.yaw) - (base[2] - v.pos[2]) * Math.cos(v.yaw);
  const limb = (pts, r, taper = 0.6, color = '#62594e') => {
    const w = pts.map(([px, py, dd = 0]) => at(v, px, py, d + dd)), rad = r * d / v.f;
    tube(F, w, rad, color, { seg: pts.length * 8, sides: 8, taper, mat: 'bark', tile: 1.3 });
    return w;
  };
  limb([[1700, 1600], [1690, 1420], [1730, 1280], [1715, 1150], [1690, 1090]], 70, 0.45, '#9d968a');
  limb([[1690, 1100], [1640, 900, -0.1], [1560, 700], [1420, 600, 0.1], [1280, 610], [1150, 530, -0.1], [950, 430], [800, 340, 0.1], [650, 140], [520, 190], [400, 230], [310, 385, -0.1]], 46, 0.9);
  limb([[1420, 600, 0.1], [1520, 520], [1600, 460, -0.1], [1700, 330], [1760, 400], [1830, 465]], 24, 0.85);
  limb([[1710, 1130], [1770, 900], [1830, 860, 0.1], [1970, 890], [2100, 940], [2220, 960]], 28, 0.85);
  limb([[1720, 1080], [1700, 900], [1790, 740], [1800, 690]], 22, 0.85);
  // the knot half way up the trunk
  F.ball(52 * d / v.f, '#6b645a', { at: at(v, 1712, 1140, d - 0.04).map((c, i) => c - (i === 1 ? 52 * d / v.f : 0)), mat: 'bark' });
  for (const [px, py, qx, qy] of [[1150, 530, 1010, 250], [950, 430, 900, 620], [800, 340, 560, 380], [650, 140, 700, 40], [400, 230, 250, 180], [1560, 700, 1360, 800], [1700, 330, 1640, 150], [2100, 940, 2150, 790], [1970, 890, 2030, 1030], [520, 190, 470, 330], [1280, 610, 1260, 380], [1600, 460, 1500, 290], [650, 140, 560, 90], [520, 190, 430, 60], [400, 230, 380, 40], [400, 230, 520, 340], [650, 140, 480, 290], [520, 190, 330, 240], [800, 340, 750, 120], [800, 340, 640, 260], [950, 430, 870, 190], [950, 430, 700, 480], [310, 385, 420, 300], [650, 140, 850, 130]]) {
    const a = at(v, px, py, d), b = at(v, qx, qy, d + R.range(-0.4, 0.4));
    twigs(F, a, b.map((c, i) => c - a[i]), Math.hypot(...b.map((c, i) => c - a[i])) * 0.6, 14 * d / v.f, 3, '#6e665b');
  }
  return { base, d };
}
