// The gate and the bandit camp's cloth.
import * as THREE from 'three/webgpu';
import { Forge, forgeMaterial } from '../../engine/forge.js';
import { height, TORII, CAMP, ARENA } from './world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// A beam whose ends sweep upward.
function beam(length, h, d, lift) {
  const g = new THREE.BoxGeometry(length, h, d, 40, 1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.pow(Math.abs(p.getX(i)) / (length / 2), 4) * lift);
  g.computeVertexNormals();
  return g;
}

export function torii(scene) {
  const F = new Forge({ '#8e3b28': 'planks', '#3a2c25': 'planks', '#8d8a80': 'rock', '#c9ac72': 'fabric' });
  const red = '#8e3b28', dark = '#3a2c25', half = TORII.half;
  for (const s of [-1, 1]) {
    F.add(new THREE.CylinderGeometry(0.19, 0.25, 4.5, 20), red, { at: V(s * (half - 0.06), 2.25, 0), rot: [0, 0, s * 0.028] });
    F.add(new THREE.CylinderGeometry(0.36, 0.44, 0.4, 14), '#8d8a80', { at: V(s * half, 0.14, 0) });
    F.add(new THREE.CylinderGeometry(0.27, 0.28, 0.34, 20), dark, { at: V(s * half, 0.5, 0) });
  }
  F.add(new THREE.BoxGeometry(half * 2 + 1.2, 0.24, 0.16), red, { at: V(0, 3.55, 0) });
  F.add(new THREE.BoxGeometry(0.22, 0.55, 0.14), red, { at: V(0, 3.94, 0) });
  F.add(beam(half * 2 + 1.7, 0.24, 0.34, 0.2), red, { at: V(0, 4.34, 0) });
  F.add(beam(half * 2 + 2.1, 0.17, 0.46, 0.27), dark, { at: V(0, 4.55, 0) });
  const sag = (x) => 3.3 - 0.28 * (1 - (x / half) ** 2);
  const rope = new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((k) => V(k * half, sag(k * half), 0.2)));
  F.add(new THREE.TubeGeometry(rope, 48, 0.075, 8), '#c9ac72');
  const group = F.build();
  const gate = new THREE.Mesh(group.geometry || group, forgeMaterial({ weather: 0.8, ground: 0 }));
  const root = group.isObject3D ? group : gate;
  root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  // white paper streamers, folded in a zigzag
  const paper = new THREE.MeshStandardNodeMaterial({ color: '#e9e4d6', side: THREE.DoubleSide, roughness: 0.9 });
  const tags = [-1.3, -0.45, 0.45, 1.3].map((x) => {
    const tag = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.16), paper);
      m.position.set((i % 2 ? 0.045 : -0.045), -0.1 - i * 0.14, 0);
      tag.add(m);
    }
    tag.position.set(x, sag(x) - 0.03, 0.22);
    root.add(tag);
    return tag;
  });
  root.position.set(TORII.x, height(TORII.x, TORII.z) - 0.05, TORII.z);
  scene.add(root);
  return (t) => tags.forEach((g, i) => { g.rotation.x = Math.sin(t * 2.1 + i * 1.7) * 0.18; g.rotation.y = Math.sin(t * 1.3 + i) * 0.3; });
}

function painted(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  // cloth weave and dirt along the hem
  for (let i = 0; i < w * h / 14; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.06)'; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1); }
  const grime = g.createLinearGradient(0, h * 0.6, 0, h);
  grime.addColorStop(0, 'rgba(70,50,25,0)'); grime.addColorStop(1, 'rgba(70,50,25,.55)');
  g.fillStyle = grime; g.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// the bandits' own crest: three reeds in a ring
function crest(g, x, y, r, color) {
  g.strokeStyle = color; g.lineWidth = r * 0.16; g.lineCap = 'round';
  g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
  for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(x, y + r * 0.62); g.quadraticCurveTo(x + k * r * 0.1, y - r * 0.1, x + k * r * 0.45, y - r * 0.55 + Math.abs(k) * r * 0.12); g.stroke(); }
}

