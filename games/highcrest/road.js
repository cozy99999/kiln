// The circuit: asphalt, pavements, kerbs, barriers, start gantry, stands, lamps. Looks only.
import * as THREE from 'three';
import { Forge, forgeMaterial, groundMaterial } from '../../engine/forge.js';
import { Signs, signMaterial } from '../../engine/signs.js';
import { rng } from '../../engine/rng.js';
import { crowd } from './crowd.js';
import { track, HALF, place } from './track.js';

const RED = ['#9e3a30', '#8a3a33', '#a2534a'], WHITE = ['#cfcbc0', '#b5b0a4', '#c4bfb2'], RAIL = ['#8d9299', '#858a90', '#959799'];

/** Rubber laid down where the cars brake and run wide. */
function skids(scene, R) {
  const pos = [], index = [];
  for (let s = 0; s < track.length; s += 9) {
    const bend = track.curve[track.wrap(Math.floor(s + 20))];
    if (Math.abs(bend) < 0.01 || R() < 0.35) continue;
    // a pair of tyre tracks drifting from the line towards the outside of the bend
    const d0 = (R() - 0.5) * HALF, drift = -Math.sign(bend) * (0.5 + R() * 2.5), length = 10 + R() * 18;
    for (const wheel of [-0.75, 0.75]) for (let i = 0; i <= 12; i++) {
      const t = i / 12, d = Math.max(-HALF + 0.6, Math.min(HALF - 0.6, d0 + drift * t * t + wheel)), w = 0.16 * Math.sin(Math.PI * (0.05 + t * 0.9));
      const k = pos.length / 3;
      pos.push(...at(s + t * length, d - w, 0.055), ...at(s + t * length, d + w, 0.055));
      if (i) index.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#0e0e10', roughness: 0.75, transparent: true, opacity: 0.32, depthWrite: false })));
}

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
  skids(scene, rng(78));
  const walk = groundMaterial('concrete', { color: '#b4aea4', tile: 3 });
  scene.add(ribbon(-HALF - 5.5, -HALF, 0.1, walk), ribbon(HALF, HALF + 5.5, 0.1, walk));

  const f = new Forge({ '#8d9299': 'metal' });
  const L = track.length;
  for (let s = 0; s < L; s += 2) {
    const i = track.wrap(Math.floor(s)), bend = Math.abs(track.curve[i]);
    for (const side of [-1, 1]) {
      // edge line or red/white kerb
      if (bend > 0.008) along(f, s, side * (HALF - 0.45), 0.02, 2.05, 0.09, 0.9, (Math.floor(s / 2) % 2 ? RED : WHITE)[Math.floor(R() * 3)]); // weathered unevenly
      else along(f, s, side * (HALF - 0.4), 0.03, 2.05, 0.03, 0.18, '#e8e6de');
    }
    if (Math.floor(s / 2) % 4 < 2) along(f, s, 0, 0.03, 2.05, 0.025, 0.14, '#cfccc2');
  }
  for (let s = 0; s < L; s += 4) {
    const bend = track.curve[track.wrap(Math.floor(s))];
    for (const side of [-1, 1]) {
      const d = side * (HALF + 0.45), outer = -Math.sign(bend) === side && Math.abs(bend) > 0.012;
      along(f, s, d, 0.3, 4.1, 0.28, 0.14, RAIL[Math.floor(R() * 3)]);
      along(f, s, d, 0.68, 4.1, 0.28, 0.14, outer ? (Math.floor(s / 4) % 2 ? RED : WHITE)[Math.floor(R() * 3)] : RAIL[Math.floor(R() * 3)]);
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
    if (Math.abs(aim(s - 3.2).yaw - aim(s + 3.2).yaw) > 0.05) continue; // a flat board would cut through a curved barrier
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
  // aluminium bleachers on a steel frame, a full crowd and a canvas roof
  const people = [];
  for (const [side, from, to] of [[1, -62, 34], [-1, -40, 20]]) {
    for (let s = from; s < to; s += 6) {
      for (let row = 0; row < 5; row++) {
        const d = side * (HALF + 6.6 + row * 1.0), h = 0.55 + row * 0.55;
        along(f, s, d, h - 0.07, 5.98, 0.07, 0.34, '#b4b8bc');
        along(f, s, d - side * 0.42, h - 0.5, 5.98, 0.05, 0.42, '#7d8288');
        for (let p = 0; p < 10; p++) if (R() < 0.82) {
          place(s - 2.75 + p * 0.6 + R() * 0.12, d, out);
          people.push({ x: out.x, y: out.y + h, z: out.z, yaw: Math.atan2(-out.tz, out.tx) - side * Math.PI / 2 });
        }
      }
      for (const u of [-3, 0]) {
        for (let k = 0; k < 3; k++) along(f, s + u, side * (HALF + 6.6 + k * 2), 0, 0.08, 0.5 + k * 1.1, 0.08, '#5b6068');
        along(f, s + u, side * (HALF + 11.3), 0, 0.14, 6.2, 0.14, '#3c4048');
      }
      along(f, s, side * (HALF + 5.9), 1.0, 6.02, 0.06, 0.06, '#8d9299');
      for (let u = -3; u < 3; u += 0.5) along(f, s + u, side * (HALF + 5.9), 0, 0.035, 1.02, 0.035, '#8d9299');
      along(f, s, side * (HALF + 11.5), 0, 6.02, 3.4, 0.08, '#2e3a4c');
      along(f, s, side * (HALF + 9), 6.2, 6.02, 0.1, 5.4, (s / 6) & 1 ? '#9c2a24' : '#d9d6cc');
      along(f, s, side * (HALF + 6.4), 5.85, 6.02, 0.45, 0.05, '#9c2a24');
    }
  }
  crowd(scene, people, R);
  const mesh = new THREE.Mesh(f.build(), mat);
  mesh.castShadow = mesh.receiveShadow = true;
  const boards = new THREE.Mesh(signs.build(), signMaterial());
  scene.add(mesh, boards);
}
