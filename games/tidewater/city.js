// New York style buildings, generated in code: textured masonry, dense window grids,
// storefronts, fire escapes, cornices and rooftop water tanks. A lot is 4x4 units; fronts face +z.
import * as THREE from 'three';
import { Forge } from '../../engine/forge.js';
import { Signs } from '../../engine/signs.js';

const FH = 0.52;
const pane = new THREE.PlaneGeometry(1, 1), SKY = new THREE.Color('#6f879e');
const BRICK = ['#8a4b3a', '#70392e', '#9a6a4c', '#b59a78', '#6b5648', '#a7795a'];
const STONE = ['#c2b49a', '#b3a891', '#d0c7b4', '#9d9484'];
const BROWN = ['#6e4a3a', '#7d5443', '#5f463c', '#8f6a52'];
const IRON = ['#d8d2c4', '#a9a49a', '#5d6660', '#8b3f34', '#c7b79a'];
const GLASS = ['#1d2731', '#232b30', '#2a343d', '#18202a'];
const AWNING = ['#5c1f22', '#1f3d2f', '#1d2a44', '#2b2b2b', '#7a5a24'];
const DARK = '#1c1e20', TAR = '#3b3a39', CONC = '#8d8a83';

/** Every side of a w x d block: [rotation, distance from centre, width]. */
const sides = (w, d) => [[0, d / 2, w], [Math.PI, d / 2, w], [Math.PI / 2, w / 2, d], [-Math.PI / 2, w / 2, d]];
const on = ([a, off], u, y, out = 0, cx = 0, cz = 0) =>
  [cx + Math.cos(a) * u + Math.sin(a) * (off + out), y, cz - Math.sin(a) * u + Math.cos(a) * (off + out)];

function quad(f, side, u, y, out, w, h, color, c, o = {}) {
  f.add(pane, color, { at: on(side, u, y, out, c[0], c[1]), rot: [0, side[0], 0], scale: [w, h, 1], ...o });
}
function slab(f, side, u, y, out, w, h, depth, color, c, o = {}) {
  f.box(w, h, depth, color, { at: on(side, u, y, out + depth / 2, c[0], c[1]), rot: [0, side[0], 0], ...o });
}

/** A ledge seen only from outside: one quad, tipped so its top catches the sun. */
function ledge(f, side, u, y, out, w, h, color, c, tilt = -0.9, o = {}) {
  f.add(pane, color, { at: on(side, u, y, out, c[0], c[1]), rot: [tilt, side[0], 0], order: 'YXZ', scale: [w, h, 1], ...o });
}

/** Punched window grid: stone surround, glass with blinds and lamps, sills, the odd air conditioner. */
function grid(f, R, w, d, { y0, floors, fh = FH, bay = 0.42, ww = 0.55, wh = 0.62, trim, lintel = true, ac = 0.08, c = [0, 0] }) {
  const glass = R.pick(GLASS);
  for (const side of sides(w, d)) {
    const n = Math.max(1, Math.floor((side[2] - 0.12) / bay)), step = (side[2] - 0.12) / n;
    for (let fl = 0; fl < floors; fl++) for (let i = 0; i < n; i++) {
      const u = -side[2] / 2 + 0.06 + step * (i + 0.5), y = y0 + fl * fh + fh * 0.52;
      const W = step * ww, H = fh * wh, lit = R() < 0.3;
      quad(f, side, u, y, 0.012, W + 0.05, H + 0.05, trim, c);
      const tone = new THREE.Color(glass).lerp(SKY, R() * R() * 0.55);
      quad(f, side, u, y, 0.024, W, H, tone, c, { gloss: 0.55, glow: lit ? 0.35 + R() * 0.6 : 0 });
      if (R() < 0.3) { const b = H * (0.2 + R() * 0.45); quad(f, side, u, y + (H - b) / 2, 0.034, W, b, R.pick(['#b9b0a0', '#8d8a80', '#d6d0c0', '#6f6a60']), c); }
      quad(f, side, u, y, 0.04, 0.012, H, DARK, c);
      ledge(f, side, u, y - H / 2 - 0.02, 0.04, W + 0.08, 0.055, trim, c);
      if (lintel) ledge(f, side, u, y + H / 2 + 0.035, 0.035, W + 0.08, 0.055, trim, c, 0.35);
      if (R() < ac) {
        ledge(f, side, u, y - H / 2 + 0.05, 0.11, W * 0.7, 0.1, '#8f9088', c, 0);
        ledge(f, side, u, y - H / 2 + 0.1, 0.055, W * 0.7, 0.12, '#b9bab2', c, -Math.PI / 2);
      }
    }
  }
}

