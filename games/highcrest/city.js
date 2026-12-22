// Downtown towers, hill houses, trees and the summit tower. Looks only.
import * as THREE from 'three';
import { Forge, forgeMaterial } from '../../engine/forge.js';
import { rng } from '../../engine/rng.js';
import { track, HALF, place } from './track.js';
import { nearRoad, SHORE, SUMMIT } from './terrain.js';

const c = new THREE.Color();
const FACES = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]];

/** Flat panes written straight into typed arrays: far quicker than one Forge part per window. */
function panes() {
  const pos = [], nor = [], col = [], glow = [], surf = [], uv = [];
  return {
    quad(cx, cy, cz, [nx, , nz], w, h, color, lit, gloss) {
      const rx = nz * w / 2, rz = -nx * w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
      c.set(color);
      for (const [a, y] of [[-1, y0], [1, y0], [1, y1], [-1, y0], [1, y1], [-1, y1]]) {
        pos.push(cx + rx * a, y, cz + rz * a); nor.push(nx, 0, nz); col.push(c.r, c.g, c.b);
        glow.push(lit); surf.push(0, gloss); uv.push(0, 0);
      }
    },
    build() {
      const g = new THREE.BufferGeometry();
      for (const [name, data, size] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['glow', glow, 1], ['layer', surf, 2], ['uv', uv, 2]])
        g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
      return g;
    }
  };
}

const SKIN = { '#b8735a': 'brick', '#a4604a': 'brick', '#e8ddc8': 'plaster', '#e9c9a6': 'plaster', '#c9d8d2': 'plaster', '#e3b9ad': 'plaster', '#b9c6d8': 'plaster', '#f0e3b2': 'plaster', '#a9a59c': 'concrete', '#d8d4ca': 'concrete', '#b5533f': 'rooftile', '#6a4a3a': 'rooftile', '#565e6c': 'rooftile', '#5b4433': 'bark' };

