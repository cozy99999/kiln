// San Francisco row houses: stucco and clapboard fronts with bay windows, trim, cornices, garages and stoops.
import * as THREE from 'three';
import { wall } from '../../engine/facade.js';

const PAINT = ['#d9d4c6', '#e6e2d8', '#c9b79a', '#b9c4c4', '#d8c9a8', '#cdd3cf', '#e9e4d4', '#a9b4bf', '#d4b9a6', '#b8bfa6', '#8f9aa3', '#c98f6e', '#ece9e1', '#9d6b57', '#e2cf9e', '#c4c0b8'];
const TRIM = ['#f3f0e8', '#f3f0e8', '#ebe5d5', '#dcd8cc', '#57534c'];
const ROOF = ['#4a4744', '#5c5650', '#3f4248', '#6b6258', '#7a4a3a'];

/** Cheap window: frame, glass, sill. For backs, sides and houses far from the road. */
function pane(w, u, v, ww, hh, trim, R) {
  w.face(u - 0.1, v - 0.1, ww + 0.2, hh + 0.2, 0.02, trim);
  w.face(u, v, ww, hh, 0.035, R() < 0.3 ? '#6d6a63' : '#242e37', { gloss: 0.95, glow: R() < 0.22 ? 0.5 : 0 });
  w.face(u, v + hh * 0.48, ww, 0.06, 0.045, trim);
}

/**
 * f: Forge. (x, z) = middle of the street front, y = pavement level there, yaw = direction the front faces.
 * near: full mouldings and recessed windows; otherwise flat panes.
 */
