// Downtown towers, hill houses, trees and the summit tower. Looks only.
import * as THREE from 'three';
import { Forge, forgeMaterial, groundMaterial } from '../../engine/forge.js';
import { pole, wires } from '../../engine/facade.js';
import { house } from './houses.js';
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
  const trees = [], parked = [];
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
        const office = R() < 0.05;
        for (let k = 0; k < cols; k++) {
          const u = (k + 0.5) / cols * span - span / 2;
          g.quad(x + n[0] * off + (n[2] ? u : 0), y0 + f * floorH + floorH * 0.55, z + n[2] * off + (n[0] ? u : 0), n, span / cols * ww, floorH * wh, glass,
            R() < (office ? 0.6 : lit * 0.3) ? 0.4 + R() * 0.6 : 0, gloss);
        }
      }
    }
  }

  function tower(x, z, w, d, h) {
    const { f, g } = chunk(x, z), [lo, hi] = footing(x, z, w, d), base = hi + 0.1, style = R();
    const stone = pick(['#d5d1c6', '#c4c0b6', '#b6ab97', '#d9d3c3', '#9c6f58', '#a3a8ab', '#877f74']);
    f.box(w + 0.8, base + 5 - lo + 1, d + 0.8, '#77746c', { at: [x, lo - 1, z], mat: 'stone' }); // lobby plinth
    grid(g, x, z, w + 0.8, d + 0.8, base + 0.3, 1, 4.4, 3, 0.8, 0.75, '#2a343c', 0.9, 0.9);
    f.box(w + 1.4, 0.35, d + 1.4, '#8b877e', { at: [x, base + 5, z] });
    let y = base + 5.3, sw = w, sd = d;
    const tiers = h > 55 ? (R() < 0.35 ? 3 : R() < 0.5 ? 2 : 1) : h > 30 && R() < 0.3 ? 2 : 1;
    const glassy = style < (h > 50 ? 0.5 : 0.18);
    // the masonry and concrete towers come in three fronts: punched windows, ribbon bands, a deep precast grid
    const front = glassy ? 'glass' : pick(['punched', 'punched', 'ribbon', 'precast']);
    for (let t = 0; t < tiers; t++) {
      const th = (h - 5) * (tiers === 1 ? 1 : tiers === 2 ? [0.72, 0.28][t] : [0.6, 0.28, 0.12][t]);
      const floors = Math.max(2, Math.floor(th / 3.3)), fh = th / floors;
      if (glassy) {
        const glass = pick(['#7d95a6', '#5d7486', '#93a9b3', '#4a5c69', '#8a8578']);
        f.box(sw, th, sd, '#9aa3ab', { at: [x, y, z], gloss: 0.4 });
        grid(g, x, z, sw, sd, y, floors, fh, 2.4, 0.95, 0.8, glass, 0.2, 0.98);
        for (let k = 0; k <= floors; k++) f.box(sw + 0.14, 0.16, sd + 0.14, '#b9bec2', { at: [x, y + k * fh - 0.08, z] });
        for (let u = -sw / 2; u <= sw / 2 + 0.01; u += sw / 5) for (const s of [-1, 1]) f.box(0.1, th, 0.18, '#c6cacd', { at: [x + u, y, z + s * sd / 2] });
        for (let u = -sd / 2; u <= sd / 2 + 0.01; u += sd / 5) for (const s of [-1, 1]) f.box(0.18, th, 0.1, '#c6cacd', { at: [x + s * sw / 2, y, z + u] });
      } else if (front === 'ribbon') {
        const band = pick(['#d8d4c8', '#b9b0a0', '#8f8a82']), glass = pick(['#27343d', '#3b4a50', '#4a4438']);
        f.box(sw, th, sd, '#3a4045', { at: [x, y, z], gloss: 0.5 });
        grid(g, x, z, sw, sd, y, floors, fh, 1.6, 0.94, 0.62, glass, 0.2, 0.97);
        for (let k = 0; k <= floors; k++) f.box(sw + 0.42, fh * 0.36, sd + 0.42, band, { at: [x, y + k * fh - fh * 0.14, z], mat: 'concrete' });
        for (const a of [-1, 1]) for (const b of [-1, 1]) f.box(0.7, th, 0.7, band, { at: [x + a * sw / 2, y, z + b * sd / 2], mat: 'concrete' });
      } else if (front === 'precast') {
        const white = pick(['#e4e1d8', '#d6cfbf', '#c9c9c4']), cell = 2.1;
        f.box(sw, th, sd, '#8d8a83', { at: [x, y, z], mat: 'concrete' });
        grid(g, x, z, sw, sd, y, floors, fh, cell, 0.72, 0.66, '#222d36', 0.25, 0.95);
        for (let k = 0; k <= floors; k++) f.box(sw + 0.8, 0.42, sd + 0.8, white, { at: [x, y + k * fh - 0.2, z], mat: 'concrete' });
        const nx = Math.max(2, Math.round(sw / cell)), nz = Math.max(2, Math.round(sd / cell));
        for (let k = 0; k <= nx; k++) for (const s of [-1, 1]) f.box(0.36, th, 0.42, white, { at: [x - sw / 2 + k * sw / nx, y, z + s * (sd / 2 + 0.2)] });
        for (let k = 0; k <= nz; k++) for (const s of [-1, 1]) f.box(0.42, th, 0.36, white, { at: [x + s * (sw / 2 + 0.2), y, z - sd / 2 + k * sd / nz] });
      } else {
        const bay = 2.3 + R() * 1.1, piers = R() < 0.5;
        f.box(sw, th, sd, stone, { at: [x, y, z], mat: 'concrete' });
        grid(g, x, z, sw, sd, y, floors, fh, bay, 0.46, 0.7, '#2b3945', 0.3, 0.95);
        for (let k = 1; k <= floors; k++) f.box(sw + 0.34, 0.14, sd + 0.34, stone, { at: [x, y + k * fh - 0.1, z] });
        if (piers) {
          const nx = Math.max(2, Math.round(sw / bay)), nz = Math.max(2, Math.round(sd / bay));
          for (let k = 0; k <= nx; k++) for (const s of [-1, 1]) f.box(0.34, th, 0.34, stone, { at: [x - sw / 2 + k * sw / nx, y, z + s * sd / 2] });
          for (let k = 0; k <= nz; k++) for (const s of [-1, 1]) f.box(0.34, th, 0.34, stone, { at: [x + s * sw / 2, y, z - sd / 2 + k * sd / nz] });
        }
      }
      y += th;
      f.box(sw + 0.9, 0.3, sd + 0.9, glassy ? '#c6c9cf' : stone, { at: [x, y, z] });
      f.box(sw + 0.3, 0.8, sd + 0.3, glassy ? '#9aa3ab' : stone, { at: [x, y + 0.3, z] });
      y += 1.1; sw *= 0.76; sd *= 0.76;
    }
    const top = sw / 0.76;
    f.box(top * 0.4, 2.6, top * 0.32, '#a5a29a', { at: [x + top * 0.12, y - 0.3, z], mat: 'concrete' });
    for (let k = 0; k < 4; k++) f.box(1.2 + R(), 0.7 + R() * 0.6, 1 + R(), '#b9bbba', { at: [x + (R() - 0.5) * top * 0.7, y - 0.3, z + (R() - 0.5) * top * 0.7], gloss: 0.3 });
    if (R() < 0.35) {
      const tx = x - top * 0.24, tz = z - top * 0.2;
      for (const [a, b] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) f.cyl(0.08, 0.08, 1.6, '#4a4640', { at: [tx + a, y - 0.3, tz + b] });
      f.cyl(1.2, 1.2, 2.4, '#7a5b43', { at: [tx, y + 1.3, tz], mat: 'planks' }).cone(1.4, 0.8, '#5a4a3c', { at: [tx, y + 3.7, tz] });
    }
    if (h > 62) f.cyl(0.08, 0.2, 9, '#c9ccd2', { at: [x, y + 2, z], seg: 6 });
  }

  // city blocks: two rows of attached houses back to back, with a street between blocks
  const BW = 22, BD = 30, DEPTH = 8.4;
  const streets = [];
  const taken = [];
  const free = (x, z) => !taken.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 56);

  // the houses that line the circuit, fronts to the road
  const lot = {};
  for (const side of [-1, 1]) for (let s = 4, w = 6.4; s < track.length; s += w) {
    w = 5.8 + R() * 1.6;
    if (R() < 0.04) w += 7;
    place(s + w / 2, side * (HALF + 6.6), lot);
    const nx = lot.tz * side, nz = -lot.tx * side, yaw = Math.atan2(nx, nz);
    const bx = lot.x - nx * DEPTH / 2, bz = lot.z - nz * DEPTH / 2;
    if (!clear(bx, bz, -0.4) || !free(bx, bz)) continue;
    if (nearRoad(bx, bz).d < HALF + 9.5) continue;
    taken.push([bx, bz]);
    const { f } = chunk(lot.x, lot.z);
    const y = Math.max(lot.y, ground(lot.x, lot.z)) + 0.1;
    house(f, R, { x: lot.x, y, z: lot.z, yaw, width: w, depth: DEPTH, floors: 2 + Math.floor(R() * 2.4), near: true, drop: 1 + Math.max(0, y - ground(bx, bz)) });
  }

  for (let gz = -430; gz < SHORE; gz += BD) {
    for (let gx = -462; gx <= 462; gx += BW) {
      const x = gx, z = gz, r = Math.hypot(gx, gz);
      if (r > 480) continue;
      const y = ground(x, z), downtown = Math.exp(-(((x + 10) / 150) ** 2 + ((z - 60) / 120) ** 2));
      const far = Math.exp(-(((Math.abs(x) - 330) / 90) ** 2 + ((z - 130) / 150) ** 2));
      if (y < 17 && R() < downtown * 0.75 + far * 0.5 + 0.04) {
        const w = 12 + R() * 6, d = 12 + R() * 6;
        if (clear(x, z, Math.hypot(w, d) * 0.45) && free(x, z)) {
          taken.push([x, z]);
          tower(x, z, w, d, 16 + R() * 18 + Math.max(downtown, far * 0.8) * (14 + R() * R() * 80));
          continue;
        }
      }
      for (const face of [-1, 1]) for (let i = 0; i < 3; i++) {
        const hx = x - 6.4 + i * 6.4, hz = z + face * 4.4;
        if (R() > 0.93 || !clear(hx, hz, 4.2) || !free(hx, hz) || (y > 50 && R() < 0.6)) continue;
        const d = nearRoad(hx, hz).d;
        if (d < HALF + 14) continue;
        const front = hz + face * DEPTH / 2, fy = Math.max(ground(hx, front), ground(hx, hz)) + 0.1;
        house(chunk(hx, hz).f, R, { x: hx, y: fy, z: front, yaw: face > 0 ? 0 : Math.PI, width: 6.4, depth: DEPTH, floors: 2 + Math.floor(R() * 2.3), near: d < 34, drop: 2 + Math.max(0, fy - ground(hx, hz - face * 4)) });
      }
    }
    if (gz + BD / 2 < SHORE - 20) streets.push(gz + BD / 2);
  }

  // back streets between the blocks
  {
    const pos = [], idx = [];
    for (const z of streets) for (let x = -440; x < 440; x += 4) {
      const ok = (a) => nearRoad(a, z).d > HALF + 7 && Math.hypot(a, z) < 470 && ground(a, z) < 48;
      if (!ok(x) || !ok(x + 4)) continue;
      const k = pos.length / 3;
      for (const a of [x, x + 4]) for (const b of [z - 4.6, z + 4.6]) pos.push(a, ground(a, b) + 0.14, b);
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      if (x % 8 === 0 && R() < 0.3 && taken.length) {
        const side = R() < 0.5 ? -1 : 1, pz = z + side * 3.3;
        parked.push({ x: x + 2, y: ground(x + 2, pz) + 0.14, z: pz, yaw: side > 0 ? Math.PI : 0, pitch: Math.atan((ground(x + 4, pz) - ground(x, pz)) / 4) * -side, d: nearRoad(x, pz).d });
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, groundMaterial('asphalt', { color: '#5a5a5c', tile: 6 }));
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // utility poles and wires down every other back street
  for (const z of streets.filter((_, i) => i % 2 === 0)) {
    let last = null;
    for (let x = -300; x <= 300; x += 30) {
      if (nearRoad(x, z - 5).d < HALF + 9 || ground(x, z) > 45) { last = null; continue; }
      const { f } = chunk(x, z), ends = pole(f, [x, ground(x, z - 5) - 0.1, z - 5], { height: 10, yaw: Math.PI / 2 });
      if (last) wires(f, last, ends, { sag: 0.6, r: 0.012 });
      last = ends;
    }
  }

  // trees: along the pavements, in gardens and on the open slopes
  const at = {};
  for (let s = 30; s < track.length - 80; s += 17) for (const side of [-1, 1]) {
    if (R() < 0.35) continue;
    place(s + (side > 0 ? 8 : 0), side * (HALF + 3.9), at);
    if (nearRoad(at.x, at.z).d > HALF + 3.2) trees.push({ x: at.x, y: at.y, z: at.z, s: 0.55 + R() * 0.25, near: true });
  }
  for (let i = 0; i < 4200; i++) {
    const x = (R() - 0.5) * 900, z = -430 + R() * 690, hill = ground(x, z) > 24 || Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 46;
    const d = nearRoad(x, z).d;
    if (d < HALF + 8 || z > SHORE - 14) continue;
    if (hill ? free(x, z) : i % 3 === 0 && free(x, z)) trees.push({ x, y: ground(x, z), z, s: (hill ? 0.9 : 0.6) + R() * 0.7, near: d < 40 });
  }

  // the white tower on the hilltop
  {
    const { f, g } = chunk(SUMMIT.x, SUMMIT.z), x = SUMMIT.x, z = SUMMIT.z, y = ground(x, z) - 1;
    const stone = '#e9e5da', o = { mat: 'concrete', seg: 32 };
    f.cyl(10, 11.5, 4, '#cfc9bb', { at: [x, y, z], ...o });
    f.cyl(8, 8.4, 3, stone, { at: [x, y + 4, z], ...o });
    f.cyl(4.3, 4.9, 34, stone, { at: [x, y + 7, z], ...o });
    for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; f.box(0.55, 33, 0.55, stone, { at: [x + Math.cos(a) * 4.55, y + 7, z + Math.sin(a) * 4.55], rot: [0, -a, 0], mat: 'concrete' }); }
    for (let k = 0; k < 4; k++) for (const h of [13, 22, 31]) { const a = k / 4 * Math.PI * 2 + 0.16; f.box(0.3, 1.8, 0.8, '#232a30', { at: [x + Math.cos(a) * 4.7, y + h, z + Math.sin(a) * 4.7], rot: [0, -a, 0], gloss: 0.8 }); }
    f.cyl(5.2, 4.6, 1.2, stone, { at: [x, y + 40, z], ...o });
    f.cyl(3.4, 3.4, 6.5, '#3a3f44', { at: [x, y + 41, z], seg: 24, glow: 0.25 });
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; f.box(0.9, 5.2, 1.15, stone, { at: [x + Math.cos(a) * 4.5, y + 41.2, z + Math.sin(a) * 4.5], rot: [0, -a, 0], mat: 'concrete' }); }
    f.cyl(5.1, 5.1, 1.3, stone, { at: [x, y + 46.4, z], ...o });
    f.cyl(3.8, 4.4, 2.6, stone, { at: [x, y + 47.7, z], ...o });
    f.cyl(0.08, 0.16, 6, '#8c9096', { at: [x, y + 50.3, z] });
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
  return { trees, parked };
}
