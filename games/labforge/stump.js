// Tree stump with buttress roots: a smooth-union distance field meshed with surface nets.
import { THREE, fbm, noise, rand, V, clamp01, smooth, grid, paint, grainNormal, Bag, paintMaterial } from './lib.js';

const TOP = 0.55, H = 0.0135, K = 0.05;
const C = (h) => new THREE.Color(h);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// [angle(deg), length from centre, base radius, fork side]
const ROOTS = [[8, 1.55, 0.15, 1], [52, 1.05, 0.11, 0], [95, 1.35, 0.14, -1], [140, 1.6, 0.13, 1], [188, 1.15, 0.15, 0], [228, 1.5, 0.12, -1], [279, 1.25, 0.15, 1], [325, 1.45, 0.13, -1], [30, 1.3, 0.07, 1], [73, 1.5, 0.075, -1], [164, 1.3, 0.075, 1], [208, 1.55, 0.07, -1], [253, 1.45, 0.08, 1], [303, 1.2, 0.07, -1]];

function makeSegments() {
  const r = rand(91), segs = [];
  const chain = (ctrl, id) => {
    const curve = new THREE.CatmullRomCurve3(ctrl.map((c) => V(c[0], c[1], c[2])));
    const N = 18; let s = 0, prev = curve.getPoint(0), pr = ctrl[0][3];
    for (let i = 1; i <= N; i++) {
      const t = i / N, p = curve.getPoint(t), f = t * (ctrl.length - 1), k = Math.min(ctrl.length - 2, Math.floor(f));
      const rr = ctrl[k][3] + (ctrl[k + 1][3] - ctrl[k][3]) * (f - k), len = p.distanceTo(prev);
      segs.push({ a: prev, b: p, ra: pr, rb: rr, s, len, id });
      s += len; prev = p; pr = rr;
    }
  };
  ROOTS.forEach(([deg, L, R, fork], i) => {
    const a = deg * Math.PI / 180;
    const at = (d, off, y, rad) => [Math.cos(a) * d - Math.sin(a) * off, y, Math.sin(a) * d + Math.cos(a) * off, rad];
    const w = () => (r() - 0.5) * 0.3, w1 = w() * 0.6, w2 = w(), w3 = w() * 1.3;
    const pts = [at(0.33, 0, 0.42, R * 0.7), at(0.58, w1 * 0.3, 0.23, R * 0.92), at(0.55 + (L - 0.55) * 0.33, w2, 0.07 + r() * 0.035, R * 0.56),
      at(0.55 + (L - 0.55) * 0.66, w3, 0.03 + r() * 0.035, R * 0.3), at(L * 1.05, w3 + w(), -0.03, 0.008)];
    chain(pts, i);
    if (fork) {
      const q = pts[2];
      chain([[q[0], q[1], q[2], R * 0.5], at(0.55 + (L - 0.55) * 0.6, w2 + fork * 0.24, 0.035, R * 0.22), at(L * 0.95, w2 + fork * 0.45 + w() * 0.5, -0.025, 0.007)], i + 20);
    }
    const q = pts[3];
    chain([[q[0], q[1], q[2], R * 0.22], at(L * 0.93, w3 - (fork || 1) * 0.2, -0.022, 0.006)], i + 40);
  });
  return segs;
}

// Lobed trunk radius at angle t and height y.
function trunkR(t, y) {
  const h = clamp01(y / TOP);
  let r = 0.452 + 0.035 * Math.sin(3 * t + 1) + 0.03 * Math.sin(5 * t + 2.4) + 0.045 * fbm(Math.cos(t) * 2.5, Math.sin(t) * 2.5, 3.1) + 0.03 * Math.cos(t - 0.3);
  r += 0.035 * (1 - h) * (1 - h) - 0.035 * (1 - h);
  for (const [deg, , R] of ROOTS) {
    const d = wrapA(t - deg * Math.PI / 180) / (R > 0.1 ? 0.17 : 0.11);
    if (d > -2.5 && d < 2.5) r += R * (0.52 + 0.9 * Math.pow(1 - h, 1.7)) * Math.exp(-d * d);
  }
  // narrow vertical clefts and flutes between the buttresses
  const cl = 1 - Math.min(1, Math.abs(fbm(t * 3.1, y * 1.3, 9.3, 2)) * 3.5);
  return r - (0.05 - 0.032 * smooth(0.55, 1, h)) * cl * cl;
}

