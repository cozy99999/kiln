// T-34-85 turret with gun on a low ring stand. +z = muzzle, +x = commander's side.
import { THREE, V, noise, fbm, smooth, grid, lathe, grainNormal, Bag, paintMaterial } from './lib.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const Y0 = 0.25;
const half = [[0, 1.15], [0.34, 1.13], [0.55, 1.02], [0.82, 0.55], [1.02, 0.08], [1.05, -0.3], [0.99, -0.72], [0.84, -1.2], [0.66, -1.43], [0.3, -1.5], [0, -1.51]];
const outline = new THREE.CatmullRomCurve3([...half, ...half.slice(1, -1).reverse().map(([x, z]) => [-x, z])].map(([x, z]) => V(x, 0, z)), true, 'centripetal');
// height, width scale, front z, rear z
const levels = [[0, 0.83, 0.9, -0.95], [0.15, 0.9, 0.98, -1.1], [0.2, 1.05, 1.13, -1.44], [0.3, 1.08, 1.16, -1.52], [0.87, 0.86, 0.95, -1.39], [0.94, 0.81, 0.89, -1.33], [0.97, 0.73, 0.79, -1.25]];
const H = 0.97;
const at = (h) => {
  let i = 0; while (i < levels.length - 2 && h > levels[i + 1][0]) i++;
  const a = levels[i], b = levels[i + 1], k = (h - a[0]) / (b[0] - a[0]);
  return a.map((v, j) => v + (b[j] - v) * k);
};
const roofDrop = (h, z) => 0.07 * Math.max(0, z) * smooth(0.55, 0.9, h);
function S(u, h, off = 0) {
  const p = outline.getPointAt(((u % 1) + 1) % 1), [, w, f, r] = at(h);
  const z = p.z >= 0 ? p.z * f / 1.15 : p.z * -r / 1.48;
  const lift = 0.2 * smooth(-0.55, -1.35, z) * (1 - smooth(0, 0.5, h));
  const q = V(p.x * w, Y0 + h + lift - roofDrop(h, z), z);
  if (off) q.addScaledVector(N(u, h), off);
  return q;
}
function N(u, h) {
  const h0 = Math.max(0, h - 0.015), h1 = Math.min(H, h + 0.015);
  return S(u + 0.003, h).sub(S(u - 0.003, h)).cross(S(u, h1).sub(S(u, h0))).normalize();
}
const roofY = (x, z) => Y0 + H + 0.015 - 0.07 * Math.max(0, z);

