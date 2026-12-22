// Race cars built in code: nose along +x, wheels separate so they can spin.
import * as THREE from 'three';
import { Forge } from '../../engine/forge.js';

// A side profile with rounded corners, extruded, then pinched at nose, tail and roof so it is not a slab.
function profile(points, width, bevel = 0.08, soft = 0.3) {
  const v = points.map(([x, y]) => new THREE.Vector2(x, y)), n = v.length, shape = new THREE.Shape();
  for (let i = 0; i < n; i++) {
    const a = v[(i + n - 1) % n], b = v[i], c = v[(i + 1) % n];
    const r = Math.min(soft, a.distanceTo(b) / 2, b.distanceTo(c) / 2);
    const from = b.clone().add(a.clone().sub(b).setLength(r)), to = b.clone().add(c.clone().sub(b).setLength(r));
    i ? shape.lineTo(from.x, from.y) : shape.moveTo(from.x, from.y);
    shape.quadraticCurveTo(b.x, b.y, to.x, to.y);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, curveSegments: 5, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 3 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const nose = Math.max(0, (x - 0.9) / 1.5), tail = Math.max(0, (-x - 1.3) / 1.2), high = Math.max(0, (y - 0.9) / 0.6);
    p.setZ(i, p.getZ(i) * (1 - nose * nose * 0.3 - tail * tail * 0.12) * (1 - high * 0.28));
  }
  g.computeVertexNormals();
  return g;
}

export function carBody(paint) {
  const f = new Forge();
  const dark = '#14161b', glass = '#22384c', white = '#f4f4f0';
  f.add(profile([[-2.25, 0.34], [2.2, 0.34], [2.34, 0.55], [1.9, 0.72], [0.95, 0.88], [-1.5, 0.95], [-2.25, 0.86]], 2.02, 0.12), paint, { gloss: 0.45 });
  for (const x of [-1.45, 1.45]) for (const z of [-0.9, 0.9]) // wide fenders
    f.add(new THREE.CylinderGeometry(0.58, 0.58, 0.36, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), paint, { at: [x, 0.43, z * (x > 0 ? 0.95 : 1)], gloss: 0.45 });
  f.add(profile([[-1.35, 0.9], [0.95, 0.86], [0.28, 1.36], [-0.62, 1.4]], 1.5, 0.08), glass, { gloss: 0.9 });
  f.add(profile([[-0.72, 1.36], [0.24, 1.33], [0.1, 1.45], [-0.6, 1.47]], 1.44, 0.04), paint, { gloss: 0.45 });
  for (const z of [-0.26, 0.26]) { // racing stripes
    f.box(0.95, 0.02, 0.2, white, { at: [1.45, 0.855, z], rot: [0, 0, -0.165] });
    f.box(0.66, 0.02, 0.2, white, { at: [-0.25, 1.468, z] });
  }
  // wing, splitter, skirts
  for (const z of [-0.7, 0.7]) f.box(0.1, 0.42, 0.08, dark, { at: [-2.02, 0.86, z] });
  f.box(0.5, 0.08, 2.1, paint, { at: [-2.1, 1.28, 0], gloss: 0.4 });
  f.box(0.45, 0.09, 2.12, dark, { at: [2.1, 0.26, 0] });
  for (const z of [-0.98, 0.98]) f.box(2.0, 0.14, 0.1, dark, { at: [0, 0.3, z] });
  // lamps
  for (const z of [-0.66, 0.66]) {
    f.box(0.08, 0.13, 0.36, '#fff4c8', { at: [2.29, 0.52, z], glow: 0.9 });
    f.box(0.06, 0.14, 0.46, '#a0140c', { at: [-2.37, 0.68, z] });
  }
  for (const z of [-1.08, 1.08]) f.box(0.2, 0.14, 0.22, paint, { at: [0.7, 0.98, z] });
  // diffuser, exhausts, plate
  f.box(0.3, 0.2, 1.7, dark, { at: [-2.2, 0.38, 0] });
  for (const z of [-0.45, 0.45]) f.add(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 10).rotateZ(Math.PI / 2), '#9aa0aa', { at: [-2.36, 0.4, z], gloss: 0.8 });
  f.box(0.05, 0.17, 0.5, white, { at: [-2.39, 0.66, 0] });
  return f.build();
}

export function wheelGeometry() {
  const f = new Forge(), flat = [Math.PI / 2, 0, 0];
  f.add(new THREE.CylinderGeometry(0.43, 0.43, 0.34, 20), '#121317', { rot: flat });
  f.add(new THREE.CylinderGeometry(0.27, 0.27, 0.36, 16), '#b9bec8', { rot: flat, gloss: 0.6 });
  for (let i = 0; i < 3; i++) f.add(new THREE.BoxGeometry(0.5, 0.07, 0.38), '#3a3f4a', { rot: [0, 0, i * Math.PI / 3] });
  return f.build();
}
