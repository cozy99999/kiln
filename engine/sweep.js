// One cross-section drawn along a path: guardrails, kerbs, painted lines, pipes, tracks.
// Boxes laid end to end step and gap on bends and hills; a sweep never does.
import * as THREE from 'three';

/**
 * sweep({ at, from, to, step, profile, color, material }) -> Mesh
 * at(s, d, y) -> [x, y, z]  world point at distance s along the path, d metres across it, y metres up
 * profile  [[d, y], ...]    the section, listed so that the visible side is on its left going along it; one flat face per pair
 * color(s, i) -> css colour, THREE.Color, or null to leave a gap (dashes, breaks). A plain colour works too.
 * smooth   true shades the section as one round surface (pipes, bullnose kerbs)
 */
export function sweep({ at, from = 0, to, step = 2, profile, color = '#ffffff', material, smooth = false, flip = false }) {
  const n = Math.max(1, Math.round((to - from) / step)), m = profile.length, pick = typeof color === 'function' ? color : () => color;
  const P = [], N = [], C = [], U = [], c = new THREE.Color(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const rings = [], normals = [];
  for (let i = 0; i <= n; i++) rings.push(profile.map(([d, y]) => new THREE.Vector3(...at(from + (to - from) * i / n, d, y))));
  for (let i = 0; i <= n; i++) { // one normal per face per ring, so shading runs smoothly along the path
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(n, i + 1)], row = [];
    for (let j = 0; j < m - 1; j++) {
      e1.subVectors(b[j], a[j]); e2.subVectors(rings[i][j + 1], rings[i][j]);
      row.push(new THREE.Vector3().crossVectors(e1, e2).normalize().multiplyScalar(flip ? -1 : 1));
    }
    normals.push(row);
  }
  const normal = (i, j, end) => {
    const row = normals[i];
    if (!smooth) return row[j];
    const o = row[Math.min(m - 2, Math.max(0, end ? j + 1 : j - 1))];
    return e1.copy(row[j]).add(o).normalize().clone();
  };
  const run = [0]; for (let j = 1; j < m; j++) run.push(run[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]));
  for (let i = 0; i < n; i++) {
    const s = from + (to - from) * i / n, t = pick(s, i);
    if (t === null) continue;
    c.set(t);
    for (let j = 0; j < m - 1; j++) {
      const quad = [[i, j, 0], [i + 1, j, 0], [i + 1, j, 1], [i, j, 1]];
      for (const k of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
        const [a, b, end] = quad[k], v = rings[a][b + end], q = normal(a, b, end);
        P.push(v.x, v.y, v.z); N.push(q.x, q.y, q.z); C.push(c.r, c.g, c.b); U.push((from + (to - from) * a / n), run[b + end]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, v, size] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['uv', U, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, size));
  const mesh = new THREE.Mesh(g, material ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}
