// The circuit: asphalt, pavements, kerbs, barriers, start gantry, stands, lamps. Looks only.
import * as THREE from 'three';
import { Forge, forgeMaterial, groundMaterial } from '../../engine/forge.js';
import { Signs, signMaterial } from '../../engine/signs.js';
import { rng } from '../../engine/rng.js';
import { track, HALF, place } from './track.js';

const out = {};
const at = (s, d, dy = 0) => { place(s, d, out); return [out.x, out.y + dy, out.z]; };
const aim = (s) => { place(s, 0, out); return { yaw: Math.atan2(-out.tz, out.tx), pitch: Math.atan(out.slope) }; };
/** A box laid along the road at arc length s, d metres to the right. */
export function along(f, s, d, dy, w, h, depth, color, o = {}) {
  const a = aim(s);
  f.box(w, h, depth, color, { ...o, at: at(s, d, dy), rot: [0, a.yaw, a.pitch], order: 'YZX' });
}

function ribbon(d0, d1, lift, material) {
  const pos = [], index = [], n = Math.ceil(track.length / 2);
  for (let i = 0; i <= n; i++) {
    const s = i / n * track.length;
    pos.push(...at(s, d0, lift), ...at(s, d1, lift));
    if (i) { const k = i * 2; index.push(k - 2, k - 1, k, k, k - 1, k + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}

export function buildRoad(scene) {
  const R = rng(77), mat = forgeMaterial(), signs = new Signs();
  scene.add(ribbon(-HALF, HALF, 0.04, groundMaterial('asphalt', { color: '#4b4d52', tile: 6 })));
  const walk = groundMaterial('concrete', { color: '#b4aea4', tile: 3 });
  scene.add(ribbon(-HALF - 5.5, -HALF, 0.1, walk), ribbon(HALF, HALF + 5.5, 0.1, walk));

  const f = new Forge({ '#8d9299': 'metal' });
  const L = track.length;
  for (let s = 0; s < L; s += 2) {
    const i = track.wrap(Math.floor(s)), bend = Math.abs(track.curve[i]);
    for (const side of [-1, 1]) {
      // edge line or red/white kerb
      if (bend > 0.008) along(f, s, side * (HALF - 0.45), 0.02, 2.05, 0.09, 0.9, Math.floor(s / 2) % 2 ? '#c8231c' : '#f1efe8');
      else along(f, s, side * (HALF - 0.4), 0.03, 2.05, 0.03, 0.18, '#e8e6de');
    }
    if (Math.floor(s / 2) % 4 < 2) along(f, s, 0, 0.03, 2.05, 0.025, 0.14, '#cfccc2');
  }
  for (let s = 0; s < L; s += 4) {
    const bend = track.curve[track.wrap(Math.floor(s))];
    for (const side of [-1, 1]) {
      const d = side * (HALF + 0.45), outer = -Math.sign(bend) === side && Math.abs(bend) > 0.012;
      along(f, s, d, 0.3, 4.1, 0.28, 0.14, '#8d9299');
      along(f, s, d, 0.68, 4.1, 0.28, 0.14, outer ? (Math.floor(s / 4) % 2 ? '#c8231c' : '#f1efe8') : '#8d9299');
      along(f, s, d + side * 0.12, 0, 0.14, 1.05, 0.14, '#4a4e56');
      if (s % 16 === 0) { // catch fence
        along(f, s, d + side * 0.25, 0, 0.1, 3.1, 0.1, '#3a3e46');
        along(f, s + 8, d + side * 0.25, 3, 16.1, 0.035, 0.035, '#565b64');
      }
    }
  }
  // advertising boards on the barriers
  for (let s = 30, k = 0; s < L; s += 26, k++) {
    const side = k % 2 ? 1 : -1, a = aim(s);
    signs.add(Math.floor(R() * signs.count), { at: at(s, side * (HALF + 0.33), 0.62), rot: a.yaw + (side > 0 ? Math.PI : 0), w: 6.4, h: 0.85 });
  }
  // street lamps
  for (let s = 12, k = 0; s < L; s += 28, k++) {
    const side = k % 2 ? 1 : -1;
    along(f, s, side * (HALF + 2.3), 0, 0.22, 8.2, 0.22, '#2e3138');
    along(f, s, side * (HALF + 1.2), 8.1, 0.16, 0.14, 2.4, '#2e3138');
    along(f, s, side * (HALF + 0.2), 7.95, 0.9, 0.22, 0.55, '#ffcf7a', { glow: 1 });
  }
  // start line and gantry
  for (let c = 0; c < 14; c++) for (let r = 0; r < 3; r++) along(f, r * 0.9 - 0.9, c - 6.5, 0.05, 0.9, 0.02, 1, (c + r) % 2 ? '#15161a' : '#f4f2ec');
  for (const side of [-1, 1]) along(f, 1, side * (HALF + 1.1), 0, 0.7, 8, 0.7, '#22252c');
  along(f, 1, 0, 6.6, 0.8, 1.7, HALF * 2 + 3, '#22252c');
  for (let c = -2; c <= 2; c++) along(f, 0.55, c * 1.1, 6.15, 0.2, 0.45, 0.5, '#ff2418', { glow: 1 });
  const gantry = aim(1);
  signs.add(30, { at: at(0.55, 0, 7.45), rot: gantry.yaw - Math.PI / 2, w: 12, h: 1.55 });
  // grandstands with a crowd, either side of the grid
  const shirts = ['#a8423a', '#3c5f93', '#c9a648', '#cfccc4', '#3f7a5c', '#6d5a82', '#b86f3e', '#3a3d46', '#4a4e59', '#8d8a86'];
  for (const [side, from, to] of [[1, -62, 34], [-1, -40, 20]])
    for (let s = from; s < to; s += 6) {
      for (let row = 0; row < 5; row++) {
        along(f, s, side * (HALF + 6.6 + row * 1.3), 0, 6.02, 0.8 + row * 0.75, 1.3, row % 2 ? '#8e8a84' : '#a5a099');
        for (let p = 0; p < 7; p++) if (R() < 0.7) {
          const shirt = shirts[Math.floor(R() * shirts.length)], u = s - 2.6 + p * 0.85 + R() * 0.2, d = side * (HALF + 6.7 + row * 1.3);
          const tall = 0.45 + R() * 0.2;
          along(f, u, d, 0.8 + row * 0.75, 0.4, tall, 0.28, shirt);
          along(f, u, d, 0.8 + tall + row * 0.75, 0.22, 0.24, 0.22, R() < 0.5 ? '#c8946c' : '#8a5a3c');
        }
      }
      along(f, s, side * (HALF + 13.4), 0, 0.2, 8, 0.2, '#31343c');
      along(f, s, side * (HALF + 10), 7.6, 6.02, 0.22, 7.6, (s / 6) & 1 ? '#c8231c' : '#f1efe8');
    }
  const mesh = new THREE.Mesh(f.build(), mat);
  mesh.castShadow = mesh.receiveShadow = true;
  const boards = new THREE.Mesh(signs.build(), signMaterial());
  scene.add(mesh, boards);
}