function cloth(w, h, map, fold) {
  const g = new THREE.PlaneGeometry(w, h, 48, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 5.5) * fold * (0.6 - p.getY(i) / h));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardNodeMaterial({ map, side: THREE.DoubleSide, roughness: 1 }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// what a camera must not look through: circles [x, z, r] filled in by camp()
export const occluders = [];

export function camp(scene) {
  const curtain = painted(1024, 320, (g, w, h) => {
    g.fillStyle = '#d8cfba'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#27303f'; g.fillRect(0, 0, w, h * 0.16); g.fillRect(0, h * 0.8, w, h * 0.09);
    for (const x of [0.2, 0.5, 0.8]) crest(g, w * x, h * 0.48, h * 0.22, '#27303f');
  });
  const flag = painted(192, 768, (g, w, h) => {
    g.fillStyle = '#7c271e'; g.fillRect(0, 0, w, h);
    crest(g, w / 2, w * 0.62, w * 0.32, '#e8dcc0');
    g.fillStyle = '#e8dcc0'; g.fillRect(0, h * 0.82, w, h * 0.04);
  });
  const wood = new Forge({ '#5a4330': 'planks' }), at = (dx, dz) => ({ x: CAMP.x + dx, z: CAMP.z + dz, y: height(CAMP.x + dx, CAMP.z + dz) });
  const pole = (dx, dz, len) => { const a = at(dx, dz); wood.add(new THREE.CylinderGeometry(0.04, 0.05, len, 8), '#5a4330', { at: V(a.x, a.y + len / 2 - 0.1, a.z) }); };
  const flags = [];
  // two runs of curtain screening the back of the camp, clear of the road
  for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
    const dx = side * (4.6 + i * 1.5), dz = 2.5 + i * -3.4, turn = side * (0.45 + i * 0.6), a = at(dx, dz);
    const c = cloth(3.4, 1.15, curtain, 0.07);
    c.position.set(a.x, a.y + 0.95, a.z); c.rotation.y = -turn; scene.add(c);
    for (let e = -1.6; e <= 1.6; e += 0.8) occluders.push([a.x + Math.cos(turn) * e, a.z + Math.sin(turn) * e, 0.5]);
    for (const e of [-1.7, 1.7]) pole(dx + Math.cos(turn) * e, dz + Math.sin(turn) * e, 1.75);
  }
  for (const [dx, dz] of [[-4.2, -5.5], [4.2, -5.5], [-3.6, 6], [3.6, 6]]) {
    const a = at(dx, dz), f = cloth(0.7, 2.6, flag, 0.05);
    f.geometry.translate(0.37, 0, 0);
    f.position.set(a.x, a.y + 2.05, a.z); scene.add(f); flags.push(f);
    pole(dx, dz, 3.5);
    occluders.push([a.x, a.z, 0.9]);
  }
  const built = wood.build(), root = built.isObject3D ? built : new THREE.Mesh(built, forgeMaterial());
  root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  scene.add(root);
  return (t) => flags.forEach((f, i) => { f.rotation.y = -0.35 + Math.sin(t * 1.4 + i) * 0.28; });
}
/** The duelling ring: a straw rope with paper streamers on stakes, and tall banners the low sun shines through. */
export function ring(scene) {
  const wood = new Forge({ '#5a4330': 'planks' }), r = ARENA.r + 1.4, posts = [];
  const paper = new THREE.MeshStandardNodeMaterial({ color: '#efe6d2', emissive: '#a8743c', emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.9 });
  const strips = [], streamers = new THREE.Group();
  for (let i = 0; i <= 22; i++) {
    // open toward the road the player comes by
    const a = Math.PI + 0.42 + i / 22 * (Math.PI * 2 - 0.84), x = ARENA.x + Math.sin(a) * r, z = ARENA.z + Math.cos(a) * r, y = height(x, z);
    posts.push(V(x, y + 1.02, z));
    wood.add(new THREE.CylinderGeometry(0.04, 0.055, 1.3, 8), '#5a4330', { at: V(x, y - 0.12, z) });
  }
  const line = [];
  posts.forEach((p, i) => {
    line.push(p);
    const q = posts[i + 1];
    if (!q) return;
    for (const k of [0.25, 0.5, 0.75]) line.push(p.clone().lerp(q, k).add(V(0, -0.16 * Math.sin(k * Math.PI), 0)));
    for (const k of [0.3, 0.7]) {
      const s = new THREE.Group(), at = p.clone().lerp(q, k);
      s.position.set(at.x, at.y - 0.16, at.z); s.rotation.y = Math.atan2(at.x - ARENA.x, at.z - ARENA.z);
      for (let j = 0; j < 3; j++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.13), paper); m.position.set((j % 2 ? 0.045 : -0.02), -0.06 - j * 0.11, 0); m.rotation.z = j % 2 ? 0.35 : -0.35; s.add(m); }
      streamers.add(s); strips.push(s);
    }
  });
  const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 420, 0.032, 6), new THREE.MeshStandardNodeMaterial({ color: '#b89658', roughness: 1 }));
  rope.castShadow = true; scene.add(rope, streamers);

  const flags = [], faces = [['#8f1d14', '#f0dfba'], ['#1d1a1c', '#d9b25a']].map(([ground, ink]) => painted(192, 960, (g, w, h) => {
    g.fillStyle = ground; g.fillRect(0, 0, w, h);
    g.fillStyle = ink; g.fillRect(0, h * 0.03, w, h * 0.012); g.fillRect(0, h * 0.95, w, h * 0.012);
    crest(g, w / 2, w * 0.7, w * 0.3, ink);
    g.font = `700 ${w * 0.62}px "Hiragino Mincho ProN", "Yu Mincho", serif`; g.textAlign = 'center';
    ['黒', '鉄', '之', '陣'].forEach((c, i) => g.fillText(c, w / 2, h * (0.4 + i * 0.145)));
  }));
  for (let i = 0; i < 9; i++) {
    const a = -1.75 + i / 8 * 3.5, x = ARENA.x + Math.sin(a) * (r + 1.1), z = ARENA.z + Math.cos(a) * (r + 1.1), y = height(x, z);
    const f = cloth(0.95, 4.4, faces[i % 2], 0.07);
    f.material.emissiveMap = f.material.map; f.material.emissive = new THREE.Color('#ff9a5a'); f.material.emissiveIntensity = 0.55;   // sun through cloth
    f.geometry.translate(0.5, 0, 0);
    f.position.set(x, y + 3.2, z); f.userData.yaw = a + Math.PI - 0.5; scene.add(f); flags.push(f);
    wood.add(new THREE.CylinderGeometry(0.035, 0.06, 5.7, 8), '#5a4330', { at: V(x, y - 0.1, z) });
    occluders.push([x, z, 0.6]);
  }
  const built = wood.build(), root = built.isObject3D ? built : new THREE.Mesh(built, forgeMaterial());
  root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  scene.add(root);
  return (t) => {
    flags.forEach((f, i) => { f.rotation.y = f.userData.yaw + Math.sin(t * 1.3 + i * 1.7) * 0.2; });
    strips.forEach((s, i) => { s.rotation.x = Math.sin(t * 2.1 + i * 0.9) * 0.25; });
  };
}
