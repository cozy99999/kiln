// Everything that shines round the circuit at dusk.
import * as THREE from 'three';
import { createPools } from '../../engine/trails.js';
import { Glow, createHalos, createSearchlights, neonSigns } from '../../engine/neon.js';
import { Forge, forgeMaterial } from '../../engine/forge.js';
import { rng } from '../../engine/rng.js';
import { track, HALF, place } from './track.js';

const CYAN = '#16d8ff', PINK = '#ff2f8e', AMBER = '#ff9a2e', VIOLET = '#8b5cff', LAMP = '#ffb566';
const o = {}, at = (s, d, y = 0) => { place(s, d, o); return [o.x, o.y + y, o.z]; };
const bend = (s) => track.curve[track.wrap(Math.floor(((s % track.length) + track.length) % track.length))];
export const ARCHES = [96, 122, 148, 174, 200, 640, 668, 696, 1120, 1148, 1176, 1560, 1586, 1612];

export function buildNeon(scene) {
  const L = track.length, R = rng(404), halos = [], pools = [], f = new Forge();
  const pool = (s, d, w, len, color, gain) => pools.push({ s, d, w, len, color: new THREE.Color(color).multiplyScalar(gain) });

  // street lamps: a halo at the head, warm light on the wet road (positions as in road.js)
  for (let s = 12, k = 0; s < L; s += 28, k++) {
    const side = k % 2 ? 1 : -1;
    halos.push({ at: at(s, side * (HALF + 0.2), 7.85), size: 3.4, color: LAMP, gain: 0.8 });
    pool(s, side * (HALF - 2.2), 19, 24, LAMP, 5.5);
  }

  // two lines of light on the barriers, running with the race: they draw the road ahead
  const strip = new Glow(), n = Math.round(L / 3);
  const tone = (s, side) => new THREE.Color(side < 0 ? CYAN : PINK).lerp(new THREE.Color(side < 0 ? VIOLET : AMBER), 0.5 - 0.5 * Math.cos(s / L * Math.PI * 4));
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    const a = i / n * L, b = (i + 1) / n * L, d = side * (HALF + 0.32);
    strip.quad(at(a, d, 0.88), at(b, d, 0.88), at(b, d, 0.98), at(a, d, 0.98), tone(a, side), { gain: 3.2, color2: tone(b, side), phase: [a / 45, b / 45] });
  }
  strip.build(scene, { speed: 0.9, floor: 0.45, width: 0.5 });

  // arches over the road: a frame with tubes of light, firing one after the other
  const hoop = new Glow();
  ARCHES.forEach((s, i) => {
    const c = [CYAN, PINK, VIOLET, AMBER][Math.floor(i / 1) % 4], h = 7.2, w = HALF + 1.15;
    place(s, 0, o);
    const yaw = Math.atan2(-o.tz, o.tx);
    for (const side of [-1, 1]) f.box(0.35, h, 0.35, '#14161c', { at: at(s, side * (w + 0.2)), rot: [0, yaw, 0] });
    f.box(0.35, 0.4, w * 2 + 0.8, '#14161c', { at: at(s, 0, h), rot: [0, yaw, 0] });
    for (const ds of [-0.2, 0.2]) {
      const opt = { gain: 4.5, phase: [i * 0.21, i * 0.21] };
      for (const side of [-1, 1]) hoop.quad(at(s + ds, side * w, 0.3), at(s + ds, side * (w - 0.14), 0.3), at(s + ds, side * (w - 0.14), h - 0.1), at(s + ds, side * w, h - 0.1), c, opt);
      hoop.quad(at(s + ds, -w, h - 0.2), at(s + ds, w, h - 0.2), at(s + ds, w, h - 0.05), at(s + ds, -w, h - 0.05), c, opt);
    }
    pool(s, 0, 20, 13, c, 3.4);
  });
  hoop.build(scene, { speed: -0.8, floor: 0.4, width: 0.6 });

  // LED arrows on the outside of every real bend
  const arrow = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'); g.fillStyle = '#08090c'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(26, 14); g.lineTo(60, 14); g.lineTo(100, 64); g.lineTo(60, 114); g.lineTo(26, 114); g.lineTo(66, 64); g.fill();
    g.fillStyle = 'rgba(8,9,12,.5)'; for (let i = 0; i < 128; i += 8) { g.fillRect(i, 0, 2, 128); g.fillRect(0, i, 128, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  })();
  const boards = new Glow();
  for (let s = 0; s < L; s += 4) {
    const k = bend(s + 2);
    if (Math.abs(k) < 0.013) continue;
    const d = -Math.sign(k) * (HALF + 0.75), hot = Math.abs(k) > 0.03 ? '#ff3a1c' : AMBER;
    // read from the road: arrows point the way the bend goes, which is always forward along the barrier
    boards.quad(at(s, d, 1.2), at(s + 4, d, 1.2), at(s + 4, d, 2.25), at(s, d, 2.25), hot, { gain: 2.6, uv: [0, 0, 3, 1] });
  }
  if (boards.index.length) boards.build(scene, { map: arrow, scroll: 1.4 });

  // neon signs on posts along the pavements
  const words = [['HOTEL', PINK, CYAN], ['RAMEN', AMBER, PINK], ['JAZZ', CYAN, VIOLET], ['GARAGE', '#ff4a2a', AMBER], ['OYSTERS', CYAN, AMBER], ['ARCADE', VIOLET, PINK], ['PIZZA', '#ff4a2a', '#3dff9a'], ['VINYL', '#3dff9a', CYAN], ['24 HRS', AMBER, '#ff4a2a'], ['CINEMA', PINK, AMBER]];
  const { map, box } = neonSigns(words.map(([text, color, second]) => ({ text, color, second }))), signs = new Glow();
  for (let s = 58, k = 0; s < L - 90; s += 31 + R() * 16, k++) {
    if (ARCHES.some((a) => Math.abs(a - s) < 6)) continue;
    const side = R() < 0.5 ? -1 : 1, i = Math.floor(R() * words.length), h = 4.6 + R() * 1.6, w = h / 4, d = side * (HALF + 4.6), y = 3.4 + R();
    place(s, 0, o);
    const yaw = Math.atan2(-o.tz, o.tx);
    f.box(0.14, y + h + 0.2, 0.14, '#1b1d24', { at: at(s, d + side * (w / 2 + 0.1)), rot: [0, yaw, 0] });
    f.box(0.22, h + 0.16, w + 0.16, '#101218', { at: at(s, d, y - 0.08), rot: [0, yaw, 0] });
    for (const face of [-1, 1]) { // both ways up the street, never mirrored
      const l = d + face * w / 2, r = d - face * w / 2;
      signs.quad(at(s + face * 0.13, l, y), at(s + face * 0.13, r, y), at(s + face * 0.13, r, y + h), at(s + face * 0.13, l, y + h), '#ffffff', { gain: 2.3, uv: box(i) });
    }
    halos.push({ at: at(s, d, y + h / 2), size: 9, color: words[i][1], gain: 0.16 });
    pool(s, side * (HALF - 0.5), 14, 14, words[i][1], 1.7);
  }
  signs.build(scene, { map });
  const frames = new THREE.Mesh(f.build(), forgeMaterial()); frames.castShadow = false; scene.add(frames);

  // light lying on the road; the pavement stands 6 cm above it
  createPools(scene, pools, (s, d) => at(s, d, Math.abs(d) > HALF + 0.3 ? 0.11 : 0.05));

  createHalos(scene, halos);
  const sky = createSearchlights(scene, [-58, -20, 22, 60].map((s, i) => ({ at: at((s + L) % L, i % 2 ? HALF + 22 : -HALF - 22, 0), color: i % 2 ? '#a9c8ff' : '#ffb8d8' })));
  return { update(t) { sky.update(t); } };
}