export function house(f, R, { x, y, z, yaw, width = 6.4, depth = 9, floors = 3, near = true, drop = 3 }) {
  const pick = (l) => l[Math.floor(R() * l.length)];
  const finish = R(), brick = finish < 0.14, lap = finish > 0.55;
  const color = brick ? pick(['#a9654c', '#8f5442', '#b98668']) : pick(PAINT), trim = pick(TRIM), mat = brick ? 'brick' : 'plaster';
  const floorH = 3.1, ground = 2.7, H = ground + (floors - 1) * floorH + 0.5;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const at = [x - cos * width / 2, y, z + sin * width / 2];
  const w = wall(f, { at, yaw, width, color, mat });
  const style = { frame: trim, trim, lit: 0.5, rand: R };
  const mirror = R() < 0.5, U = (u, span) => (mirror ? width - u - span : u);
  const bayFront = 1.6, bayW = bayFront + 2 * 0.75 * 0.66, bayU = U(0.35, bayW);
  const upper = ground + 0.1;
  const kind = R(); // 0..0.7 bay, else flat front
  const bays = floors > 1 && kind < 0.72;

  // street front
  const holes = [];
  const garU = U(0.55, 2.7), doorU = U(width - 1.65, 1.05);
  holes.push({ u: garU, v: 0.02, w: 2.7, h: 2.25, kind: 'garage' });
  holes.push({ u: doorU, v: 0.55, w: 1.05, h: 2.15, kind: 'door' });
  for (let k = 0; k < floors - 1; k++) {
    const v = upper + k * floorH + 0.65;
    if (bays) holes.push({ u: U(width - 1.75, 1.1), v, w: 1.1, h: 1.75 });
    else for (let i = 0; i < 3; i++) holes.push({ u: 0.55 + i * (width - 1.1 - 1.15) / 2, v, w: 1.15, h: 1.75 });
  }
  if (near) {
    w.pierce(H, holes.map((o) => (o.kind === 'door' ? { ...o, color: pick(['#4a2e22', '#7a2a24', '#1f3a3a', '#222222']), frame: trim, steps: 3 } : o.kind === 'garage' ? { ...o, color: pick([trim, color, '#8a8175', '#5d544a']) } : o)), style);
    if (lap) w.siding(H - 0.4, bays ? [...holes, { u: bayU, v: upper, w: bayW, h: (floors - 1) * floorH }] : holes, { base: 0 });
    if (bays) w.bay(bayU, upper, { floors: floors - 1, floorH, face: bayFront, trim, style, lap });
    // a brick or stone ground storey under some of the painted houses
    if (!brick && finish > 0.3 && finish < 0.42) for (const [a, b] of [[0, garU], [garU + 2.7, width]].sort((p, q) => p[0] - q[0])) if (b - a > 0.2 && !(doorU > a && doorU < b)) w.face(a, 0, b - a, ground - 0.08, 0.012, '#b08a74', { mat: 'brick' });
    // street clutter: gutter box, a house number, a lamp by the door, flower boxes and a shrub
    w.slab(doorU - 0.32, 2.05, 0.14, 0.24, 0.14, 0.14, '#2c2c2e');
    w.face(doorU + 0.34, 2.78, 0.36, 0.2, 0.09, '#2a2a2c');
    for (const o of holes) if (!o.kind && R() < 0.22) {
      w.slab(o.u - 0.05, o.v - 0.3, o.w + 0.1, 0.2, 0.3, 0.2, '#6e4a38');
      for (let i = 0; i < 6; i++) f.add(new THREE.IcosahedronGeometry(0.11 + R() * 0.07, 0), pick(['#4d6b35', '#5d7a3d', '#41602f', '#a8404a']), { at: w.point(o.u + (i + 0.3) * o.w / 6, o.v - 0.08, 0.2) });
    }
    w.slab(0, ground - 0.08, width, 0.2, 0.14, 0.16, trim);
    w.cornice(H, { color: trim, out: 0.42, brackets: R() < 0.6 ? 6 : 0 });
    // corner boards, drainpipe, meter box
    w.slab(0, 0, 0.14, H - 0.4, 0.04, 0.05, trim); w.slab(width - 0.14, 0, 0.14, H - 0.4, 0.04, 0.05, trim);
    w.slab(U(0.2, 0.09), 0, 0.09, H - 0.4, 0.13, 0.09, '#8b8a84');
    w.slab(U(3.5, 0.32), 0.9, 0.32, 0.45, 0.1, 0.1, '#77756d');
  } else {
    w.face(0, 0, width, H, 0, color, { mat });
    for (const o of holes) {
      if (o.kind) w.face(o.u, o.v, o.w, o.h, 0.02, o.kind === 'door' ? '#4a2e22' : '#8d877b');
      else pane(w, o.u, o.v, o.w, o.h, trim, R);
    }
    if (bays) {
      w.slab(bayU + 0.25, upper, bayW - 0.5, (floors - 1) * floorH, 0.55, 0.55, color, { mat });
      for (let k = 0; k < floors - 1; k++) {
        const v = upper + k * floorH;
        w.face(bayU + 0.45, v + 0.7, bayW - 0.9, 1.7, 0.565, trim);
        w.face(bayU + 0.55, v + 0.8, bayW - 1.1, 1.5, 0.58, '#242e37', { gloss: 0.95, glow: R() < 0.2 ? 0.5 : 0 });
        w.face(bayU + bayW / 2 - 0.04, v + 0.8, 0.08, 1.5, 0.59, trim);
        w.slab(bayU + 0.2, v - 0.05, bayW - 0.4, 0.14, 0.62, 0.1, trim);
      }
    }
    w.slab(-0.05, H - 0.3, width + 0.1, 0.34, 0.3, 0.32, trim);
  }

  // sides, back and the plinth down to the slope: windows, pipes and meters, never a blank plane
  for (const [corner, a, span] of [
    [w.point(width, 0, 0), yaw + Math.PI / 2, depth], [w.point(0, 0, -depth), yaw - Math.PI / 2, depth], [w.point(width, 0, -depth), yaw + Math.PI, width],
  ]) {
    const side = wall(f, { at: corner, yaw: a, width: span, color, mat });
    if (near) { side.service(H - 0.1, { floors: floors - 1, floorH, base: upper, drop, lap, trim, rand: R }); continue; }
    // far off, service() is triangles nobody can see: flat panes, a pipe and a floor line carry it
    side.face(0, -drop, span, H - 0.1 + drop, 0, color, { mat });
    const n = Math.max(2, Math.round(span / 2.6));
    for (let k = 0; k < floors - 1; k++) for (let i = 0; i < n; i++) if (R() < 0.85) pane(side, (i + 0.5) * span / n - 0.45, upper + k * floorH + 0.75, 0.9, 1.4, trim, R);
    side.face(0, upper - 0.1, span, 0.12, 0.02, trim);
    side.slab(span * 0.08, -drop, 0.09, H - 0.5 + drop, 0.08, 0.09, '#77756d');
  }
  w.face(0, -drop, width, drop, 0, '#8f8b83', { mat: 'concrete' });

  // roof: flat with parapet, or a pitched roof with a gabled front
  const mid = w.point(width / 2, H - 0.35, -depth / 2);
  if (kind > 0.55 && R() < 0.8) {
    const rise = 1.2 + R() * 0.8, turned = yaw - Math.PI / 2;
    f.gable(depth, rise, width + 0.3, pick(ROOF), { at: mid.map((v, i) => (i === 1 ? v + 0.32 : v)), rot: [0, turned, 0], mat: 'rooftile' });
    const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(width, 0), new THREE.Vector2(width / 2, rise - 0.05)]);
    f.add(new THREE.ShapeGeometry(tri), color, { at: w.point(0, H, 0.17), rot: [0, yaw, 0], mat });
    for (const [a, b] of [[0, width / 2], [width, width / 2]]) {
      const len = Math.hypot(width / 2, rise);
      f.add(new THREE.BoxGeometry(len + 0.2, 0.14, 0.3), trim, { at: w.point((a + b) / 2, H + rise / 2, 0.14), rot: [0, yaw, Math.atan(rise / (width / 2)) * (a ? -1 : 1)], order: 'YXZ' });
    }
    w.face(width / 2 - 0.3, H + 0.2, 0.6, 0.6, 0.19, '#242e37', { gloss: 0.9 });
  } else {
    w.slab(0.02, H - 0.45, width - 0.04, 0.08, -0.05, depth - 0.1, '#6a6660');
    for (const [a, span] of [[0.0, 0.18], [width - 0.18, 0.18]]) w.slab(a, H - 0.45, span, 0.5, 0, depth, color, { mat });
    w.slab(0, H - 0.45, width, 0.5, -depth + 0.18, 0.18, color, { mat });
    w.slab(width * 0.2 + R() * 2, H - 0.4, 1.1, 0.9, -depth * 0.55, 1.4, '#a8a49b');
    w.slab(width * 0.7, H - 0.4, 0.55, 1.5, -depth * 0.3, 0.55, '#8d5a45', { mat: 'brick' });
    w.slab(width * 0.7 - 0.05, H + 1.1, 0.65, 0.12, -depth * 0.3 + 0.05, 0.65, '#77726a');
    for (let i = 0; i < 3; i++) f.cyl(0.06, 0.06, 0.5 + R() * 0.5, '#9a9c9d', { at: w.point(0.6 + R() * (width - 1.2), H - 0.4, -1 - R() * (depth - 2)), seg: 7 });
    f.cyl(0.015, 0.02, 2.2, '#4a4c4f', { at: w.point(0.5 + R() * (width - 1), H - 0.4, -depth * 0.7), seg: 5 });
  }
}
