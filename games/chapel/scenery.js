import * as THREE from 'three';
import { Forge } from '../../engine/forge.js';
import { sheet, tube } from '../../engine/kit.js';
import { R, rough, wall, tiles } from './masonry.js';
import { height } from './terrain.js';
import { fbm2 } from './noise.js';
import { VIEWS, at, onGround } from './kit.js';
import { bush, twigs, cypress } from './flora.js';

/** A lumpy boulder of pale limestone. */
export function boulder(F, x, y, z, sx, sy, sz, color = '#d6d0c0') {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, o = R() * 50;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i), c = p.getZ(i);
    const k = 0.55 + 0.65 * fbm2(a * 1.9 + o + c, b * 1.9 - c * 0.8) + 0.45 * fbm2(a * 4.5 - o, (b + c) * 4.5);
    p.setXYZ(i, a * k, b * k, c * k);
  }
  g.computeVertexNormals();
  F.add(g, color, { at: [x, y, z], scale: [sx, sy, sz], rot: [R.range(-0.15, 0.15), R() * 6, R.range(-0.15, 0.15)], mat: 'rock', tile: 2.5 });
}

/** The land: a height field coloured as dry limestone ground, with a path. */
export function terrain() {
  const g = new THREE.PlaneGeometry(520, 520, 520, 520).rotateX(-Math.PI / 2), p = g.attributes.position;
  const col = new Float32Array(p.count * 3), c = new THREE.Color();
  const dirt = new THREE.Color('#806c52'), pale = new THREE.Color('#a2957f'), grass = new THREE.Color('#6b5b37'), scrub = new THREE.Color('#4f5230'), path = new THREE.Color('#98805f');
  // the track that leads from the distant viewpoint to the porch
  const d = VIEWS.distant, way = [onGround(d, 1150, 1190, height) || [-66, 0, 30], onGround(d, 1000, 900, height) || [-45, 0, 22], onGround(d, 900, 760, height) || [-25, 0, 12], [-9, 0, 5], [-4, 0, 1]];
  const near = (x, z) => {
    let m = 1e9;
    for (let i = 1; i < way.length; i++) {
      const [ax, , az] = way[i - 1], [bx, , bz] = way[i], dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return m;
  };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, height(x, z));
    c.copy(dirt).lerp(pale, THREE.MathUtils.smoothstep(fbm2(x * 0.31, z * 0.31), 0.42, 0.62));
    c.lerp(grass, THREE.MathUtils.smoothstep(fbm2(x * 0.13 + 40, z * 0.13), 0.45, 0.65) * 0.8);
    c.lerp(scrub, THREE.MathUtils.smoothstep(fbm2(x * 0.07 - 9, z * 0.07 + 5), 0.55, 0.7) * THREE.MathUtils.smoothstep(Math.hypot(x, z), 14, 40));
    c.lerp(path, 1 - THREE.MathUtils.smoothstep(near(x, z) + (fbm2(x, z) - 0.5) * 1.5, 0.9, 2.0));
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Stones, dry tufts and the white rock in the foreground. */
export function litter(F, L) {
  const scatter = (n, rad, fn, cx = -3, cz = 8) => {
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, r = Math.sqrt(R()) * rad, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (x > -8 && x < 0 && z < 0.4 && z > -17) continue;
      fn(x, z);
    }
  };
  const g = new THREE.DodecahedronGeometry(1, 0);
  scatter(2600, 26, (x, z) => { const s = R.range(0.02, 0.09) * (R() < 0.03 ? 2.4 : 1); F.add(g, R.pick(['#d8d2c2', '#c3b8a2', '#ada08a', '#e2ddcf']), { at: [x, height(x, z) + s * 0.2, z], rot: [R() * 3, R() * 3, R() * 3], scale: [s, s * 0.55, s * 0.8], mat: 'rock' }); });
  // loose gravel close to the two nearer viewpoints
  scatter(5200, 9, (x, z) => { const s = R.range(0.012, 0.05); F.add(g, R.pick(['#d8d2c2', '#c3b8a2', '#9a8d77', '#e8e3d6']), { at: [x, height(x, z) + s * 0.15, z], rot: [R() * 3, R() * 3, R() * 3], scale: [s, s * 0.55, s * 0.8], mat: 'rock' }); }, -2, 8);
  const blade = new THREE.ConeGeometry(0.5, 1, 3, 1, true).translate(0, 0.5, 0);
  const tuft = (x, z, k = 1) => {
    const y = height(x, z), c = R.pick(['#b09a62', '#9c8450', '#8a7c48', '#6f6c3c', '#bda874']);
    for (let i = 0; i < 14; i++) L.add(blade, c, { at: [x + R.range(-0.14, 0.14) * k, y - 0.02, z + R.range(-0.14, 0.14) * k], rot: [R.range(-0.9, 0.9), 0, R.range(-0.9, 0.9)], scale: [0.012 * k, R.range(0.07, 0.22) * k, 0.012 * k] });
  };
  scatter(3200, 24, (x, z) => { if (fbm2(x * 0.4 + 3, z * 0.4) > 0.47) tuft(x, z, R.range(0.6, 1.4)); });
  scatter(1500, 60, (x, z) => tuft(x, z, R.range(0.6, 1.3)), -30, 14);
  // flattened dry grass in patches: what keeps the bare ground from reading as sand
  scatter(9000, 26, (x, z) => {
    if (fbm2(x * 0.7 + 11, z * 0.7) < 0.44) return;
    const y = height(x, z), c = R.pick(['#a88f5c', '#8f7747', '#bfa873', '#77693c']);
    for (let j = 0; j < 9; j++) L.add(blade, c, { at: [x + R.range(-0.22, 0.22), y - 0.005, z + R.range(-0.22, 0.22)], rot: [R.range(-1.35, 1.35), 0, R.range(-1.35, 1.35)], scale: [0.012, R.range(0.06, 0.16), 0.012] });
  }, 0, 12);
  // small broken stones round the outcrop
  for (let i = 0; i < 90; i++) { const x = -6 + R.range(-2.6, 2.2), z = 4 + R.range(-1.8, 2), s = R.range(0.07, 0.26); boulder(F, x, height(x, z) + s * 0.2, z, s, s * 0.6, s * 0.8, R.pick(['#d6d0c0', '#bcb29e'])); }
  // tufts along the foot of the walls
  for (let x = -8; x < 12; x += 0.25) if (x > 0 || x < -7.6) tuft(x, (x > 0 ? -4.7 : 0.3) + R() * 0.3, 1.2);
  // the outcrop bottom left of the front view
  for (const [x, z, sx, sy, sz] of [[-6.2, 4.2, 1.5, 0.7, 1.1], [-5.0, 5.0, 0.9, 0.45, 0.8], [-7.6, 3.4, 1.1, 0.55, 0.9], [-5.4, 3.0, 0.6, 0.35, 0.5]]) boulder(F, x, height(x, z) + sy * 0.15, z, sx, sy, sz);
  // the ledge of white rock at the left of the porch view
  for (let px = 0; px < 700; px += 95) {
    const q = onGround(VIEWS.porch, px, 1345 - px * 0.08 + R.range(-20, 20), height);
    if (q) boulder(F, q[0], q[1], q[2], R.range(0.5, 0.9), R.range(0.18, 0.34), R.range(0.4, 0.7), '#e0dbcd');
  }
}