export function turret() {
  const olive = new THREE.Color('#47553a'), c = new THREE.Color(), rust = new THREE.Color('#6b4426'), dust = new THREE.Color('#7d7657'), dark = new THREE.Color('#2a2f1f');
  const skin = (p, n) => {
    c.copy(olive).multiplyScalar(1 + 0.3 * fbm(p.x * 3.1, p.y * 3.1, p.z * 3.1, 4));
    c.lerp(dust, smooth(0.0, 0.55, fbm(p.x * 1.7 + 9, p.y * 2.5, p.z * 1.7, 4)) * 0.55);
    const streak = fbm(p.x * 16, p.y * 1.8, p.z * 16, 3);
    c.lerp(dark, smooth(0.0, 0.4, fbm(p.x * 9 + 21, p.y * 1.3, p.z * 9, 3)) * 0.6 * (1 - Math.abs(n.y)));
    c.lerp(dust, smooth(0.8, 1, n.y) * 0.3);
    c.lerp(rust, smooth(0.25, 0.6, streak) * 0.3 * (1 - Math.abs(n.y)));
    if (fbm(p.x * 13 + 4, p.y * 13, p.z * 13, 3) > 0.55) c.lerp(rust, 0.6);
    c.lerp(dark, smooth(0.45, 0.2, p.y) * 0.5);
    return c;
  };
  const bag = new Bag(0.7), black = new THREE.Color('#0d0f0a');
  const put = (g, o) => bag.add(g, skin, o);
  const tube = (pts, r, closed = false, seg = 40) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, 8, closed));
  const stud = (p, n, r = 0.022, h = 0.018) => bag.along(new THREE.CylinderGeometry(r * 0.8, r, h, 8), skin, p.toArray(), n.toArray());

  // ring stand and turret race
  put(lathe([[0.7, 0], [0.92, 0], [0.92, 0.07], [0.86, 0.09], [0.84, 0.19], [0.89, 0.2], [0.89, 0.25], [0.6, 0.255]], 72));
  for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2; stud(V(Math.cos(t) * 0.89, 0.07, Math.sin(t) * 0.89), V(0, 1, 0), 0.02, 0.02); }

  // cast shell: sides, roof, floor
  // cast parting ridge round the waist, and vertical casting seams
  const ridge = (u, h) => 0.028 * Math.exp(-(((h - 0.25) / 0.028) ** 2)) + 0.008 * [0.09, 0.45, 0.55, 0.91].reduce((s, k) => s + Math.exp(-(((u - k) / 0.004) ** 2)), 0);
  const cast = (u, v) => S(u, v * H).addScaledVector(N(u, v * H), ridge(u, v * H) + 0.005 * noise(u * 90, v * 14, 3));
  put(grid(360, 72, cast));
  put(grid(180, 8, (u, v) => { const e = S(u, H), k = 1 - v, x = e.x * k, z = -0.2 + (e.z + 0.2) * k; return V(x, e.y + (roofY(x, z) - e.y) * smooth(0, 0.25, v), z); }));
  put(grid(90, 1, (u, v) => { const e = S(u, 0); return V(e.x * v, Y0 + (e.y - Y0) * smooth(0.55, 1, v), e.z * v); }));

  // weld seam, handrails, lifting hooks, port plugs
  const loop = []; for (let i = 0; i < 90; i++) loop.push(S(i / 90, 0.25, 0.012).add(V(0, 0.006 * noise(i * 1.7, 0, 0), 0)));
  tube(loop, 0.013, true, 300);
  for (const s of [0, 1]) {
    const m = (u) => s ? 1 - u : u;
    for (const [u0, u1, h] of [[0.14, 0.2, 0.62], [0.36, 0.45, 0.62]]) {
      const pts = [S(m(u0), h, -0.01)];
      for (let i = 0; i <= 6; i++) pts.push(S(m(u0 + (u1 - u0) * (0.06 + 0.88 * i / 6)), h, 0.07));
      pts.push(S(m(u1), h, -0.01));
      tube(pts, 0.014, false, 50);
    }
    for (const u of [0.13, 0.4]) {
      const p = S(m(u), 0.82, 0.02), g = new THREE.TorusGeometry(0.055, 0.019, 8, 16, Math.PI);
      const n = N(m(u), 0.82);
      put(g, { at: p.toArray(), rot: [0, Math.atan2(n.x, n.z) + Math.PI / 2, 0] });
    }
    const pp = S(m(0.295), 0.4, 0.012), pn = N(m(0.295), 0.4);
    stud(pp, pn, 0.085, 0.05); stud(pp.clone().addScaledVector(pn, 0.04), pn, 0.045, 0.045);
  }
  for (let i = 0; i < 9; i++) { const u = 0.44 + i * 0.015; stud(S(u, 0.38, 0.005), N(u, 0.38)); }

  // mantlet and gun
  const gy = 0.76, el = 0.12;
  const drum = (R, W) => lathe([[0, -W], [R * 0.65, -W + 0.01], [R * 0.92, -W + 0.07], [R, -W + 0.18], [R, W - 0.18], [R * 0.92, W - 0.07], [R * 0.65, W - 0.01], [0, W]], 40, null, 0.03, 0.7);
  put(drum(0.32, 0.43), { at: [0, gy, 1.08], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.82] });
  for (const x of [-0.32, 0.32]) for (const y of [-0.18, 0.18]) stud(V(x, gy + y, 1.08 + Math.sqrt(1 - (y / 0.32) ** 2) * 0.26), V(0, y * 3, 1), 0.026, 0.026);
  bag.add(new THREE.CylinderGeometry(0.028, 0.028, 0.06, 10), black, { at: [0.3, gy + 0.03, 1.34], rot: [Math.PI / 2, 0, 0] });
  const L = 3.5;
  const gun = lathe([[0.22, -0.2], [0.27, -0.02], [0.275, 0.02], [0.262, 0.1], [0.19, 0.34], [0.152, 0.48], [0.134, 0.5], [0.122, 0.54], [0.112, 1.25], [0.1, 1.29], [0.094, 1.35], [0.076, L - 0.15], [0.092, L - 0.14], [0.092, L - 0.008], [0.085, L], [0.046, L], [0.043, L - 0.35], [0, L - 0.35]], 40, null, 0.05, 0.5);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - el, 0, 0)), muzzle = V(0, L, 0).applyQuaternion(q).add(V(0, gy, 1.34));
  bag.add(gun, (p, n) => (p.distanceTo(muzzle) < 0.36 && Math.hypot(p.x, p.y - muzzle.y + (muzzle.z - p.z) * el) < 0.056 ? black : skin(p, n)), { at: [0, gy, 1.34], quat: q });

  // commander's cupola
  const first = bag.parts.length;
  const cx = 0.43, cz = -0.52, cy = Y0 + H - 0.01;
  put(lathe([[0.39, 0], [0.39, 0.05], [0.355, 0.07], [0.35, 0.29], [0.375, 0.305], [0.365, 0.345], [0.29, 0.355], [0, 0.36]], 48), { at: [cx, cy, cz] });
  for (let i = 0; i < 6; i++) {
    const t = i / 6 * Math.PI * 2 + 0.5, s = Math.sin(t), k = Math.cos(t), ry = [0, t, 0];
    put(new RoundedBoxGeometry(0.17, 0.11, 0.05, 2, 0.012), { at: [cx + s * 0.352, cy + 0.2, cz + k * 0.352], rot: ry });
    bag.add(new THREE.BoxGeometry(0.12, 0.022, 0.012), black, { at: [cx + s * 0.378, cy + 0.202, cz + k * 0.378], rot: ry });
  }
  for (const s of [0, 1]) put(new THREE.CylinderGeometry(0.245, 0.255, 0.045, 24, 1, false, s * Math.PI + 0.02, Math.PI - 0.04), { at: [cx, cy + 0.375, cz + (s ? -0.008 : 0.008)], rot: [0, Math.PI / 2, 0] });
  for (const x of [-0.14, 0.14]) put(new THREE.CylinderGeometry(0.024, 0.024, 0.09, 10), { at: [cx + x, cy + 0.39, cz - 0.255], rot: [0, 0, Math.PI / 2] });
  put(new THREE.TorusGeometry(0.04, 0.01, 6, 12, Math.PI), { at: [cx, cy + 0.395, cz + 0.12] });

  for (const g of bag.parts.slice(first)) g.translate(-cx, -cy, -cz).scale(1.18, 1.02, 1.18).translate(cx, cy, cz);

  // loader's hatch, ventilators, periscopes, roof bolts
  put(lathe([[0.3, 0], [0.3, 0.04], [0.27, 0.045], [0.26, 0.085], [0.2, 0.105], [0, 0.11]], 40), { at: [-0.42, cy + 0.01, -0.38] });
  for (const x of [-0.52, -0.32]) put(new THREE.BoxGeometry(0.06, 0.05, 0.13), { at: [x, cy + 0.08, -0.65] });
  put(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 10), { at: [-0.42, cy + 0.085, -0.7], rot: [0, 0, Math.PI / 2] });
  for (const x of [-0.19, 0.19]) put(lathe([[0.15, 0], [0.15, 0.05], [0.13, 0.055], [0.125, 0.09], [0.08, 0.125], [0, 0.135]], 32), { at: [x, cy + 0.01, -1.04] });
  for (const x of [-0.42, 0.42]) {
    const z = 0.22, y = roofY(x, z);
    put(new THREE.CylinderGeometry(0.1, 0.12, 0.06, 16), { at: [x, y + 0.02, z] });
    put(new RoundedBoxGeometry(0.13, 0.09, 0.11, 2, 0.02), { at: [x, y + 0.085, z] });
    bag.add(new THREE.BoxGeometry(0.09, 0.028, 0.01), black, { at: [x, y + 0.095, z + 0.057] });
  }
  for (let i = 0; i < 11; i++) { const x = -0.5 + i * 0.1; stud(V(x, roofY(x, 0.55), 0.55), V(0, 1, 0), 0.018); }

  const group = new THREE.Group();
  group.add(bag.mesh(paintMaterial({ roughness: 0.55, metalness: 0.18, normalMap: grainNormal(256, 26, 1.6), bump: 0.4 })));
  group.add(numbers());
  return group;
}

