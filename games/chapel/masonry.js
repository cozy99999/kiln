import * as THREE from 'three';
import { sheet } from '../../engine/kit.js';
import { rng } from '../../engine/rng.js';

export const R = rng(5);
/** A rough block: a box whose corners are pushed about. */
export function rough(w, h, d, j = 0.18) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position, moved = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((n) => Math.sign(n)).join();
    if (!moved.has(k)) moved.set(k, [(R() - 0.5) * j * w, (R() - 0.5) * j * h, (R() - 0.5) * j * d]);
    const m = moved.get(k);
    p.setXYZ(i, p.getX(i) + m[0], p.getY(i) + m[1], p.getZ(i) + m[2]);
  }
  g.computeVertexNormals();
  return g;
}
const inside = (poly, x, y) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) c = !c;
  }
  return c;
};
/** Outline of an arched opening, open to y0. */
export function arch(cx, half, y0, spring, apex, n = 24) {
  const pts = [[cx - half, y0]];
  for (let i = 0; i <= n; i++) { const a = Math.PI - Math.PI * i / n; pts.push([cx + Math.cos(a) * half, spring + Math.sin(a) * (apex - spring)]); }
  pts.push([cx + half, y0]);
  return pts;
}
export const STONES = ['#b9ae97', '#aaa08b', '#c8bfab', '#938a78', '#ad9b7e', '#d3cbba', '#9d9584'];
/**
 * A rubble wall in its own plane: outline and holes are [[u, v]]; the face looks along +z before turning by rot.
 * origin is where u = 0, v = 0, z = 0 (the face) lands.
 */
export function wall(F, { outline, holes = [], origin = [0, 0, 0], rot = 0, thick = 0.5, mortar = '#a4977f', course = 0.2, stones = STONES, proud = 0.05 }) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const to = (u, v, z) => [origin[0] + u * c + z * s, origin[1] + v, origin[2] - u * s + z * c];
  const path = (pts) => new THREE.Path(pts.map((p) => new THREE.Vector2(...p)));
  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(...p)));
  shape.holes = holes.map(path);
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -thick);
  F.add(g, mortar, { at: origin, rot: [0, rot, 0], mat: 'plaster', tile: 1.6 });
  const solid = (u, v) => inside(outline, u, v) && !holes.some((h) => inside(h, u, v));
  const us = outline.map((p) => p[0]), vs = outline.map((p) => p[1]);
  for (let v = Math.min(...vs); v < Math.max(...vs);) {
    const h = course * R.range(0.65, 1.45);
    for (let u = Math.min(...us) + R() * 0.2; u < Math.max(...us);) {
      const w = h * R.range(0.8, 2.3), cu = u + w / 2, cv = v + h / 2 + R.range(-0.04, 0.04);
      const fits = [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]].every(([a, b]) => solid(cu + a * w, cv + b * h));
      if (fits && R() < 0.93) F.add(rough(w * 0.9, h * 0.86, 0.1, 0.42), R.pick(stones), { at: to(cu, cv, proud - 0.05 + R.range(-0.02, 0.025)), rot: [0, rot, R.range(-0.12, 0.12)], mat: 'rock', tile: 1.7 });
      u += w;
    }
    v += h;
  }
}
/** A column of big dressed blocks (a quoin), alternating long and short. dir = which way they reach. */
export function quoin(F, x, y0, y1, z, dir, color = ['#d9d0bd', '#cfc4ae', '#c3b9a4'], side = true) {
  for (let y = y0, i = 0; y < y1 - 0.15; i++) {
    const h = Math.min(y1 - y, R.range(0.32, 0.52)), w = i % 2 ? R.range(0.5, 0.7) : R.range(0.85, 1.15);
    const d = side ? (i % 2 ? 0.95 : 0.55) : 0.2;
    F.add(rough(w, h * 0.95, d, 0.07), R.pick(color), { at: [x + dir * (w / 2 - 0.06), y + h / 2, z + 0.09 - d / 2], mat: 'stone', tile: 2.2 });
    y += h;
  }
}
/** Curved clay tiles in rows down a slope from ridge point a to eave point b (both [x, y]), laid from z0 back to z1. */
export function tiles(F, a, b, z0, z1, colors = ['#b58d6a', '#a87d5c', '#c4a27e', '#97806a', '#b9a58a', '#8f6f55']) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), tilt = Math.atan2(dy, dx);
  const tile = new THREE.CylinderGeometry(0.085, 0.1, 0.4, 7, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
  const nx = -Math.sin(tilt), ny = Math.cos(tilt), up = ny < 0 ? -1 : 1;
  sheet(F, [[[a[0], a[1], z0], [b[0], b[1], z0]], [[a[0], a[1], z1], [b[0], b[1], z1]]], '#7d6650');
  for (let z = z0 - 0.1; z > z1; z -= 0.21)
    for (let t = 0.2; t < len + 0.05; t += 0.34) {
      const k = Math.min(t, len - 0.12) / len;
      F.add(tile, R.pick(colors), { at: [a[0] + dx * k + nx * up * 0.01, a[1] + dy * k + ny * up * 0.01, z + R.range(-0.02, 0.02)], rot: [0, 0, Math.atan(dy / dx) + (dx > 0 ? -0.07 : 0.07)], mat: 'plaster', tile: 0.8 });
    }
}