function segDist(g, x, y, z) {
  const ax = g.a.x, ay = g.a.y, az = g.a.z, bx = g.b.x - ax, by = g.b.y - ay, bz = g.b.z - az;
  const l2 = bx * bx + by * by + bz * bz, t = clamp01(((x - ax) * bx + (y - ay) * by + (z - az) * bz) / l2);
  const dx = x - ax - bx * t, dy = y - ay - by * t, dz = z - az - bz * t;
  // roots are taller than they are wide
  return { d: Math.sqrt(dx * dx + dy * dy * 0.62 + dz * dz) - (g.ra + (g.rb - g.ra) * t), t };
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

function meshField(segs) {
  const x0 = -1.72, y0 = -0.05, z0 = -1.72;
  const nx = Math.ceil(3.44 / H) + 1, ny = Math.ceil((TOP + 0.03 - y0) / H) + 1, nz = nx;
  const F = new Float32Array(nx * ny * nz).fill(1);
  const CELL = 0.16, nb = Math.ceil(3.44 / CELL) + 1, buckets = [];
  for (let bz = 0; bz < nb; bz++) for (let bx = 0; bx < nb; bx++) {
    const cx = x0 + (bx + 0.5) * CELL, cz = z0 + (bz + 0.5) * CELL;
    buckets.push(segs.filter((g) => segDist({ a: V(g.a.x, 0, g.a.z), b: V(g.b.x + 1e-6, 0, g.b.z), ra: g.ra, rb: g.rb }, cx, 0, cz).d < CELL * 0.71 + K + 0.03));
  }
  const TR = 720, TY = 40, table = new Float32Array(TR * (TY + 1));
  for (let j = 0; j <= TY; j++) for (let i = 0; i < TR; i++) table[j * TR + i] = trunkR(i / TR * Math.PI * 2, j / TY * TOP);
  const id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * H, z = z0 + k * H, rad = Math.hypot(x, z), th = Math.atan2(z, x);
    const ti = Math.floor(((th / (Math.PI * 2) + 1) % 1) * TR) % TR;
    const list = buckets[Math.floor((k * H) / CELL) * nb + Math.floor((i * H) / CELL)];
    for (let j = 0; j < ny; j++) {
      const y = y0 + j * H;
      let d = 1;
      if (rad < 1.05) d = (rad - table[Math.round(clamp01(y / TOP) * TY) * TR + ti]) * 0.8;
      for (const g of list) d = smin(d, segDist(g, x, y, z).d, K);
      F[id(i, j, k)] = Math.max(d, y - TOP);
    }
  }
  // surface nets
  const vert = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0;
    for (let c = 0; c < 8; c++) { v[c] = F[id(i + corner[c][0], j + corner[c][1], k + corner[c][2])]; if (v[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) if ((v[a] < 0) !== (v[b] < 0)) {
      const t = v[a] / (v[a] - v[b]);
      sx += corner[a][0] + (corner[b][0] - corner[a][0]) * t; sy += corner[a][1] + (corner[b][1] - corner[a][1]) * t; sz += corner[a][2] + (corner[b][2] - corner[a][2]) * t; n++;
    }
    vert[id(i, j, k)] = pos.length / 3;
    pos.push(x0 + (i + sx / n) * H, y0 + (j + sy / n) * H, z0 + (k + sz / n) * H);
  }
  const step = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = F[id(i, j, k)] < 0;
    for (let ax = 0; ax < 3; ax++) {
      if (a === (F[id(i + step[ax][0], j + step[ax][1], k + step[ax][2])] < 0)) continue;
      const u = step[(ax + 1) % 3], w = step[(ax + 2) % 3];
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t]) => vert[id(i - u[0] * (1 - s) - w[0] * (1 - t), j - u[1] * (1 - s) - w[1] * (1 - t), k - u[2] * (1 - s) - w[2] * (1 - t))]);
      // drop the flat top: the cut face is its own mesh
      if (q.every((n) => pos[n * 3 + 1] > TOP - 0.004)) continue;
      if (a) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  g.userData.field = (x, y, z) => { const i = Math.round((x - x0) / H), j = Math.round((y - y0) / H), k = Math.round((z - z0) / H); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 1 : F[id(i, j, k)]; };
  return g;
}

