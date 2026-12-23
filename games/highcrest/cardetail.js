// Dresses an engine car as a 1970s coupe: chrome bumpers, grille, round lamps, shut lines, exhausts.
// Every part is placed by ray-casting the car's own shell, so it sits on any body style.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const chrome = new THREE.MeshStandardMaterial({ color: '#d6d9de', metalness: 1, roughness: 0.16 });
const black = new THREE.MeshStandardMaterial({ color: '#050506', roughness: 0.5 });
const lens = new THREE.MeshPhysicalMaterial({ color: '#e9eef2', metalness: 0.75, roughness: 0.04, clearcoat: 1, emissive: '#fff1c8', emissiveIntensity: 0.12 });
const amber = new THREE.MeshPhysicalMaterial({ color: '#c96a08', roughness: 0.1, clearcoat: 1 });

const ray = new THREE.Raycaster();
const v = (x, y, z) => new THREE.Vector3(x, y, z);
function hit(shell, from, dir) {
  ray.set(from, dir);
  return ray.intersectObjects(shell, false)[0]?.point || null;
}
const tube = (pts, r, seg = 5) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, r, seg, false);
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

const cache = new Map();
function build(car, style) {
  if (cache.has(style)) return cache.get(style);
  car.body.updateMatrixWorld(true);
  const shell = car.body.children.slice(0, 3);
  const bounds = new THREE.Box3();
  for (const m of shell) bounds.expandByObject(m);
  const front = bounds.max.x, back = bounds.min.x;
  const C = [], B = [], L = [], A = [];

  // line along the body, seen from one direction, lifted a hair off the surface
  const line = (list, froms, dir, r, lift = 0.004) => {
    const pts = [];
    for (const f of froms) { const p = hit(shell, f, dir); if (p) pts.push(p.addScaledVector(dir, -lift)); }
    if (pts.length > 2) list.push(tube(pts, r));
  };
  const top = (x, z) => hit(shell, v(x, 3, z), v(0, -1, 0))?.y ?? 0.8;

  for (const s of [-1, 1]) {
    const dir = v(0, 0, -s);
    const flank = (x, y) => v(x, y, s * 2);
    const sill = style === 'suv' ? 0.45 : 0.36;
    const h0 = top(-0.9, s * 0.6), h1 = top(0.9, s * 0.6);
    const waist = (x) => Math.min(h0, h1) - 0.08;
    // door and boot shut lines, waist strip, rocker strip
    for (const x of [0.78, -0.62]) line(B, range(sill, waist(x), 8).map((y) => flank(x, y)), dir, 0.004);
    line(B, range(-0.62, 0.78, 8).map((x) => flank(x, sill)), dir, 0.004);
    line(C, range(back + 0.45, 0.95, 30).map((x) => flank(x, waist(x) - 0.12)), dir, 0.012, 0.008);
    line(C, range(-0.9, 0.9, 16).map((x) => flank(x, sill - 0.05)), dir, 0.022, 0.006);
    // bonnet and boot shut lines
    const down = v(0, -1, 0);
    line(B, range(1.05, front - 0.16, 14).map((x) => v(x, 3, s * 0.6)), down, 0.0035);
    line(B, range(back + 0.14, -1.72, 8).map((x) => v(x, 3, s * 0.6)), down, 0.0035);
    // marker lamps
    for (const [x, list] of [[front - 0.22, A], [back + 0.2, A]]) {
      const p = hit(shell, flank(x, 0.55), dir);
      if (p) list.push(new THREE.BoxGeometry(0.13, 0.045, 0.02).translate(p.x, p.y, p.z + s * 0.006));
    }
  }

  // nose and tail: height and width of the end faces
  const end = (sign) => {
    const x = sign > 0 ? front : back, dir = v(-sign, 0, 0);
    let lo = 9, hi = 0, wide = 0;
    for (const y of range(0.2, 1.2, 100)) if (hit(shell, v(x + sign, y, 0.2), dir)?.x * sign > x * sign - 0.12) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const mid = (lo + hi) / 2;
    for (const z of range(0.3, 1.2, 90)) if (hit(shell, v(x + sign, mid, z), dir)?.x * sign > x * sign - 0.2) wide = z;
    return { x, sign, lo, hi, wide, dir };
  };
  for (const e of [end(1), end(-1)]) {
    const { x, sign, lo, wide } = e;
    // wrap-round chrome bumper with a rubber strip
    const bar = [[-0.42, -1.06], [-0.1, -1.04], [0.04, -0.82], [0.09, -0.35], [0.1, 0], [0.09, 0.35], [0.04, 0.82], [-0.1, 1.04], [-0.42, 1.06]]
      .map(([dx, k]) => v(x + sign * dx, lo + 0.07, k * wide));
    C.push(tube(bar, 0.055, 10));
    B.push(tube(bar.slice(1, -1).map((p) => v(p.x + sign * 0.05, p.y, p.z * 0.98)), 0.018));
    for (const s of [-1, 1]) C.push(new THREE.BoxGeometry(0.05, 0.11, 0.06).translate(x + sign * 0.14, lo + 0.07, s * wide * 0.45));
  }
  const f = end(1), r = end(-1);
  // grille: dark recess, chrome surround and slats
  const gy = f.hi - 0.08, gw = f.wide * 0.42;
  B.push(new THREE.BoxGeometry(0.03, 0.13, gw * 2).translate(front + 0.012, gy, 0));
  for (const dy of [-0.045, -0.015, 0.015, 0.045]) C.push(new THREE.BoxGeometry(0.012, 0.007, gw * 2).translate(front + 0.032, gy + dy, 0));
  for (const dy of [-0.072, 0.072]) C.push(new THREE.BoxGeometry(0.03, 0.014, gw * 2 + 0.02).translate(front + 0.028, gy + dy, 0));
  // twin round headlamps over the engine's slab lamps
  const disc = (rad, len, px, py, pz) => new THREE.CylinderGeometry(rad, rad, len, 20).rotateZ(Math.PI / 2).translate(px, py, pz);
  for (const s of [-1, 1]) for (const k of [0, 1]) {
    const z = s * (f.wide * 0.53 + k * 0.15), y = f.hi - 0.105;
    const face = hit(shell, v(front + 1, y, z), v(-1, 0, 0));
    const px = Math.min(front, (face?.x ?? front) + 0.005);
    C.push(disc(0.079, 0.05, px, y, z)); // chrome bezel, sunk into the nose
    C.push(new THREE.TorusGeometry(0.067, 0.01, 8, 24).rotateY(Math.PI / 2).translate(px + 0.035, y, z));
    L.push(new THREE.SphereGeometry(0.06, 18, 10).scale(0.45, 1, 1).translate(px + 0.028, y, z));
  }
  // tail: chrome frames round the lamps, a centre strip and twin exhausts
  for (const s of [-1, 1]) {
    const z = s * r.wide * 0.68;
    for (const dy of [-0.06, 0.06]) C.push(new THREE.BoxGeometry(0.03, 0.014, 0.46).translate(back - 0.028, r.hi - 0.09 + dy, z));
    for (const dz of [-0.22, 0.22]) C.push(new THREE.BoxGeometry(0.03, 0.134, 0.014).translate(back - 0.028, r.hi - 0.09, z + dz));
    C.push(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 14, 1, true).rotateZ(Math.PI / 2).translate(back + 0.02, r.lo - 0.04, s * r.wide * 0.55));
    B.push(disc(0.042, 0.2, back + 0.035, r.lo - 0.04, s * r.wide * 0.55));
  }

  const merge = (list) => list.length ? mergeGeometries(list.map((g) => g.index ? g.toNonIndexed() : g)) : null;
  const out = [[merge(C), chrome], [merge(B), black], [merge(L), lens], [merge(A), amber]].filter(([g]) => g);
  cache.set(style, out);
  return out;
}

export function dressCar(car, style) {
  for (const [g, m] of build(car, style)) {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = true;
    car.body.add(mesh);
  }
  return car;
}