/** What only the distant photograph shows: the stump of a tower, its wall, scrub and a staked sapling. */
export function far(F, L) {
  const v = VIEWS.distant, yaw = -v.yaw;
  const post = (px0, px1, pyTop, d, depth, color) => {
    const top = at(v, (px0 + px1) / 2, pyTop, d), w = (px1 - px0) * d / v.f, y0 = height(top[0], top[2]) - 1;
    wall(F, { outline: [[-w / 2, y0], [w / 2, y0], [w / 2, top[1]], [-w / 2, top[1]]], origin: [top[0] + Math.sin(yaw) * depth / 2, 0, top[2] + Math.cos(yaw) * depth / 2], rot: yaw, thick: depth, course: 0.45 });
    F.add(rough(w * 1.05, 0.3, depth * 1.1, 0.12), color, { at: [top[0], top[1], top[2]], rot: [0, yaw, 0], mat: 'stone' });
  };
  post(1115, 1205, 482, 115, 3.6, '#cfc4aa');
  post(1228, 1400, 535, 118, 1.0, '#c2b69c');
  const scrub = (px0, px1, py0, py1, d, colors, n) => {
    for (let i = 0; i < n; i++) {
      const c = at(v, R.range(px0, px1), R.range(py0, py1), d + R.range(-5, 5)), r = R.range(0.6, 1.5) * d / 55;
      const y = height(c[0], c[2]), ry = Math.max(r * 0.8, (c[1] - y) / 2);
      bush(L, c[0], y + ry * 0.8, c[2], r, ry, r, colors, 260, 0.14 * d / 50);
    }
  };
  const dark = ['#2c3b1c', '#3c4f25', '#4b5c2d', '#25331a'], grey = ['#6b7548', '#848c5c', '#566238', '#9a9e70'];
  scrub(20, 370, 520, 600, 72, dark, 26);
  scrub(1400, 1590, 500, 560, 90, dark, 14);
  scrub(740, 950, 590, 640, 62, grey, 8);
  scrub(1030, 1260, 640, 720, 50, grey, 9);
  scrub(1530, 1600, 730, 830, 38, grey, 4);
  scrub(300, 560, 640, 690, 66, grey, 7);
  // scrub over the hills all round, kept away from the other two views
  for (let i = 0; i < 700; i++) {
    const a = R() * Math.PI * 2, r = R.range(32, 190), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if ((z > 0 && z < 55 && Math.abs(x) < 26) || r < 46 || (x < 0 && x > -80 && z > 5 && z < 45)) continue;
    const s = R.range(0.5, 1.6);
    bush(L, x, height(x, z) + s * 0.6, z, s, s * 0.8, s, R() < 0.5 ? dark : grey, 120, 0.3);
  }
  // the rough ground in front of the distant viewpoint: stubble and grit
  const grit = new THREE.DodecahedronGeometry(1, 0), blade = new THREE.ConeGeometry(0.5, 1, 3, 1, true).translate(0, 0.5, 0);
  for (let i = 0; i < 11000; i++) {
    const q = onGround(v, R.range(-100, 1700), 640 + 620 * R() ** 1.3, height), [x, y, z] = q;
    if (i % 2) { const s = R.range(0.012, 0.04) * (R() < 0.02 ? 3 : 1); F.add(grit, R.pick(['#aaa290', '#968d7b', '#847a6a', '#c0b9a8']), { at: [x, y + s * 0.15, z], rot: [R() * 3, R() * 3, R() * 3], scale: [s, s * 0.5, s * 0.8], mat: 'rock' }); }
    else if (fbm2(x * 0.5 + 9, z * 0.5) > 0.42) { const c = R.pick(['#8a7246', '#6f5c38', '#a48d5c', '#5f5a34']); for (let j = 0; j < 6; j++) L.add(blade, c, { at: [x + R.range(-0.1, 0.1), y - 0.01, z + R.range(-0.1, 0.1)], rot: [R.range(-1, 1), 0, R.range(-1, 1)], scale: [0.014, R.range(0.05, 0.16), 0.014] }); }
  }
  // the dark shrubs of that photograph: [pixel x, pixel y of the foot, width, height]
  for (const [px, py, pw, ph] of [[435, 705, 150, 150], [350, 640, 120, 90], [745, 575, 70, 55], [760, 620, 90, 45], [890, 630, 130, 70], [850, 655, 70, 40], [940, 670, 60, 40], [1055, 685, 110, 90], [1140, 600, 80, 100], [1200, 740, 130, 170], [1290, 640, 90, 90], [1340, 780, 90, 130], [1565, 865, 100, 160], [1530, 620, 140, 80], [60, 640, 200, 150], [200, 630, 220, 140], [320, 620, 130, 110], [30, 720, 150, 130]]) {
    const q = onGround(v, px, py, height), d = (q[0] - v.pos[0]) * Math.sin(v.yaw) - (q[2] - v.pos[2]) * Math.cos(v.yaw), rx = pw * d / v.f / 2, ry = ph * d / v.f / 2;
    const leaves = ['#27331c', '#35432a', '#46532f', '#56603c'];
    bush(L, q[0], q[1] + ry * 0.7, q[2], rx * 0.75, ry * 0.8, rx * 0.6, leaves, 1100, 0.1 * d / 40);
    // ragged outline: smaller clumps standing out of the main mass
    for (let j = 0; j < 5; j++) bush(L, q[0] + R.range(-0.75, 0.75) * rx, q[1] + ry * R.range(0.5, 1.6), q[2] + R.range(-0.5, 0.5) * rx, rx * 0.35, ry * 0.4, rx * 0.35, leaves, 260, 0.09 * d / 40);
  }
  // tall straw clumps beside the track
  for (const [px, py] of [[370, 760], [400, 740], [1265, 830], [1300, 815], [1390, 820], [1490, 780], [1060, 720], [340, 1050], [1430, 840], [670, 590]]) {
    const [x, y, z] = onGround(v, px, py, height);
    for (let j = 0; j < 260; j++) L.add(blade, R.pick(['#c2ab74', '#d3bd85', '#a8925e']), { at: [x + R.range(-0.45, 0.45), y - 0.02, z + R.range(-0.45, 0.45)], rot: [R.range(-0.5, 0.5), 0, R.range(-0.5, 0.5)], scale: [0.018, R.range(0.2, 0.6), 0.018] });
  }
  // the pointed evergreens at the right edge and behind the tower: [pixel x, pixel y of the tip, width, distance]
  for (const [px, py, pw, d] of [[1465, 410, 90, 100], [1515, 425, 100, 104], [1425, 480, 80, 96], [1555, 500, 90, 98], [1250, 478, 50, 128], [1212, 495, 36, 130], [1040, 528, 40, 120], [1070, 540, 40, 122], [925, 495, 40, 92]]) {
    const p = at(v, px, py, d);
    cypress(F, L, [p[0], p[2]], pw * d / v.f / 2, p[1], { density: 0.45, base: 0.2 });
  }
  // the staked sapling and the bush at its foot
  const foot = onGround(v, 125, 1040, height), sd = (foot[0] - v.pos[0]) * Math.sin(v.yaw) - (foot[2] - v.pos[2]) * Math.cos(v.yaw), sp = (px, py, dd = 0) => at(v, px, py, sd + dd);
  const k = sd / v.f, trunk = [sp(125, 1000), sp(130, 800), sp(120, 600), sp(128, 430), sp(140, 290)];
  tube(F, trunk, 7 * k, '#8b7b66', { seg: 20, sides: 6, taper: 0.3, mat: 'bark' });
  tube(F, [sp(165, 1000, 0.1), sp(160, 640, 0.1)], 9 * k, '#a58a63', { seg: 4, sides: 6, mat: 'wood' });
  for (const [px, py, qx, qy] of [[122, 620, 20, 470], [126, 560, 260, 420], [128, 470, 30, 360], [130, 430, 240, 300], [124, 700, 330, 560], [126, 760, 10, 640], [135, 360, 90, 250], [126, 520, 400, 500]]) {
    const a = sp(px, py), b = sp(qx, qy, R.range(-0.4, 0.4)), dir = b.map((c, i) => c - a[i]);
    twigs(F, a, dir, Math.hypot(...dir) * 0.65, 3.5 * k, 2, '#8b7b66');
  }
  for (const [px, py, r] of [[80, 960, 0.45], [200, 1000, 0.4], [30, 1080, 0.5], [270, 1060, 0.3]]) bush(L, ...sp(px, py), r, r * 0.8, r, ['#56632f', '#6f7b3c', '#414f25', '#8a8d4e'], 420, 0.05);
}