// Furrows pushed along the normal, running down the trunk and along each root.
function bark(g, segs) {
  const p = g.attributes.position, n = g.attributes.normal, depth = new Float32Array(p.count);
  const a = V(), m = V();
  const ridge = (u, s) => 1 - Math.min(1, Math.abs(fbm(u, s, 7.7, 3)) * 3.2);
  const disp = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i);
    const rad = Math.hypot(a.x, a.z), th = Math.atan2(a.z, a.x);
    let best = 9, seg = null, bt = 0;
    for (const s of segs) { const r = segDist(s, a.x, a.y, a.z); if (r.d < best) { best = r.d; seg = s; bt = r.t; } }
    const wob = fbm(a.x * 6, a.y * 6, a.z * 6) * 0.9;
    const trunk = ridge(th * 9 + wob, a.y * 2.2);
    const ex = seg.b.x - seg.a.x, ez = seg.b.z - seg.a.z, el = Math.hypot(ex, ez) || 1;
    const lat = ((a.x - seg.a.x) * -ez + (a.z - seg.a.z) * ex) / el;
    const root = ridge(lat * 17 + wob + seg.id * 7.3, (seg.s + bt * seg.len) * 2.6);
    const w = smooth(0.52, 0.72, rad);
    const groove = trunk + (root - trunk) * w;
    const fade = smooth(TOP - 0.005, TOP - 0.05, a.y);
    depth[i] = groove;
    disp[i] = (-0.024 * groove * (1 - w * 0.6) + 0.02 * fbm(a.x * 9, a.y * 9, a.z * 9)) * (0.35 + 0.65 * fade) * (best < 0.3 ? 1 : 0.5);
  }
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i); m.fromBufferAttribute(n, i);
    const fade = smooth(TOP - 0.002, TOP - 0.025, a.y);
    a.addScaledVector(m, disp[i] * fade);
    p.setXYZ(i, a.x, Math.min(a.y, TOP), a.z);
  }
  g.computeVertexNormals();
  return depth;
}

function barkColour(g, depth) {
  const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3);
  const a = V(), base = C('#747068'), pale = C('#8f8b81'), dark = C('#3b352d'), moss = C('#5d6a27'), dirt = C('#57442f'), brown = C('#665d50'), c = C('#000000');
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i);
    c.copy(base).lerp(brown, smooth(0, 0.35, fbm(a.x * 3, a.y * 3, a.z * 3)));
    c.lerp(pale, smooth(0.0, 0.32, fbm(a.x * 7 + 9, a.y * 5, a.z * 7)) * 0.5);
    c.lerp(dark, smooth(0.5, 1.0, depth[i]) * 0.65);
    const side = smooth(0.35, -0.5, a.x * 0.8 + a.z * 0.2);
    c.lerp(moss, smooth(0.04, 0.22, fbm(a.x * 3.5, a.y * 4, a.z * 3.5 + 4)) * (0.25 + 0.75 * side) * (0.75 + 0.25 * noise(a.x * 60, a.y * 60, a.z * 60)));
    c.lerp(dirt, smooth(0.075, 0.0, a.y + 0.035 * fbm(a.x * 8, 1, a.z * 8)));
    c.multiplyScalar(0.95 + 0.22 * noise(a.x * 55, a.y * 45, a.z * 55) + 0.06 * n.getY(i));
    const open = (e) => clamp01(g.userData.field(a.x + n.getX(i) * e, a.y + n.getY(i) * e, a.z + n.getZ(i) * e) / (e * 0.7));
    c.multiplyScalar(0.42 + 0.58 * (0.5 * open(0.04) + 0.5 * open(0.11)));
    c.multiplyScalar(1 + 0.16 * noise(a.x * 110, a.y * 110, a.z * 110));
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

