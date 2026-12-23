// Buildings with real depth: walls pierced by recessed windows and doors, frames, sills, hoods, bay windows,
// cornices with dentils, fire escapes, utility poles and wires. Everything is added to a Forge.
//
// A wall is described in its own flat frame: u across (0 = left, seen from outside), v up, d out of the wall.
//   const w = wall(F, { at: [x, y, z], yaw, width: 6, color: '#c8d0d6', mat: 'plaster' });  // at = bottom left corner
//   w.pierce(3.2, [{ u: 0.6, v: 0.9, w: 1.1, h: 1.9 }, ...], { frame: '#f2efe6', lit: 0.3 });   // wall 3.2 m high with openings
//   w.cornice(3.2, { color: '#f2efe6' });
// yaw turns the outward direction: 0 faces +z, Math.PI/2 faces +x.
import * as THREE from 'three';
import { tube } from './kit.js';

export function wall(F, { at, yaw = 0, width, color, mat, tile }) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const point = (u, v, d = 0) => [at[0] + u * cos + d * sin, at[1] + v, at[2] - u * sin + d * cos];
  /** box from (u, v) to (u+w, v+h), standing out to d and going back `deep`. */
  const slab = (u, v, w, h, d, deep, c, o = {}) =>
    F.add(new THREE.BoxGeometry(w, h, deep), c, { ...o, at: point(u + w / 2, v + h / 2, d - deep / 2), rot: [0, yaw, 0] });
  const face = (u, v, w, h, d, c, o = {}) =>
    F.add(new THREE.PlaneGeometry(w, h), c, { ...o, at: point(u + w / 2, v + h / 2, d), rot: [0, yaw, 0] });

  /** One window in an opening of the wall: reveals, frame, sashes, glass, sill and hood. */
  function window(o, { frame = '#f1eee6', trim = frame, glass = '#27333d', depth = 0.18, lit = 0, sill = true, hood = true, rand = Math.random } = {}) {
    const { u, v, w, h } = o, t = 0.07;
    for (const [a, b, c, d] of [[u - 0.02, v, 0.02, h], [u + w, v, 0.02, h], [u, v - 0.02, w, 0.02], [u, v + h, w, 0.02]]) slab(a, b, c, d, 0, depth, color, { mat, tile });
    face(u, v, w, h, -depth, glass, { gloss: 0.95, glow: rand() < lit ? 0.35 + rand() * 0.5 : 0 });
    // a blind or curtain behind some panes keeps rows of windows from looking identical
    if (rand() < 0.45) face(u, v + h * (0.55 + rand() * 0.3), w, h * 0.45 * rand(), -depth + 0.004, rand() < 0.5 ? '#c9bfa8' : '#8f8a80');
    for (const [a, b, c, d] of [[u, v, t, h], [u + w - t, v, t, h], [u, v, w, t], [u, v + h - t, w, t], [u, v + h * 0.5, w, t * 0.8]]) slab(a, b, c, d, -depth + 0.06, 0.06, frame);
    for (const [a, b, c, d] of [[u - 0.1, v, 0.1, h], [u + w, v, 0.1, h]]) slab(a, b, c, d, 0.035, 0.035, trim);
    if (sill) slab(u - 0.14, v - 0.1, w + 0.28, 0.1, 0.13, 0.14, trim);
    if (hood) {
      slab(u - 0.1, v + h, w + 0.2, 0.16, 0.05, 0.05, trim);
      slab(u - 0.18, v + h + 0.16, w + 0.36, 0.08, 0.17, 0.17, trim);
    }
  }

  function door(o, { color: c = '#5a3426', frame = '#f1eee6', depth = 0.35, steps = 0 } = {}) {
    const { u, v, w, h } = o;
    for (const [a, b, cw, ch] of [[u - 0.02, v, 0.02, h], [u + w, v, 0.02, h], [u, v + h, w, 0.02]]) slab(a, b, cw, ch, 0, depth, color, { mat, tile });
    slab(u, v, w, h, -depth + 0.06, 0.06, c, { gloss: 0.25 });
    for (const [a, b] of [[0.12, 0.12], [0.56, 0.12], [0.12, 0.52], [0.56, 0.52]]) slab(u + w * a, v + h * b, w * 0.32, h * 0.3, -depth + 0.085, 0.025, c);
    for (const [a, b, cw, ch] of [[u - 0.14, v, 0.14, h], [u + w, v, 0.14, h], [u - 0.2, v + h, w + 0.4, 0.2]]) slab(a, b, cw, ch, 0.08, 0.08, frame);
    for (let i = 0; i < steps; i++) slab(u - 0.2, v - 0.17 * (i + 1), w + 0.4, 0.17, 0.3 * (i + 1), 0.3 * (i + 1) + 0.1, '#a7a39b');
  }

  /** Slatted roll-up or panelled garage door. */
  function garage(o, { color: c = '#d9d5cb', depth = 0.14 } = {}) {
    const { u, v, w, h } = o, n = Math.max(3, Math.round(h / 0.42));
    for (const [a, b, cw, ch] of [[u - 0.02, v, 0.02, h], [u + w, v, 0.02, h], [u, v + h, w, 0.02]]) slab(a, b, cw, ch, 0, depth, color, { mat, tile });
    for (let i = 0; i < n; i++) slab(u, v + h / n * i + 0.015, w, h / n - 0.03, -depth + 0.05, 0.05, c, { gloss: 0.15 });
    face(u, v, w, h, -depth, '#3a3833');
  }

  /**
   * Wall from v = base to base + height with holes. Each opening: {u, v, w, h, kind: 'window'|'door'|'garage'|'hole'},
   * v measured from the wall's bottom. Extra keys in an opening override style.
   */
  function pierce(height, openings, style = {}, base = 0) {
    const us = [...new Set([0, width, ...openings.flatMap((o) => [o.u, o.u + o.w])])].sort((a, b) => a - b);
    const vs = [...new Set([base, base + height, ...openings.flatMap((o) => [o.v, o.v + o.h])])].sort((a, b) => a - b);
    for (let j = 0; j < vs.length - 1; j++) {
      let from = null; // merge solid cells along the row into one face
      for (let i = 0; i < us.length; i++) {
        const u = (us[i] + us[i + 1]) / 2, v = (vs[j] + vs[j + 1]) / 2;
        const solid = i < us.length - 1 && !openings.some((o) => u > o.u && u < o.u + o.w && v > o.v && v < o.v + o.h);
        if (solid && from === null) from = us[i];
        if (!solid && from !== null) { face(from, vs[j], us[i] - from, vs[j + 1] - vs[j], 0, color, { mat, tile }); from = null; }
      }
    }
    for (const o of openings) {
      if (o.kind === 'door') door(o, { ...style, ...o });
      else if (o.kind === 'garage') garage(o, o);
      else if (o.kind !== 'hole') window(o, { ...style, ...o });
    }
  }

  /** A colour a little darker (k < 1) or lighter, for shadow lines, stains and caps. */
  const tone = (k) => '#' + new THREE.Color(color).multiplyScalar(k).getHexString();

  /**
   * Lap siding (clapboard) over the wall from `base` to base + height, stopping at the openings ({u, v, w, h}).
   * Painted boards read from their shadow lines, which no plank photo gives under pale paint.
   */
  function siding(height, openings = [], { pitch = 0.17, base = 0, d = 0.024, shade = 0.62 } = {}) {
    const dark = tone(shade), tilt = -Math.atan(d / pitch);
    for (let y = base; y < base + height - pitch * 0.5; y += pitch) {
      let spans = [[0, width]];
      for (const o of openings) {
        if (y + pitch <= o.v - 0.12 || y >= o.v + o.h + 0.12) continue;
        spans = spans.flatMap(([a, b]) => [[a, Math.min(b, o.u - 0.1)], [Math.max(a, o.u + o.w + 0.1), b]].filter(([p, q]) => q - p > 0.04));
      }
      for (const [a, b] of spans) {
        F.add(new THREE.PlaneGeometry(b - a, pitch), color, { mat, tile, at: point((a + b) / 2, y + pitch / 2, d / 2), rot: [tilt, yaw, 0], order: 'YXZ' });
        face(a, y, b - a, 0.022, d + 0.002, dark);
      }
    }
  }

  /**
   * A side or back wall that is not a blank plane: windows with frames and sills, a downpipe, meter boxes,
   * a vent, a dirty base. `recess` cuts real openings (near the camera); otherwise the windows are applied flat.
   */
  function service(height, { floors = 2, floorH = 3, base = 0, drop = 0, cols, recess = true, lap = false, trim = '#f1eee6', lit = 0.15, rand = Math.random } = {}) {
    const n = cols ?? Math.max(1, Math.floor(width / 2.8)), openings = [];
    for (let k = 0; k < floors; k++) for (let i = 0; i < n; i++) {
      if (rand() < 0.16) continue; // not every bay has a window
      const small = rand() < 0.22, w = small ? 0.6 : 0.9 + rand() * 0.2, h = small ? 0.7 : 1.35 + rand() * 0.25;
      const u = width * (i + 0.5) / n - w / 2 + (rand() - 0.5) * 0.3, v = base + k * floorH + floorH * 0.3;
      if (v + h < height - 0.3 && u > 0.2 && u + w < width - 0.2) openings.push({ u, v, w, h });
    }
    if (recess) {
      pierce(height + drop, openings, { frame: trim, trim, lit, rand, hood: false, depth: 0.14 }, -drop);
    } else {
      face(0, -drop, width, height + drop, 0, color, { mat, tile });
      for (const { u, v, w, h } of openings) {
        face(u - 0.09, v - 0.09, w + 0.18, h + 0.18, 0.02, trim);
        face(u, v, w, h, 0.035, rand() < 0.3 ? '#6d6a63' : '#242e37', { gloss: 0.95, glow: rand() < lit ? 0.5 : 0 });
        face(u, v + h * 0.48, w, 0.06, 0.045, trim);
        slab(u - 0.12, v - 0.14, w + 0.24, 0.07, 0.09, 0.09, trim);
      }
    }
    if (lap) siding(height, openings);
    face(0, -drop, width, drop + 0.5, 0.03, tone(0.72), { mat: 'concrete' });
    slab(-0.02, height - 0.06, width + 0.04, 0.12, 0.09, 0.1, trim);
    const px = rand() < 0.5 ? 0.12 : width - 0.22;
    slab(px, -drop, 0.09, height + drop - 0.05, 0.14, 0.09, '#8b8a84');
    for (let y = 0.6; y < height - 0.5; y += 2.2) slab(px - 0.03, y, 0.15, 0.05, 0.15, 0.03, '#5f5e59');
    const mx = width * (0.2 + rand() * 0.5);
    for (let i = 0; i < 2; i++) slab(mx + i * 0.42, 0.75, 0.3, 0.42, 0.11, 0.11, '#7e7c74', { gloss: 0.3 });
    slab(mx + 0.13, 1.17, 0.035, 1.6 + rand() * 2, 0.06, 0.035, '#6c6a64');
    slab(width * (0.15 + rand() * 0.65), base + floorH * 0.1, 0.45, 0.22, 0.05, 0.05, '#77756d');
    // rain streaks under some sills
    for (const o of openings) if (rand() < 0.35) face(o.u + rand() * o.w * 0.7, o.v - 0.16 - rand() * 0.7, 0.05 + rand() * 0.08, 0.6, 0.0035, tone(0.86), { mat, tile });
  }

  /** Projecting moulding along the top (or any height), with dentils and brackets. */
  function cornice(v, { color: c = '#f1eee6', out = 0.35, dentils = true, brackets = 0, over = 0.05 } = {}) {
    slab(-over, v - 0.32, width + over * 2, 0.12, 0.05, 0.05, c);
    slab(-over, v - 0.08, width + over * 2, 0.1, out * 0.8, out * 0.8, c);
    slab(-over - 0.04, v + 0.02, width + over * 2 + 0.08, 0.09, out, out, c);
    if (dentils) for (let u = 0.06; u < width - 0.08; u += 0.17) slab(u, v - 0.18, 0.08, 0.1, out * 0.45, out * 0.45, c);
    for (let i = 0; brackets && i <= brackets; i++) {
      const u = (width - 0.12) * i / brackets;
      slab(u, v - 0.5, 0.12, 0.2, out * 0.3, out * 0.3, c); slab(u, v - 0.3, 0.12, 0.22, out * 0.7, out * 0.7, c);
    }
  }

  /** Three-sided bay window standing on the wall, from height v, one window per side per floor. */
  function bay(u, v, { floors = 2, floorH = 3, face: front = 1.4, side = 0.75, out = 0.6, trim = '#f1eee6', style = {}, lap = false } = {}) {
    const flank = Math.sqrt(Math.max(0.01, side * side - out * out)), total = front + flank * 2, H = floors * floorH;
    const turn = Math.atan2(out, flank);
    const sides = [
      [point(u, v, 0), yaw - turn, side], [point(u + flank, v, out), yaw, front], [point(u + flank + front, v, out), yaw + turn, side],
    ];
    for (const [corner, a, w] of sides) {
      const s = wall(F, { at: corner, yaw: a, width: w, color, mat, tile });
      const holes = Array.from({ length: floors }, (_, k) => ({ u: w * 0.14, v: k * floorH + floorH * 0.24, w: w * 0.72, h: floorH * 0.6 }));
      s.pierce(H, holes, { ...style, trim, sill: true, hood: false });
      if (lap) s.siding(H, holes);
      for (let k = 0; k <= floors; k++) s.slab(0, k * floorH - 0.08, w, 0.16, 0.07, 0.1, trim);
      s.cornice(H + 0.12, { color: trim, out: 0.22 });
    }
    for (const [h, c] of [[-0.12, trim], [H + 0.1, '#4a4a4c']]) {
      const shape = new THREE.Shape([[0, 0], [flank, out], [flank + front, out], [total, 0]].map(([a, b]) => new THREE.Vector2(a, -b)));
      F.add(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }).rotateX(-Math.PI / 2), c, { at: point(u, v + h, 0), rot: [0, yaw, 0] });
    }
    return total;
  }

  /** Iron fire escape: a landing per floor with railings and a slanting stair. */
  function fireEscape(u, v, { floors = 3, floorH = 3, w = 2.6, color: c = '#24262a' } = {}) {
    for (let k = 0; k < floors; k++) {
      const y = v + k * floorH;
      slab(u, y, w, 0.05, 0.95, 0.95, c);
      slab(u, y + 0.95, w, 0.04, 0.95, 0.04, c);
      for (const a of [u, u + w - 0.04]) slab(a, y + 0.95, 0.04, 0.04, 0.95, 0.95, c);
      for (let a = 0; a <= w - 0.03; a += 0.16) slab(u + a, y, 0.02, 0.95, 0.95, 0.02, c);
      if (k < floors - 1) {
        const flip = k % 2 ? -1 : 1, from = u + w / 2 - flip * w * 0.36;
        for (const d of [0.3, 0.75]) tube(F, [point(from, y, d), point(from + flip * w * 0.72, y + floorH, d)], 0.025, c, { seg: 1 });
        for (let i = 1; i < 11; i++) slab(from + flip * w * 0.72 * i / 11 - 0.09, y + floorH * i / 11, 0.18, 0.025, 0.75, 0.45, c);
      }
    }
  }

  /**
   * Close the building behind this wall: side walls, back wall and a flat roof with a parapet.
   * Pass `windows` (the options of service()) wherever the sides or back can be seen: blank planes look like a toy.
   */
  function shell(height, depth, { roof = '#55555a', windows } = {}) {
    if (windows) for (const [corner, a, w] of [[point(0, 0, -depth), yaw - Math.PI / 2, depth], [point(width, 0, 0), yaw + Math.PI / 2, depth], [point(width, 0, -depth), yaw + Math.PI, width]]) {
      wall(F, { at: corner, yaw: a, width: w, color, mat, tile }).service(height - 0.45, windows);
    }
    else for (const [corner, a, w] of [[point(0, 0, -depth), yaw - Math.PI / 2, depth], [point(width, 0, 0), yaw + Math.PI / 2, depth], [point(width, 0, -depth), yaw + Math.PI, width]]) {
      F.add(new THREE.PlaneGeometry(w, height), color, {
        mat, tile, rot: [0, a, 0],
        at: [corner[0] + Math.cos(a) * w / 2, corner[1] + height / 2, corner[2] - Math.sin(a) * w / 2],
      });
    }
    slab(0, height - 0.45, width, 0.08, 0, depth, roof);
    slab(0, height - 0.45, width, 0.45, 0, 0.14, color, { mat, tile });
  }

  return { shell, point, slab, face, window, door, garage, pierce, siding, service, cornice, bay, fireEscape };
}