// painted tactical number on both turret sides
function numbers() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = g.strokeStyle = '#d9d6c4'; g.font = 'bold 170px Arial Narrow, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 210px Arial Narrow, Arial'; g.fillText('184', 318, 134);
  g.lineWidth = 12; g.beginPath(); g.moveTo(70, 80); g.lineTo(125, 185); g.lineTo(18, 185); g.closePath(); g.stroke();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 1400; i++) { g.beginPath(); g.arc(Math.random() * 512, Math.random() * 256, Math.random() * 3, 0, 7); g.fill(); }
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.3, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  const group = new THREE.Group();
  // white recognition band under the roof edge
  const white = new THREE.MeshStandardMaterial({ color: '#b9b6a5', roughness: 0.75, map: null, polygonOffset: true, polygonOffsetFactor: -2 });
  group.add(new THREE.Mesh(grid(300, 2, (u, v) => S(0.085 + u * 0.83, 0.835 + v * 0.055 + 0.004 * noise(u * 70, v * 3, 1), 0.012 + 0.004 * noise(u * 300, v * 9, 5)), false), white));
  for (const u0 of [0.18, 0.65]) {
    const geo = grid(40, 8, (u, v) => S(u0 + u * 0.17, 0.47 + v * 0.34, 0.018), false);
    const uv = new Float32Array(41 * 9 * 2);
    for (let j = 0; j <= 8; j++) for (let i = 0; i <= 40; i++) uv.set([i / 40, j / 8], (j * 41 + i) * 2);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    group.add(new THREE.Mesh(geo, mat));
  }
  return group;
}