// ---- cut face ----
const E = 0.68, PITH = [0.07, -0.05];
function cutTexture() {
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  const TR = 1440, table = Array.from({ length: TR }, (_, i) => trunkR(i / TR * Math.PI * 2, TOP));
  const R = (t) => table[Math.floor(((t / (Math.PI * 2) + 1) % 1) * TR) % TR];
  const sap = C('#bab2a3'), mid = C('#c4b9a4'), heart = C('#b59c7c'), late = C('#77593c'), rim = C('#3a2f26'), grey = C('#aaa598'), crack = C('#2e2116'), c = C('#000000');
  const ro = rand(5), cracks = Array.from({ length: 13 }, (_, i) => ({ a: i / 13 * Math.PI * 2 + (ro() - 0.5) * 0.4, len: i % 4 === 0 ? 0.75 + ro() * 0.25 : 0.15 + ro() * 0.4, w: i % 4 === 0 ? 0.007 : 0.003, from: i % 3 === 1 ? 0.45 : 0 }));
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const x = -E + px / S * 2 * E, z = -E + py / S * 2 * E;
    const rad = Math.hypot(x, z), th = Math.atan2(z, x), edge = R(th);
    const dx = x - PITH[0], dz = z - PITH[1], pr = Math.hypot(dx, dz), pa = Math.atan2(dz, dx);
    const q = clamp01(rad / edge);
    const ringR = pr * (1 - q * q) + (rad / edge) * 0.52 * q * q + 0.014 * fbm(x * 7, z * 7, 1.5) + 0.004 * noise(x * 30, z * 30, 2);
    const phase = ringR * 52 + 2.2 * fbm(ringR * 14, 0.3, 0.7);
    const line = Math.pow(0.5 + 0.5 * Math.sin(phase * Math.PI * 2), 5);
    c.copy(heart).lerp(mid, smooth(0.13, 0.25, ringR)).lerp(sap, smooth(0.34, 0.46, ringR));
    c.lerp(late, line * (0.45 + 0.3 * noise(ringR * 40, 3, 0)));
    c.lerp(late, smooth(0.012, 0, Math.abs(ringR - 0.19)) * 0.5 + smooth(0.014, 0, Math.abs(ringR - 0.37)) * 0.55);
    // weathering: greyed patches, stains, saw marks
    c.lerp(grey, smooth(-0.05, 0.4, fbm(x * 4 + 2, z * 4, 5)) * 0.65);
    c.lerp(late, smooth(0.12, 0.45, fbm(x * 9, z * 9, 11)) * 0.35);
    c.multiplyScalar(1 + 0.045 * Math.sin((x * 0.9 + z * 0.45) * 260 + 3 * noise(x * 5, z * 5, 0)) + 0.13 * noise(x * 120, z * 120, 4));
    for (const k of cracks) {
      const s = clamp01((ringR / 0.52 - k.from) / (k.len));
      if (ringR / 0.52 < k.from || s >= 1) continue;
      const off = Math.abs(wrapA(pa - k.a + 0.09 * fbm(pr * 14, k.a * 3, 2))) * pr;
      const w = k.w * Math.sin(Math.PI * clamp01(s * 0.85 + 0.1)) + 0.0006;
      c.lerp(crack, smooth(w, w * 0.3, off) * 0.9);
    }
    c.lerp(crack, smooth(0.028, 0.004, pr) * 0.6);
    const inR = edge - rad + 0.006 * noise(th * 25, 1, 1);
    c.lerp(late, smooth(0.075, 0.035, inR) * 0.45);
    c.lerp(rim, smooth(0.034, 0.024, inR));
    const i = (py * S + px) * 4, hex = c.getHex();
    d[i] = hex >> 16; d[i + 1] = (hex >> 8) & 255; d[i + 2] = hex & 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function cutFace() {
  const geo = grid(220, 36, (u, v) => {
    const t = u * Math.PI * 2, r = (trunkR(t, TOP) - 0.004) * v;
    const x = Math.cos(t) * r, z = Math.sin(t) * r;
    return V(x, TOP + 0.0015 + 0.006 * fbm(x * 5, z * 5, 0) * (1 - v * v), z);
  });
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + E) / (2 * E); uv[i * 2 + 1] = 1 - (p.getZ(i) + E) / (2 * E); }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: cutTexture(), roughness: 0.85, normalMap: grainNormal(256, 48, 1.4), normalScale: new THREE.Vector2(0.4, 0.4) }));
}

