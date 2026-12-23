// Geometry helpers for armour: finely cut plates so camouflage and scorch marks can be painted on vertices.
import * as THREE from 'three';
import { noise2 } from '../../engine/rng.js';

// Split triangles until no edge is longer than max.
export function refine(geo, max = 0.22) {
  const src = geo.index ? geo.toNonIndexed() : geo, p = src.attributes.position, out = [];
  const stack = [];
  for (let i = 0; i < p.count; i += 3) stack.push([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k)));
  while (stack.length) {
    const t = stack.pop();
    const len = [t[0].distanceTo(t[1]), t[1].distanceTo(t[2]), t[2].distanceTo(t[0])];
    const k = len.indexOf(Math.max(...len));
    if (len[k] <= max) { for (const v of t) out.push(v.x, v.y, v.z); continue; }
    const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], m = a.clone().add(b).multiplyScalar(0.5);
    stack.push([a, m, c], [m, b, c]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

// Outline in (x, y), extruded across z with chamfered edges.
export function plate(points, width, bevel = 0.05) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  return g;
}

// Outline in (x, z) seen from above, extruded from y0 to y0 + h; 'taper' pulls the top inward.
export function mound(points, y0, h, taper = 0.14) {
  const g = plate(points.map(([x, z]) => [x, -z]), h, 0.08);
  g.rotateX(-Math.PI / 2); g.translate(0, y0 + h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 - taper * Math.max(0, (p.getY(i) - y0) / h);
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

export const CAMO = {
  green: ['#555f3c', '#565139', '#323a29'],
  tan: ['#a08a60', '#7f6c4a', '#66603f'],
};
const MUD = new THREE.Color('#6d5a40'), SOOT = new THREE.Color('#17120f'), RUST = new THREE.Color('#6b3418');

const noises = new Map();
const vnoise = (x, y, seed) => {
  if (!noises.has(seed)) noises.set(seed, noise2(seed));
  return noises.get(seed)(x, y);
};

// Camouflage patches and mud on the lower parts. Keeps a clean copy so damage can be repaired on the next level.
export function paint(geo, scheme, seed = 1, offset = [0, 0, 0]) {
  const cols = CAMO[scheme].map((c) => new THREE.Color(c)), p = geo.attributes.position, c = geo.attributes.color, t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + offset[0], y = p.getY(i) + offset[1], z = p.getZ(i) + offset[2];
    const a = vnoise(x * 0.75 + z * 0.4 + 7, y * 0.9 - z * 0.7, seed), b = vnoise(x * 0.65 - z * 0.5, y * 0.8 + z * 0.6 + 13, seed + 9);
    t.copy(cols[a > 0.6 ? 1 : b > 0.63 ? 2 : 0]);
    t.multiplyScalar(0.88 + 0.24 * vnoise(x * 3.1 + y, z * 3.1 - y, seed + 3));
    const dirt = Math.max(0, 1.25 - y) * vnoise(x * 2.2, y * 3 + z * 2, seed + 5) * 1.3;
    t.lerp(MUD, Math.min(0.85, dirt));
    c.setXYZ(i, t.r, t.g, t.b);
  }
  c.needsUpdate = true;
  geo.userData.clean = c.array.slice();
  geo.userData.offset = offset;
}

// Burn marks around a point given in tank space.
export function scorch(geo, at, radius, seed = 2) {
  const p = geo.attributes.position, c = geo.attributes.color, o = geo.userData.offset || [0, 0, 0], t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + o[0], y = p.getY(i) + o[1], z = p.getZ(i) + o[2];
    const d = Math.hypot(x - at.x, y - at.y, z - at.z) / radius + (vnoise(x * 4 + z * 3, y * 4, seed) - 0.5) * 0.7;
    if (d >= 1) continue;
    t.fromBufferAttribute(c, i).lerp(SOOT, Math.min(0.92, (1 - d) * 1.5));
    c.setXYZ(i, t.r, t.g, t.b);
  }
  c.needsUpdate = true;
}

export function burn(geo, seed = 4) {
  const p = geo.attributes.position, c = geo.attributes.color, t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const n = vnoise(p.getX(i) * 1.3 + p.getZ(i), p.getY(i) * 1.6, seed), m = vnoise(p.getX(i) * 4, p.getZ(i) * 4 + p.getY(i) * 3, seed + 1);
    t.fromBufferAttribute(c, i).lerp(n > 0.52 ? RUST : SOOT, 0.7 + 0.28 * m);
    c.setXYZ(i, t.r, t.g, t.b);
  }
  c.needsUpdate = true;
}

export function repair(geo) {
  if (!geo.userData.clean) return;
  geo.attributes.color.array.set(geo.userData.clean);
  geo.attributes.color.needsUpdate = true;
}
