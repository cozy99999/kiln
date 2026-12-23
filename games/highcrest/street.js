// Wear on the carriageway, joints in the pavement, and the clutter that lines a city street.
import * as THREE from 'three';
import { Forge, forgeMaterial } from '../../engine/forge.js';
import { rng } from '../../engine/rng.js';
import { track, HALF, place } from './track.js';

function texture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// a see-through ribbon over the road: v runs along it, one texture every `period` metres
function overlay(scene, d0, d1, lift, map, period) {
  const pos = [], uv = [], nor = [], idx = [], o = {};
  const n = Math.ceil(track.length / 2);
  for (let i = 0; i <= n; i++) {
    const s = Math.min(track.length, i * 2);
    for (const [k, d] of [d0, d1].entries()) {
      place(s, d, o);
      pos.push(o.x, o.y + lift, o.z); nor.push(0, 1, 0); uv.push(k, s / period);
    }
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function buildStreet(scene) {
  const R = rng(404);
  const wear = texture(512, 2048, (x, w, h) => {
    const px = w / (HALF * 2), py = h / 56;
    for (let i = 0; i < 9; i++) { // newer and older patches of tarmac
      x.fillStyle = R() < 0.6 ? 'rgba(14,14,16,0.3)' : 'rgba(150,146,138,0.16)';
      x.fillRect(R() * w, R() * h, (0.8 + R() * 2.5) * px, (1 + R() * 6) * py);
    }
    for (const lane of [-3, 3]) for (const wheel of [-0.85, 0.85]) { // rubber laid down where the tyres run
      const cx = w / 2 + (lane + wheel) * px, g = x.createLinearGradient(cx - 0.6 * px, 0, cx + 0.6 * px, 0);
      g.addColorStop(0, 'rgba(8,8,10,0)'); g.addColorStop(0.5, 'rgba(8,8,10,0.3)'); g.addColorStop(1, 'rgba(8,8,10,0)');
      x.fillStyle = g; x.fillRect(cx - 0.6 * px, 0, 1.2 * px, h);
    }
    x.lineCap = 'round';
    for (let i = 0; i < 5; i++) { // skid marks
      const sx = R() * w, sy = R() * h, len = (6 + R() * 14) * py, bend = (R() - 0.5) * 3 * px;
      x.strokeStyle = 'rgba(5,5,6,0.4)'; x.lineWidth = 0.22 * px;
      for (const off of [0, 1.6 * px]) { x.beginPath(); x.moveTo(sx + off, sy); x.quadraticCurveTo(sx + off, sy + len / 2, sx + off + bend, sy + len); x.stroke(); }
    }
    x.strokeStyle = 'rgba(12,12,12,0.55)'; x.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) { // cracks, sealed with tar
      let cx = R() * w, cy = R() * h;
      x.beginPath(); x.moveTo(cx, cy);
      for (let k = 0; k < 8; k++) { cx += (R() - 0.5) * 34; cy += R() * 26; x.lineTo(cx, cy); }
      x.stroke();
    }
    for (let i = 0; i < 3; i++) { // manhole covers
      const cx = w / 2 + (R() - 0.5) * 8 * px, cy = R() * (h - 80) + 40;
      for (const [r, col] of [[0.48, '#4a4744'], [0.4, '#262524'], [0.3, '#3a3836']]) { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, r * px, r * py, 0, 0, 7); x.fill(); }
    }
  });
  overlay(scene, -HALF, HALF, 0.052, wear, 56);
  const flags = texture(512, 512, (x, w) => {
    const cell = w / 4;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      x.fillStyle = R() < 0.5 ? `rgba(60,55,48,${R() * 0.22})` : `rgba(235,228,214,${R() * 0.14})`;
      x.fillRect(i * cell, j * cell, cell, cell);
    }
    x.fillStyle = 'rgba(40,36,30,0.6)';
    for (let i = 0; i < 4; i++) { x.fillRect(i * cell, 0, 3, w); x.fillRect(0, i * cell, w, 3); }
    for (let i = 0; i < 160; i++) { x.fillStyle = 'rgba(30,28,26,0.35)'; x.beginPath(); x.arc(R() * w, R() * w, 1 + R() * 3, 0, 7); x.fill(); }
  });
  overlay(scene, -HALF - 5.5, -HALF - 0.6, 0.115, flags, 4.9);
  overlay(scene, HALF + 0.6, HALF + 5.5, 0.115, flags, 4.9);

  // hydrants, bins, meters, sign posts, planters and boxes along both pavements
  const f = new Forge({}), o = {};
  for (let s = 12; s < track.length - 90; s += 9 + R() * 8) {
    if (s < 50) continue;
    const side = R() < 0.5 ? -1 : 1, d = side * (HALF + 3.1 + R() * 0.5);
    place(s, d, o);
    const x = o.x, y = o.y + 0.1, z = o.z, yaw = Math.atan2(-o.tz, o.tx), k = R();
    if (k < 0.18) f.cyl(0.17, 0.2, 0.6, '#c9a21f', { at: [x, y, z] }).ball(0.18, '#c9a21f', { at: [x, y + 0.62, z] }).cyl(0.07, 0.07, 0.5, '#8a6f16', { at: [x, y + 0.38, z], rot: [0, yaw, Math.PI / 2] });
    else if (k < 0.38) f.cyl(0.3, 0.26, 0.95, '#2f4a3c', { at: [x, y, z] }).cyl(0.33, 0.33, 0.08, '#1f2b25', { at: [x, y + 0.95, z] });
    else if (k < 0.58) f.cyl(0.035, 0.035, 1.1, '#6d7076', { at: [x, y, z] }).box(0.2, 0.32, 0.14, '#4b5058', { at: [x, y + 1.1, z], rot: [0, yaw, 0] });
    else if (k < 0.76) f.cyl(0.035, 0.035, 2.5, '#8a8e94', { at: [x, y, z] }).box(0.04, 0.55, 0.4, '#e9e7df', { at: [x, y + 2.1, z], rot: [0, yaw, 0] }).box(0.05, 0.12, 0.34, '#a82a22', { at: [x, y + 2.42, z], rot: [0, yaw, 0] });
    else if (k < 0.88) f.box(0.55, 1.05, 0.5, R() < 0.5 ? '#1f4f86' : '#8f2b24', { at: [x, y, z], rot: [0, yaw, 0] });
    else f.box(1.3, 0.45, 0.55, '#8d877c', { at: [x, y, z], rot: [0, yaw, 0] }).ball(0.34, '#3f5a2c', { at: [x - 0.3, y + 0.55, z] }).ball(0.3, '#4c6a32', { at: [x + 0.3, y + 0.52, z] });
  }
  const mesh = new THREE.Mesh(f.build(), forgeMaterial({ roughness: 0.55, reflect: 1 }));
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}