function cornice(f, w, d, y, color, c = [0, 0], big = 1) {
  f.box(w + 0.1 * big, 0.07, d + 0.1 * big, color, { at: [c[0], y, c[1]] });
  f.box(w + 0.2 * big, 0.08, d + 0.2 * big, color, { at: [c[0], y + 0.07, c[1]] });
  for (const side of sides(w, d)) for (let u = -side[2] / 2 + 0.1; u < side[2] / 2; u += 0.2) ledge(f, side, u, y - 0.07, 0.04 * big, 0.07, 0.11, color, c, 0.6);
}

/** Flat tar roof with parapet, plant, stair bulkhead and, often, a wooden water tank. */
function roof(f, R, w, d, y, wall, c = [0, 0], tank = 0.6) {
  f.box(w - 0.08, 0.03, d - 0.08, TAR, { at: [c[0], y, c[1]], mat: 'concrete' });
  for (const side of sides(w, d)) slab(f, side, 0, y, -0.08, side[2], 0.16, 0.08, wall.color, c, { mat: wall.mat });
  const spot = () => [c[0] + (R() - 0.5) * (w - 1), c[1] + (R() - 0.5) * (d - 1)];
  const [bx, bz] = spot();
  f.box(0.6, 0.45, 0.7, wall.color, { at: [bx, y, bz], mat: wall.mat });
  for (let i = 0; i < 4; i++) { const [x, z] = spot(); f.box(0.2 + R() * 0.35, 0.12 + R() * 0.16, 0.2 + R() * 0.3, R.pick(['#9b9d9c', '#6f7274', '#b4b2aa']), { at: [x, y, z], mat: 'metal' }); }
  for (let i = 0; i < 3; i++) { const [x, z] = spot(); f.cyl(0.025, 0.025, 0.2 + R() * 0.3, DARK, { at: [x, y, z], seg: 6 }); }
  if (R() < tank) {
    const [x, z] = spot(), r = 0.3 + R() * 0.12;
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) f.box(0.04, 0.45, 0.04, DARK, { at: [x + dx * r * 0.6, y, z + dz * r * 0.6] });
    f.cyl(r, r, 0.6, '#6d5540', { at: [x, y + 0.45, z], mat: 'planks', tile: 0.6, seg: 14 });
    for (const h of [0.52, 0.72, 0.93]) f.cyl(r + 0.012, r + 0.012, 0.025, DARK, { at: [x, y + h, z], seg: 14 });
    f.cone(r + 0.06, 0.24, '#4a4540', { at: [x, y + 1.05, z], seg: 14 });
  }
}

function fireEscape(f, R, side, u, floors, fh, y0, c = [0, 0]) {
  const col = R.pick(['#17191a', '#17191a', '#4a2a22', '#2c3a33']);
  for (let fl = 1; fl < floors; fl++) {
    const y = y0 + fl * fh + 0.05;
    slab(f, side, u, y, 0, 0.95, 0.025, 0.22, col, c);
    slab(f, side, u, y + 0.16, 0.21, 0.95, 0.018, 0.018, col, c);
    for (let k = -3; k <= 3; k++) ledge(f, side, u + k * 0.155, y + 0.095, 0.22, 0.014, 0.15, col, c, 0);
    if (fl < floors - 1) {
      const dir = fl % 2 ? 1 : -1, len = Math.hypot(0.6, fh);
      f.box(len, 0.025, 0.1, col, { at: on(side, u, y + fh / 2, 0.11, c[0], c[1]), rot: [0, side[0], dir * Math.atan2(fh, 0.6)] });
    }
  }
}