// ---- trodden soil, fading into the stage ground ----
function soil() {
  const R = (t) => 1.55 + 0.3 * fbm(Math.cos(t) * 2, Math.sin(t) * 2, 4.4);
  const g = grid(200, 70, (u, v) => { const t = u * Math.PI * 2, r = R(t) * v; return V(Math.cos(t) * r, 0.003 + 0.012 * (1 - v) * (0.6 + noise(Math.cos(t) * r * 9, Math.sin(t) * r * 9, 0)), Math.sin(t) * r); });
  // flip if the grid winding came out facing down
  const idx = g.index.array, ny = g.attributes.normal; let sum = 0;
  for (let i = 0; i < ny.count; i++) sum += ny.getY(i);
  if (sum < 0) { for (let i = 0; i < idx.length; i += 3) { const s = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = s; } g.computeVertexNormals(); }
  const dark = C('#4a3f33'), lite = C('#6b5d49'), ground = C('#8d8a83');
  paint(g, (p) => {
    const t = Math.atan2(p.z, p.x), q = Math.hypot(p.x, p.z) / R(t);
    const c = dark.clone().lerp(lite, smooth(-0.3, 0.4, fbm(p.x * 7, p.z * 7, 1))).multiplyScalar(1 + 0.35 * noise(p.x * 40, p.z * 40, 2));
    return c.lerp(ground, smooth(0.72, 1.0, q + 0.3 * fbm(p.x * 4, p.z * 4, 8)));
  });
  return new THREE.Mesh(g, paintMaterial({ roughness: 1 }));
}

// ---- leaves, wood chips, grass tufts ----
function litter() {
  const r = rand(17), bag = new Bag(0.2);
  const leaf = grid(8, 3, (u, v) => { const a = u * Math.PI * 2, k = v; return V(Math.cos(a) * k, 0.22 * k * k + 0.12 * Math.abs(Math.sin(a)) * k, Math.sin(a) * k * 0.55); });
  const cols = ['#6f5b40', '#54422f', '#8b7a58', '#453a2c', '#756247'];
  for (let i = 0; i < 2600; i++) {
    const a = r() * Math.PI * 2, d = 0.45 + Math.pow(r(), 1.25) * 1.3 * (1 + 0.25 * noise(Math.cos(a) * 3, Math.sin(a) * 3, 0)), s = 0.018 + r() * 0.028;
    bag.add(leaf, cols[Math.floor(r() * 5)], { at: [Math.cos(a) * d, 0.004 + r() * 0.012, Math.sin(a) * d], rot: [(r() - 0.5) * 0.5, r() * 6.3, (r() - 0.5) * 0.5], scale: [s, s, s] });
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 90; i++) {
    const a = r() * Math.PI * 2, d = 0.6 + r() * 0.8;
    bag.add(box, r() < 0.5 ? '#c4aa80' : '#8d7454', { at: [Math.cos(a) * d, 0.01, Math.sin(a) * d], rot: [(r() - 0.5) * 0.4, r() * 6.3, (r() - 0.5) * 0.4], scale: [0.02 + r() * 0.05, 0.006 + r() * 0.01, 0.01 + r() * 0.02] });
  }
  for (let i = 0; i < 140; i++) {
    const a = r() * Math.PI * 2, d = 0.55 + r() * 0.95;
    bag.add(box, r() < 0.5 ? '#4a3b2b' : '#6e5c45', { at: [Math.cos(a) * d, 0.016, Math.sin(a) * d], rot: [0, r() * 6.3, (r() - 0.5) * 0.15], scale: [0.06 + r() * 0.14, 0.006, 0.006] });
  }
  const blade = new THREE.ConeGeometry(1, 1, 3); blade.translate(0, 0.5, 0);
  for (let t = 0; t < 26; t++) {
    const a = r() * Math.PI * 2, d = 0.75 + r() * 0.9, cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    for (let i = 0; i < 16; i++) bag.add(blade, r() < 0.6 ? '#55702c' : '#8b8748', { at: [cx + (r() - 0.5) * 0.09, 0, cz + (r() - 0.5) * 0.09], rot: [(r() - 0.5) * 1.3, r() * 6.3, (r() - 0.5) * 1.3], scale: [0.004, 0.04 + r() * 0.08, 0.002] });
  }
  return bag.mesh(paintMaterial({ roughness: 0.9, side: THREE.DoubleSide }));
}

export function stump() {
  const segs = makeSegments(), geo = meshField(segs);
  barkColour(geo, bark(geo, segs));
  const bag = new Bag(0.35).add(geo, null);
  const group = new THREE.Group();
  group.add(bag.mesh(paintMaterial({ roughness: 0.92, normalMap: grainNormal(256, 34, 3.2, 2), bump: 0.85 })), cutFace(), soil(), litter());
  return group;
}
