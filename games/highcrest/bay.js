// What lies across the water: a suspension bridge and the hills of the far shore. Looks only.
import * as THREE from 'three';
import { Forge, forgeMaterial } from '../../engine/forge.js';
import { rng } from '../../engine/rng.js';
import { SHORE } from './terrain.js';

export function buildBay(scene) {
  const R = rng(613), f = new Forge({});
  const steel = '#a9aeb0', deck = 34, z = SHORE + 210, towers = [-200, 130], top = 118;
  // deck: two chords with a Warren truss between them
  for (let x = -640; x < 640; x += 14) {
    for (const s of [-6, 6]) {
      f.box(14.1, 0.9, 0.7, steel, { at: [x + 7, deck, z + s] }).box(14.1, 0.9, 0.7, steel, { at: [x + 7, deck - 7, z + s] });
      f.box(0.6, 7, 0.5, steel, { at: [x, deck - 6.6, z + s] });
      for (const k of [-1, 1]) f.box(0.45, 9.4, 0.4, steel, { at: [x + 7 - k * 3.5, deck - 7.6, z + s], rot: [0, 0, k * 0.78] });
    }
    f.box(14.1, 0.5, 13, '#55585c', { at: [x + 7, deck + 0.5, z] });
  }
  // portal towers with crossed bracing
  for (const x of towers) {
    for (const s of [-7.5, 7.5]) f.box(4.4, top + 8, 3, steel, { at: [x, -8, z + s] });
    for (const y of [deck + 8, deck + 34, deck + 60, top - 5]) f.box(3, 3, 15, steel, { at: [x, y, z] });
    for (const y of [deck + 21, deck + 47, deck + 72]) for (const k of [-1, 1]) f.box(1.2, 29, 1.2, steel, { at: [x, y - 14.5, z], rot: [k * 0.52, 0, 0] });
    f.box(13, 9, 24, '#8f8b82', { at: [x, -5, z] });
  }
  // main cables hang as parabolas; a suspender drops from them every 12 m
  const spans = [[-640, deck + 2, -200, top, 0], [-200, top, 130, top, top - deck - 5], [130, top, 560, deck + 2, 0]];
  for (const [x0, y0, x1, y1, sag] of spans) {
    const n = Math.ceil((x1 - x0) / 12), y = (t) => y0 + (y1 - y0) * t - sag * 4 * t * (1 - t) - (sag ? 0 : 36 * t * (1 - t));
    for (let k = 0; k < n; k++) {
      const a = k / n, b = (k + 1) / n, dx = (x1 - x0) / n, dy = y(b) - y(a), xa = x0 + (x1 - x0) * a;
      for (const s of [-7.5, 7.5]) {
        f.box(Math.hypot(dx, dy) + 0.2, 0.55, 0.55, steel, { at: [xa + dx / 2, (y(a) + y(b)) / 2, z + s], rot: [0, 0, Math.atan2(dy, dx)] });
        if (y(a) > deck + 1.5) f.box(0.18, y(a) - deck, 0.18, steel, { at: [xa, deck, z + s] });
      }
    }
  }
  const mat = forgeMaterial({ rooms: true });
  const bridge = new THREE.Mesh(f.build(), mat);
  scene.add(bridge);

  // far shore: two ranges of rounded hills, with a scatter of pale buildings along the water
  for (const [dist, height, color] of [[720, 85, '#56654f'], [1000, 150, '#5f6d6a']]) {
    const nx = 160, nz = 8, pos = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = -1700 + i / nx * 3400, v = j / nz;
      const ridge = 0.55 + 0.25 * Math.sin(x * 0.0047 + dist) + 0.14 * Math.sin(x * 0.013 + 1) + 0.06 * Math.sin(x * 0.041);
      pos.push(x, -3 + height * ridge * Math.sin(v * Math.PI / 2) * (0.92 + R() * 0.12), SHORE + dist + v * 170);
      if (i < nx && j < nz) { const k = j * (nx + 1) + i; idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1 })));
  }
  const town = new Forge({});
  for (let i = 0; i < 520; i++) {
    const x = (R() - 0.5) * 2000, w = 5 + R() * 9;
    town.box(w, 3 + R() * R() * 22, 6, ['#d9d5cb', '#c8bba8', '#aeb4b8', '#b98f7a'][Math.floor(R() * 4)], { at: [x, -2, SHORE + 718 + R() * 14] });
  }
  scene.add(new THREE.Mesh(town.build(), mat));
}