/** Ground floor shops: dark glazing, doors, awnings, lettered sign boards. */
function shops(f, S, R, w, d, { h = 0.62, c = [0, 0], all = false, base = '#3a3835' } = {}) {
  sides(w, d).forEach((side, s) => {
    if (s === 1 && !all) return;
    const n = Math.max(1, Math.round(side[2] / 1.2)), step = side[2] / n;
    for (let i = 0; i < n; i++) {
      const u = -side[2] / 2 + step * (i + 0.5), W = step - 0.14;
      quad(f, side, u, h / 2, 0.014, step - 0.03, h, R.pick([base, '#23302b', '#4a2b24', '#20242c', '#6b6458']), c);
      quad(f, side, u, 0.24, 0.026, W, 0.38, '#2b3438', c, { gloss: 0.5, glow: 0.55 });
      for (let k = -1; k <= 1; k++) quad(f, side, u + k * W / 4, 0.24, 0.036, 0.018, 0.38, DARK, c);
      S.add(R.int(0, S.count - 1), { at: on(side, u, h - 0.09, 0.045, c[0], c[1]), rot: side[0], w: W, h: 0.15 });
      if (R() < 0.55) {
        const col = R.pick(AWNING);
        f.box(W, 0.02, 0.3, col, { at: on(side, u, 0.42, 0.17, c[0], c[1]), rot: [0.35, side[0], 0], order: 'YXZ', mat: 'fabric' });
      }
    }
  });
}

/** The lot: a concrete pavement slab so buildings never stand on grass. */
function lot(f) { f.box(4, 0.1, 4, CONC, { mat: 'concrete', tile: 1 }); }
const masonry = (R, stone = 0.3) => R() < stone ? { mat: 'concrete', color: R.pick(STONE) } : { mat: 'brick', color: R.pick(BRICK) };
function mass(f, w, d, y, h, m, c = [0, 0]) { f.box(w, h, d, m.color, { at: [c[0], y, c[1]], mat: m.mat, tile: 0.8 }); }