export function buildCity(scene, ground) {
  const R = rng(9001), chunks = new Map();
  const pick = (list) => list[Math.floor(R() * list.length)];
  const chunk = (x, z) => {
    const key = Math.floor(x / 160) + ':' + Math.floor(z / 160);
    if (!chunks.has(key)) chunks.set(key, { f: new Forge(SKIN), g: panes() });
    return chunks.get(key);
  };
  const clear = (x, z, radius) => {
    const n = nearRoad(x, z), stands = n.s > track.length - 75 || n.s < 45;
    return n.d > HALF + (stands ? 16 : 6.5) + radius && z < SHORE - 22 - radius && Math.hypot(x - SUMMIT.x, z - SUMMIT.z) > 24 + radius;
  };
  const footing = (x, z, w, d) => {
    const h = [ground(x, z), ground(x - w / 2, z - d / 2), ground(x + w / 2, z - d / 2), ground(x - w / 2, z + d / 2), ground(x + w / 2, z + d / 2)];
    return [Math.min(...h), Math.max(...h)];
  };
  function grid(g, x, z, w, d, y0, floors, floorH, bay, ww, wh, glass, lit, gloss) {
    for (const n of FACES) {
      const span = n[2] ? w : d, off = (n[2] ? d : w) / 2 + 0.03, cols = Math.max(2, Math.round(span / bay));
      for (let f = 0; f < floors; f++) {
        const office = R() < 0.12;
        for (let k = 0; k < cols; k++) {
          const u = (k + 0.5) / cols * span - span / 2;
          g.quad(x + n[0] * off + (n[2] ? u : 0), y0 + f * floorH + floorH * 0.55, z + n[2] * off + (n[0] ? u : 0), n, span / cols * ww, floorH * wh, glass,
            R() < (office ? 0.85 : lit) ? 0.4 + R() * 0.6 : 0, gloss);
        }
      }
    }
  }

  function tower(x, z, w, d, h) {
    const { f, g } = chunk(x, z), [lo, hi] = footing(x, z, w, d), base = hi + 0.1, style = R();
    const stone = pick(['#a9a59c', '#d8d4ca', '#b8735a', '#e8ddc8']);
    f.box(w + 0.8, base + 5 - lo + 1, d + 0.8, '#4a4d55', { at: [x, lo - 1, z] });          // lobby plinth
    grid(g, x, z, w + 0.8, d + 0.8, base + 0.3, 1, 4.4, 3, 0.8, 0.8, '#ffe2ae', 0.95, 0.2);  // shop windows
    f.box(w + 1.4, 0.35, d + 1.4, '#2e3138', { at: [x, base + 5, z] });
    let y = base + 5.3, sw = w, sd = d;
    const tiers = h > 55 ? (R() < 0.5 ? 3 : 2) : h > 30 && R() < 0.5 ? 2 : 1;
    for (let t = 0; t < tiers; t++) {
      const th = (h - 5) * (tiers === 1 ? 1 : tiers === 2 ? [0.68, 0.32][t] : [0.55, 0.3, 0.15][t]);
      const floors = Math.max(2, Math.floor(th / 3.3)), fh = th / floors;
      if (style < 0.55) { // glass curtain wall
        const glass = pick(['#6f98ad', '#47708f', '#8fb3bd', '#3d5566', '#b39a78', '#5f8f86']);
        f.box(sw, th, sd, '#59606b', { at: [x, y, z], gloss: 0.3 });
        grid(g, x, z, sw, sd, y, floors, fh, 2.3, 0.92, 0.86, glass, 0.22, 0.95);
      } else { // masonry with punched windows
        f.box(sw, th, sd, stone, { at: [x, y, z] });
        grid(g, x, z, sw, sd, y, floors, fh, 2.7, 0.52, 0.62, '#34495c', 0.34, 0.85);
      }
      y += th;
      f.box(sw + 0.5, 0.6, sd + 0.5, style < 0.55 ? '#c6c9cf' : '#8d8a83', { at: [x, y, z] });
      y += 0.6; sw *= 0.76; sd *= 0.76;
    }
    const top = sw / 0.76;
    f.box(top * 0.35, 2.2, top * 0.3, '#6c6f76', { at: [x + top * 0.15, y, z] });
    if (R() < 0.45) f.cyl(1.2, 1.2, 2.4, '#7a5b43', { at: [x - top * 0.22, y + 0.6, z - 1] }).cone(1.4, 0.9, '#4a3a2e', { at: [x - top * 0.22, y + 3, z - 1] });
    if (h > 62) {
      f.cyl(0.16, 0.34, 12, '#c9ccd2', { at: [x, y, z], seg: 6 });
      f.ball(0.55, '#ff3020', { at: [x, y + 12, z], glow: 1 });
    }
  }

  function house(x, z, w, d) {
    const { f, g } = chunk(x, z), [lo, hi] = footing(x, z, w, d), floors = 2 + Math.floor(R() * 3), h = floors * 3, base = hi + 0.1;
    const wall = pick(['#e8ddc8', '#e9c9a6', '#c9d8d2', '#e3b9ad', '#b9c6d8', '#f0e3b2', '#b8735a', '#a4604a']);
    f.box(w, base + h - lo + 1, d, wall, { at: [x, lo - 1, z] });
    grid(g, x, z, w, d, base, floors, 3, 2.5, 0.42, 0.55, '#3b4f62', 0.32, 0.7);
    f.box(w + 0.5, 0.25, d + 0.5, '#f4f0e6', { at: [x, base + h, z] });
    if (R() < 0.7) f.gable(w + 0.6, 1.6 + R() * 1.6, d + 0.6, pick(['#b5533f', '#6a4a3a', '#565e6c']), { at: [x, base + h + 0.25, z] });
    else f.box(w * 0.4, 1.3, d * 0.35, '#8d8a83', { at: [x + w * 0.2, base + h + 0.25, z] });
    if (R() < 0.4) f.box(0.7, 2.4, 0.7, '#a4604a', { at: [x - w * 0.3, base + h + 0.3, z] });
  }

  // city blocks
  const CELL = 21;
  for (let gz = -430; gz < SHORE; gz += CELL) for (let gx = -460; gx <= 460; gx += CELL) {
    const x = gx + (R() - 0.5) * 3, z = gz + (R() - 0.5) * 3, r = Math.hypot(gx, gz);
    const y = ground(x, z), downtown = Math.exp(-(((x + 10) / 150) ** 2 + ((z - 60) / 120) ** 2));
    const far = Math.exp(-(((Math.abs(x) - 330) / 90) ** 2 + ((z - 130) / 150) ** 2));
    if (r > 480) continue;
    if (y < 17 && (R() < 0.25 + downtown || R() < far)) {
      const w = 11 + R() * 5, d = 11 + R() * 5;
      if (clear(x, z, Math.hypot(w, d) * 0.45)) { tower(x, z, w, d, 20 + R() * 24 + Math.max(downtown, far * 0.8) * (25 + R() * R() * 75)); continue; }
    }
    for (const [ox, oz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
      const w = 6 + R() * 3, d = 6 + R() * 2.5;
      if (R() < 0.78 && clear(x + ox, z + oz, Math.hypot(w, d) * 0.45) && !(y > 50 && R() < 0.5)) house(x + ox, z + oz, w, d);
    }
  }

  // trees: along the pavements and on the open slopes
  function tree(x, z, s, y = ground(x, z)) {
    const { f } = chunk(x, z);
    f.cyl(0.2 * s, 0.3 * s, 2.2 * s, '#5b4433', { at: [x, y - 0.2, z], seg: 5 });
    f.ball(1.6 * s, pick(['#4f7a32', '#5d8a3a', '#46702f', '#6d9440']), { at: [x, y + 1.2 * s, z], detail: 1 });
    f.ball(1.1 * s, pick(['#5d8a3a', '#7aa044']), { at: [x + 0.5 * s, y + 2.7 * s, z - 0.3 * s], detail: 0 });
  }
  const at = {};
  for (let s = 50; s < track.length - 80; s += 11) for (const side of [-1, 1]) {
    if (R() < 0.3) continue;
    place(s + (side > 0 ? 5 : 0), side * (HALF + 4.3), at);
    if (nearRoad(at.x, at.z).d > HALF + 3.5) tree(at.x, at.z, 0.8 + R() * 0.4, at.y);
  }
  for (let i = 0; i < 2600; i++) {
    const x = (R() - 0.5) * 900, z = -430 + R() * 690;
    if ((ground(x, z) > 24 || Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 40) && nearRoad(x, z).d > HALF + 8) tree(x, z, 0.9 + R() * 0.9);
  }

  // the white tower on the hilltop
  {
    const { f, g } = chunk(SUMMIT.x, SUMMIT.z), x = SUMMIT.x, z = SUMMIT.z, y = ground(x, z) - 1;
    f.cyl(9, 11, 5, '#d8d4ca', { at: [x, y, z], seg: 24 });
    f.cyl(3.6, 5, 34, '#f3f0e8', { at: [x, y + 5, z], seg: 16 });
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; f.box(0.5, 34, 0.5, '#e4e0d6', { at: [x + Math.cos(a) * 4.4, y + 5, z + Math.sin(a) * 4.4] }); }
    f.cyl(6, 4, 2.4, '#f3f0e8', { at: [x, y + 39, z], seg: 24 });
    f.cyl(5.4, 5.4, 2.6, '#ffdc96', { at: [x, y + 41.4, z], seg: 24, glow: 0.9 });
    f.cyl(6.2, 6.2, 0.6, '#f3f0e8', { at: [x, y + 44, z], seg: 24 });
    f.cone(4.5, 5, '#c8473a', { at: [x, y + 44.6, z], seg: 24 });
    f.cyl(0.1, 0.2, 7, '#c9ccd2', { at: [x, y + 49, z] });
    f.ball(0.45, '#ff3020', { at: [x, y + 56, z], glow: 1 });
  }

  const mat = forgeMaterial({ reflect: 1 });
  for (const { f, g } of chunks.values()) {
    const parts = f.parts;
    const windows = g.build();
    if (windows.attributes.position.count) parts.push(windows);
    if (!parts.length) continue;
    const mesh = new THREE.Mesh(f.build(), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}
