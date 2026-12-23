// Block structures drawn as separate chipped stones: bevelled, unevenly cut, each its own shade.
import * as THREE from 'three';
import { Forge } from '../../engine/forge.js';
import { rng } from '../../engine/rng.js';
import { cellCentre } from './world.js';
import { MATS } from './levels.js';

export const LOOK = {
  stone: { color: '#8d8474', mat: 'stone', tile: 2.2, chamfer: 0.14, jag: 0.11, gap: 0.035, vary: 0.34 },
  brick: { color: '#9c5a43', mat: 'brick', tile: 1.6, chamfer: 0.03, jag: 0.01, gap: 0.004, vary: 0.1 },
  concrete: { color: '#97938a', mat: 'concrete', tile: 3, chamfer: 0.05, jag: 0.012, gap: 0.012, vary: 0.1 },
  rock: { color: '#a8653f', mat: 'rock', tile: 4.5, chamfer: 0.34, jag: 0.34, gap: -0.06, vary: 0.2 },
  wood: { color: '#6f5137', mat: 'planks', tile: 1.4, chamfer: 0.04, jag: 0.015, gap: 0.015, vary: 0.25 },
  rooftile: { color: '#8e4532', mat: 'rooftile', tile: 1.4, chamfer: 0.03, jag: 0.02, gap: 0.002, vary: 0.18 },
};

const hash = (a, b, c) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };

// A box with cut edges. Corners are displaced by a hash of their place, so neighbours stay tidy but no two match.
export function chipped(cx, cy, cz, hx, hy, hz, r, jag, seed) {
  r = Math.min(r, hx * 0.6, hy * 0.6, hz * 0.6);
  const v = {}, tri = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const n = seed * 8 + (sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0);
    const jx = (hash(n, 1, 0) - 0.5) * 2 * jag, jy = (hash(n, 2, 0) - 0.5) * jag, jz = (hash(n, 3, 0) - 0.5) * 2 * jag;
    const x = cx + sx * hx + jx, y = cy + sy * hy + jy, z = cz + sz * hz + jz;
    v[[sx, sy, sz, 0]] = [x, y - sy * r, z - sz * r];
    v[[sx, sy, sz, 1]] = [x - sx * r, y, z - sz * r];
    v[[sx, sy, sz, 2]] = [x - sx * r, y - sy * r, z];
  }
  const face = (...p) => {
    const [a, b, c] = p;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const out = (uy * wz - uz * wy) * (a[0] - cx) + (uz * wx - ux * wz) * (a[1] - cy) + (ux * wy - uy * wx) * (a[2] - cz);
    if (out < 0) p.reverse();
    for (let i = 1; i < p.length - 1; i++) tri.push(...p[0], ...p[i], ...p[i + 1]);
  };
  const S = [-1, 1];
  for (const s of S) {
    face(v[[s, -1, -1, 0]], v[[s, 1, -1, 0]], v[[s, 1, 1, 0]], v[[s, -1, 1, 0]]);
    face(v[[-1, s, -1, 1]], v[[1, s, -1, 1]], v[[1, s, 1, 1]], v[[-1, s, 1, 1]]);
    face(v[[-1, -1, s, 2]], v[[1, -1, s, 2]], v[[1, 1, s, 2]], v[[-1, 1, s, 2]]);
  }
  for (const a of S) for (const b of S) {
    face(v[[a, b, -1, 0]], v[[a, b, 1, 0]], v[[a, b, 1, 1]], v[[a, b, -1, 1]]);
    face(v[[a, -1, b, 0]], v[[a, 1, b, 0]], v[[a, 1, b, 2]], v[[a, -1, b, 2]]);
    face(v[[-1, a, b, 1]], v[[1, a, b, 1]], v[[1, a, b, 2]], v[[-1, a, b, 2]]);
    for (const c of S) face(v[[a, b, c, 0]], v[[a, b, c, 1]], v[[a, b, c, 2]]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
  g.computeVertexNormals();
  return g;
}

export function createMasonry(engine, material) {
  const group = new THREE.Group(); engine.scene.add(group);
  let world, built = [];

  const stamp = (g) => { let s = 0; for (let i = 0; i < g.hp.length; i++) s = (s * 31 + g.hp[i]) | 0; return s; };

  function make(gi) {
    const g = world.grids[gi], L = LOOK[g.mat], f = new Forge(), base = new THREE.Color(L.color), c = new THREE.Color();
    if (world.L.desert && g.mat === 'stone') base.set('#b28257');
    const max = MATS[g.mat].hp;
    let count = 0;
    for (let i = 0; i < g.hp.length; i++) {
      if (!g.hp[i]) continue;
      const [x, y, z] = cellCentre(g, i), R = rng((gi + 1) * 100003 + i);
      const k = 1 + (R() - 0.5) * L.vary;
      c.copy(base).multiplyScalar(k * (g.hp[i] < max ? 0.62 : 1)).offsetHSL((R() - 0.5) * L.vary * 0.08, (R() - 0.5) * L.vary * 0.2, 0);
      // banded sandstone
      if (g.mat === 'rock') c.multiplyScalar(0.85 + 0.3 * (0.5 + 0.5 * Math.sin(y * 2.1 + x * 0.04)));
      // stones by the ground are darker and greener
      if (g.mat === 'stone' && y < g.y0 + 1.4) c.lerp(new THREE.Color('#4e5236'), 0.35 * R());
      const hx = g.sx / 2 - L.gap, hy = g.sy / 2 - L.gap, hz = g.sz / 2 - L.gap;
      f.add(chipped(x, y, z, hx, hy, hz, L.chamfer * Math.min(g.sx, g.sy, 1.6), L.jag * Math.min(g.sy, 2), gi * 100000 + i), '#' + c.getHexString(), { mat: L.mat, tile: L.tile });
      count++;
    }
    if (!count) return null;
    const m = new THREE.Mesh(f.build(), material); m.castShadow = m.receiveShadow = true; group.add(m);
    return m;
  }

  const drop = (b) => { if (b?.mesh) { group.remove(b.mesh); b.mesh.geometry.dispose(); } };

  return {
    build(w) { built.forEach(drop); world = w; built = w.grids.map((g, i) => ({ mesh: make(i), stamp: stamp(g) })); },
    refresh() {
      world.grids.forEach((g, i) => {
        const s = stamp(g);
        if (s !== built[i].stamp) { drop(built[i]); built[i] = { mesh: make(i), stamp: s }; }
      });
    },
  };
}