const KINDS = {
  brownstone(f, S, R) {
    for (let k = 0; k < 3; k++) {
      const w = 1.26, c = [(k - 1) * 1.27, 0.15], floors = R.int(3, 5), h = floors * FH + 0.25;
      const m = R() < 0.6 ? { mat: 'plaster', color: R.pick(BROWN) } : { mat: 'brick', color: R.pick(BRICK) };
      mass(f, w, 3.3, 0.1, h, m, c);
      grid(f, R, w, 3.3, { y0: 0.35, floors, trim: R.pick(['#8c7c6a', '#b7a88f', '#5d4a40']), bay: 0.4, wh: 0.66, c });
      for (let s = 0; s < 4; s++) f.box(0.4, 0.075, 0.08 * (4 - s), '#6f635a', { at: [c[0] + 0.3, 0.1 + s * 0.075, 1.8 + 0.04 * (4 - s)], mat: 'stone' });
      quad(f, [0, 1.65, w], 0.3, 0.6, 0.05, 0.26, 0.42, '#2a1a14', c);
      f.box(0.4, 0.12, 0.012, DARK, { at: [c[0] - 0.33, 0.1, 1.98] });
      cornice(f, w, 3.3, h + 0.03, R.pick(['#4b3a30', '#2f3b34', '#8c7c6a']), c, 0.5);
      roof(f, R, w, 3.3, h + 0.1, m, c, 0.15);
    }
  },
  tenement(f, S, R) {
    const m = masonry(R, 0.12), floors = R.int(5, 7), h = 0.7 + floors * FH, w = 3.7, trim = R.pick(['#bfae90', '#d3cab6', '#7d6a58']);
    mass(f, w, w, 0.1, h, m);
    shops(f, S, R, w, w);
    cornice(f, w, w, 0.72, trim, [0, 0], 0.5);
    grid(f, R, w, w, { y0: 0.8, floors, trim, ac: 0.16 });
    for (const s of [0, R.pick([2, 3])]) fireEscape(f, R, sides(w, w)[s], R.pick([-0.9, 0, 0.9]), floors, FH, 0.8);
    cornice(f, w, w, h + 0.05, R.pick(['#3f342c', trim, '#2f3b34']));
    roof(f, R, w, w, h + 0.2, m, [0, 0], 0.55);
  },
  prewar(f, S, R) {
    const m = masonry(R, 0.3), stone = { mat: 'concrete', color: R.pick(STONE) }, floors = R.int(9, 13), w = 3.7;
    mass(f, w, w, 0.1, 1.5, stone);
    shops(f, S, R, w, w, { h: 0.66 });
    grid(f, R, w, w, { y0: 0.85, floors: 1, trim: '#8d826d' });
    cornice(f, w, w, 1.42, stone.color);
    const h = 1.57 + floors * FH;
    mass(f, w - 0.1, w - 0.1, 1.57, h - 1.57, m);
    grid(f, R, w - 0.1, w - 0.1, { y0: 1.57, floors, trim: stone.color, bay: 0.46 });
    cornice(f, w - 0.1, w - 0.1, h - FH, stone.color, [0, 0], 0.6);
    cornice(f, w - 0.1, w - 0.1, h + 0.02, stone.color, [0, 0], 1.3);
    roof(f, R, w - 0.1, w - 0.1, h + 0.17, m, [0, 0], 0.85);
  },
  restower(f, S, R) {
    const m = R() < 0.6 ? { mat: 'brick', color: R.pick(BRICK) } : { mat: 'concrete', color: R.pick(['#aaa59b', '#c6bfb0', '#77716a']) };
    const low = R.int(14, 19), up = R.int(8, 14), h1 = 0.75 + low * FH, h2 = h1 + up * FH, trim = R.pick(['#c9c1b0', '#8f8676']);
    mass(f, 3.6, 3.6, 0.1, h1, m);
    shops(f, S, R, 3.6, 3.6);
    grid(f, R, 3.6, 3.6, { y0: 0.82, floors: low, trim, bay: 0.5, lintel: false, ac: 0.12 });
    cornice(f, 3.6, 3.6, h1 + 0.02, trim);
    mass(f, 2.8, 2.8, h1, h2 - h1 + 0.2, m);
    grid(f, R, 2.8, 2.8, { y0: h1 + 0.2, floors: up, trim, bay: 0.5, lintel: false });
    cornice(f, 2.8, 2.8, h2 + 0.22, trim);
    roof(f, R, 3.6, 3.6, h1 + 0.1, m, [0, 0], 0);
    roof(f, R, 2.8, 2.8, h2 + 0.37, m, [0, 0], 0.8);
  },
  retail(f, S, R) {
    const m = masonry(R, 0.3), floors = R.int(1, 3), h = 0.82 + floors * FH, trim = R.pick(['#bfae90', '#77706a', '#d3cab6']);
    mass(f, 3.7, 3.7, 0.1, h, m);
    shops(f, S, R, 3.7, 3.7, { h: 0.74, all: true });
    grid(f, R, 3.7, 3.7, { y0: 0.88, floors, trim, bay: 0.55, ww: 0.7 });
    cornice(f, 3.7, 3.7, h + 0.05, trim);
    roof(f, R, 3.7, 3.7, h + 0.2, m, [0, 0], 0.3);
    if (R() < 0.6) {
      for (const x of [-0.8, 0.8]) f.box(0.05, 0.7, 0.05, DARK, { at: [x, h + 0.2, 1.5] });
      f.box(2.4, 0.9, 0.05, DARK, { at: [0, h + 0.55, 1.52] });
      S.add(R.int(0, S.count - 1), { at: [0, h + 1, 1.552], w: 2.3, h: 0.8 });
    }
  },
  loft(f, S, R) {
    const m = R() < 0.5 ? { mat: 'concrete', color: R.pick(IRON) } : { mat: 'brick', color: R.pick(BRICK) };
    const floors = R.int(6, 9), fh = 0.62, h = 0.85 + floors * fh, w = 3.7, trim = m.mat === 'concrete' ? m.color : '#c3b8a2';
    mass(f, w, w, 0.1, h, m);
    shops(f, S, R, w, w, { h: 0.74 });
    grid(f, R, w, w, { y0: 0.92, floors, fh, trim, bay: 0.46, ww: 0.7, wh: 0.74, ac: 0.03 });
    for (let fl = 0; fl <= floors; fl += 1) f.box(w + 0.08, 0.04, w + 0.08, trim, { at: [0, 0.9 + fl * fh, 0] });
    for (const side of sides(w, w)) for (let k = 0; k <= 4; k++) slab(f, side, -w / 2 + 0.05 + k * (w - 0.1) / 4, 0.85, 0, 0.09, h - 0.8, 0.07, trim, [0, 0], { mat: 'concrete' });
    fireEscape(f, R, sides(w, w)[0], R.pick([-0.9, 0.9]), floors, fh, 0.9);
    cornice(f, w, w, h + 0.1, trim, [0, 0], 1.6);
    roof(f, R, w, w, h + 0.25, m, [0, 0], 0.7);
  },
  /** Limestone office with setbacks; with a spire it is the deco skyscraper. */
  deco(f, S, R, { tiers, spire }) {
    const color = R.pick(['#c2b49a', '#b7ad9c', '#cfc5b0', '#a5917a', '#8f6f5c']), m = { mat: 'concrete', color }, trim = color;
    let w = 3.7, y = 0.1;
    mass(f, w, w, y, 1.6, m);
    shops(f, S, R, w, w, { h: 0.8, base: '#2a2826' });
    grid(f, R, w, w, { y0: 0.98, floors: 1, trim: DARK, bay: 0.55, ww: 0.75 });
    cornice(f, w, w, 1.6, trim);
    y = 1.75;
    for (let t = 0; t < tiers.length; t++) {
      const floors = tiers[t], h = floors * FH + 0.1;
      mass(f, w, w, y, h, m);
      grid(f, R, w, w, { y0: y + 0.05, floors, trim: DARK, bay: 0.34, ww: 0.6, wh: 0.72, lintel: false, ac: 0 });
      for (const side of sides(w, w)) { const n = Math.floor(w / 0.68); for (let k = 0; k <= n; k++) slab(f, side, -w / 2 + 0.05 + k * (w - 0.1) / n, y, 0, 0.07, h + 0.12, 0.09, color, [0, 0], { mat: 'concrete' }); }
      cornice(f, w, w, y + h, trim, [0, 0], 0.5);
      y += h + 0.15;
      if (t < tiers.length - 1) { roof(f, R, w, w, y - 0.1, m, [0, 0], 0); w *= 0.76; }
    }
    roof(f, R, w, w, y - 0.05, m, [0, 0], spire ? 0 : 0.7);
    if (spire) {
      for (const [s, hh] of [[0.7, 0.8], [0.45, 1.4], [0.22, 2]]) f.box(w * s, hh, w * s, color, { at: [0, y - 0.05, 0], mat: 'concrete' });
      f.cone(w * 0.16, 1.2, '#8f969b', { at: [0, y + 1.95, 0], seg: 4, mat: 'metal' });
      f.cyl(0.015, 0.03, 1.6, '#c9ccce', { at: [0, y + 3, 0], seg: 6 });
      f.ball(0.05, '#ff5a40', { at: [0, y + 4.55, 0], glow: 1 });
    }
  },
  /** Dark curtain wall: every floor a strip of separate panes between mullions. */
  glass(f, S, R) {
    const tint = R.pick(['#26333f', '#1c2024', '#2f3d3c', '#3a4550', '#3b3128']), frame = R.pick(['#15181a', '#8d9396', '#4a4f53']);
    const floors = R.int(30, 42), w = R.pick([2.9, 3.2, 3.5]), d = R.pick([2.9, 3.2]), y0 = 1.3, h = floors * 0.5;
    f.box(3.7, 1.2, 3.7, '#57544f', { at: [0, 0.1, 0], mat: 'stone' });
    shops(f, S, R, 3.7, 3.7, { h: 0.85, base: '#1d1f22' });
    cornice(f, 3.7, 3.7, 1.2, '#57544f', [0, 0], 0.4);
    f.box(w - 0.04, h, d - 0.04, tint, { at: [0, y0, 0], gloss: 0.6 });
    for (const side of sides(w, d)) {
      const n = Math.floor(side[2] / 0.4), step = side[2] / n;
      for (let fl = 0; fl < floors; fl++) for (let i = 0; i < n; i++) {
        const u = -side[2] / 2 + step * (i + 0.5), lit = R() < 0.22;
        const shade = new THREE.Color(tint).multiplyScalar(0.75 + R() * 0.55);
        quad(f, side, u, y0 + fl * 0.5 + 0.3, 0.012, step - 0.02, 0.36, shade, [0, 0], { gloss: 0.5 + R() * 0.15, glow: lit ? 0.3 + R() * 0.5 : 0 });
      }
      for (let i = 0; i <= n; i++) slab(f, side, -side[2] / 2 + i * step, y0, 0, 0.025, h, 0.045, frame, [0, 0]);
      for (let fl = 0; fl <= floors; fl++) slab(f, side, 0, y0 + fl * 0.5 + 0.02, 0, side[2], 0.08, 0.025, frame, [0, 0]);
    }
    roof(f, R, w, d, y0 + h, { mat: 'metal', color: '#777c80' }, [0, 0], 0);
    f.box(w * 0.55, 0.7, d * 0.55, '#6d7175', { at: [0, y0 + h, 0], mat: 'metal' });
    f.cyl(0.02, 0.03, 1.8, '#b9bcbe', { at: [w * 0.15, y0 + h + 0.7, 0], seg: 6 });
  },
  warehouse(f, S, R, { floors }) {
    const m = { mat: R.pick(['brick', 'brick', 'concrete']), color: R.pick(['#7a4536', '#8d6a52', '#77736c', '#5d4238']) }, h = 0.8 + floors * 0.68;
    mass(f, 3.7, 3.4, 0.1, h, m, [0, -0.1]);
    grid(f, R, 3.7, 3.4, { y0: 0.9, floors, fh: 0.68, trim: '#4a4742', bay: 0.62, ww: 0.72, c: [0, -0.1], ac: 0.02 });
    for (let k = -1; k <= 1; k++) {
      quad(f, [0, 1.6, 3.7], k * 1.15, 0.4, 0.015, 0.9, 0.6, '#5c6266', [0, 0], { mat: 'metal' });
      f.box(1, 0.1, 0.25, '#4a4742', { at: [k * 1.15, 0.72, 1.7] });
    }
    S.add(R.int(0, S.count - 1), { at: [0, 0.95, 1.63], w: 1.8, h: 0.24 });
    cornice(f, 3.7, 3.4, h + 0.05, '#6a5c50', [0, -0.1], 0.5);
    roof(f, R, 3.7, 3.4, h + 0.2, m, [0, -0.1], 0.7);
    f.cyl(0.09, 0.11, 3.6 - h - 0.2, '#5b5550', { at: [1.1, h + 0.2, 1.3], mat: 'metal' });
  },
};