/** Wooden utility pole with cross-arms and insulators. Returns the points wires hang from. */
export function pole(F, at, { height = 10, yaw = 0, color = '#6b5744' } = {}) {
  const [x, y, z] = at, ax = Math.cos(yaw), az = -Math.sin(yaw);
  F.cyl(0.11, 0.17, height, color, { at, seg: 9 });
  const ends = [];
  for (const [h, w] of [[height - 0.25, 1.9], [height - 1.15, 1.4]]) {
    F.box(w, 0.1, 0.1, color, { at: [x, y + h, z], rot: [0, yaw, 0] });
    for (const k of [-0.46, -0.24, 0.24, 0.46]) {
      const p = [x + ax * w * k, y + h + 0.1, z + az * w * k];
      F.cyl(0.035, 0.045, 0.12, '#9db7b0', { at: p, seg: 6, gloss: 0.6 });
      ends.push([p[0], p[1] + 0.12, p[2]]);
    }
  }
  F.cyl(0.28, 0.28, 0.7, '#7d8285', { at: [x + az * 0.3, y + height - 2.6, z - ax * 0.3], seg: 10 });
  return ends;
}

/** Sagging wires between two sets of points (for example two pole() results). */
export function wires(F, from, to, { sag = 0.45, r = 0.012, color = '#111214' } = {}) {
  for (let i = 0; i < Math.min(from.length, to.length); i++) {
    const a = from[i], b = to[i], mid = (t) => a.map((v, k) => v + (b[k] - v) * t - (k === 1 ? sag * 4 * t * (1 - t) : 0));
    tube(F, [a, mid(0.25), mid(0.5), mid(0.75), b], r, color, { seg: 10, sides: 3 });
  }
}