/** zone[1|2|3][level] = [geometry...]; geometry.userData.signs holds its lettering. */
export function buildCity(R) {
  const make = (kind, opts) => {
    const f = new Forge(), S = new Signs();
    lot(f);
    KINDS[kind](f, S, R, opts);
    const g = f.build();
    g.userData.signs = S.build();
    return g;
  };
  const many = (n, kind, opts) => Array.from({ length: n }, () => make(kind, typeof opts === 'function' ? opts() : opts));
  const offices = () => ({ tiers: [R.int(9, 12), R.int(5, 8), R.int(3, 5)], spire: false });
  const deco = () => ({ tiers: [R.int(14, 18), R.int(10, 13), R.int(7, 10), R.int(4, 6)], spire: true });
  return {
    1: { 1: many(5, 'brownstone'), 2: many(6, 'tenement'), 3: many(6, 'prewar'), 4: many(5, 'restower') },
    2: { 1: many(6, 'retail'), 2: many(5, 'loft'), 3: many(4, 'deco', offices), 4: [...many(2, 'deco', deco), ...many(4, 'glass')] },
    3: { 1: many(3, 'warehouse', { floors: 2 }), 2: many(3, 'warehouse', { floors: 3 }), 3: many(3, 'warehouse', { floors: 4 }) },
  };
}
