// Yellow dry-barrel hydrant with dark red bonnet (after refs 06/07/08/10).
import { THREE, Bag, lathe, paintMaterial, grainNormal, noise, fbm, V, smooth, rand } from './lib.js';

export function hydrant() {
  const normal = grainNormal(256, 48, 1.5);
  const glossy = new Bag(0.22), steel = new Bag(0.1);
  const Y = new THREE.Color('#fcc000'), R = new THREE.Color('#9e1426'), chip = new THREE.Color('#8a5a18'), c = new THREE.Color();
  // paint: base colour, faint mottling, chips, grime near the ground
  const coat = (base, other = chip, amount = 0.66) => (p) => {
    c.copy(base).multiplyScalar(1 + fbm(p.x * 14, p.y * 14, p.z * 14) * 0.16);
    if (fbm(p.x * 55, p.y * 55, p.z * 55) > amount) c.copy(other);
    const g = (1 - smooth(0, 0.09, p.y)) * 0.4 + Math.max(0, noise(p.x * 40, p.y * 6, p.z * 40)) * 0.08;
    return c.lerp(chip, g);
  };
  const yel = coat(Y, chip, 0.64), red = coat(R, Y, 0.56);
  const fl = (t, y, r) => { const ridge = Math.pow(Math.abs(Math.cos(t * 4)), 5), top = 0.286 - 0.05 * Math.pow(Math.abs(Math.cos(t * 4)), 1.4); return r + 0.0075 * ridge * smooth(0.085, 0.12, y) + 0.0075 * smooth(top - 0.012, top + 0.012, y) * (1 - ridge) - 0.0035; };
  const worn = (p) => { const n = fbm(p.x * 45 + 3, p.y * 45, p.z * 45); c.set('#f4ae0c'); if (n > 0.22) c.set('#9e1426'); if (n < -0.42) c.set('#7a4a1a'); return c; };
  // base flange, lower barrel with flutes, band, upper barrel, nozzle head, neck
  glossy.add(lathe([[0, 0], [0.19, 0], [0.194, 0.012], [0.19, 0.03], [0.18, 0.033], [0.176, 0.05], [0.16, 0.062], [0.128, 0.068], [0.118, 0.085]], 72), yel);
  glossy.add(lathe([[0.127, 0.083], [0.122, 0.11], [0.116, 0.29], [0.118, 0.3]], 144, fl, 0.006), yel);
  glossy.add(lathe([[0.118, 0.298], [0.137, 0.306], [0.141, 0.32], [0.134, 0.33], [0.137, 0.338], [0.132, 0.348], [0.12, 0.354]], 72), yel);
  glossy.add(lathe([[0.12, 0.352], [0.118, 0.42], [0.122, 0.455], [0.127, 0.49], [0.125, 0.54], [0.117, 0.562], [0.117, 0.578]], 72), yel);
  // top flange pair
  glossy.add(lathe([[0.11, 0.576], [0.165, 0.578], [0.17, 0.586], [0.168, 0.594], [0.14, 0.595]], 72), coat(Y, R, 0.2));
  glossy.add(lathe([[0.14, 0.594], [0.17, 0.598], [0.175, 0.606], [0.173, 0.624], [0.16, 0.63], [0.12, 0.632]], 72), red);
  // bonnet: smooth dome, then six rounded pointed-arch ribs laid on it
  const dome = [[0.124, 0.63], [0.121, 0.65], [0.112, 0.68], [0.098, 0.705], [0.082, 0.725], [0.072, 0.733]];
  glossy.add(lathe(dome, 96, null, 0.006), red);
  const domeR = (y) => { let k = 0; while (k < dome.length - 2 && y > dome[k + 1][1]) k++; const [r0, y0] = dome[k], [r1, y1] = dome[k + 1]; return r0 + (r1 - r0) * Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); };
  const onDome = (t, y, lift = 0.001) => V(Math.sin(t) * (domeR(y) + lift), y, Math.cos(t) * (domeR(y) + lift));
  for (let b = 0; b < 6; b++) {
    const mid = b / 6 * Math.PI * 2, half = Math.PI / 6 * 0.92, pts = [];
    for (let s = -1; s <= 1.001; s += 0.05) { const x = Math.min(1, Math.abs(s)) + 0.55, k = Math.sqrt(Math.max(0, 1.55 * 1.55 - x * x) / (1.55 * 1.55 - 0.55 * 0.55)); pts.push(onDome(mid + s * half, 0.632 + 0.088 * k, -0.0012)); }
    glossy.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 72, 0.009, 8), red);
  }
  glossy.add(lathe([[0.069, 0.732], [0.075, 0.737], [0.0725, 0.744], [0.07, 0.792], [0.064, 0.8], [0.03, 0.804], [0, 0.804]], 56), red);
  // operating nut (pentagon), worn to orange
  glossy.add(facet(new THREE.CylinderGeometry(0.033, 0.038, 0.056, 5, 6)), worn, { at: [0, 0.828, 0] });
  glossy.add(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 10), R, { at: [0, 0.854, 0] });

  function facet(g) { const f = g.toNonIndexed(); f.computeVertexNormals(); return f; }
  const bolt = (col, at, dir, s = 1) => {
    glossy.along(new THREE.CylinderGeometry(0.017 * s, 0.017 * s, 0.004, 14), col, at, dir);
    const d = V(...dir).normalize();
    glossy.along(facet(new THREE.CylinderGeometry(0.0135 * s, 0.0145 * s, 0.017 * s, 6)), col, [at[0] + d.x * 0.008, at[1] + d.y * 0.008, at[2] + d.z * 0.008], dir);
  };
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.5;
    bolt(yel, [Math.cos(a) * 0.158, 0.06, Math.sin(a) * 0.158], [0, 1, 0], 1.15);
    bolt(red, [Math.cos(a) * 0.15, 0.632, Math.sin(a) * 0.15], [0, 1, 0]);
    bolt(yel, [Math.cos(a + 0.3) * 0.142, 0.577, Math.sin(a + 0.3) * 0.142], [0, -1, 0]);
  }

  // raised lettering from stroke glyphs, mapped onto a surface by fn(x, y) -> Vector3
  const F = { 0: '0,0 2,0 2,4 0,4 0,0', 1: '1,0 1,4 0,3', 2: '0,4 2,4 2,2 0,2 0,0 2,0', 5: '2,4 0,4 0,2 2,2 2,0 0,0', 6: '2,4 0,4 0,0 2,0 2,2 0,2', 7: '0,4 2,4 1,0', 8: '0,0 2,0 2,4 0,4 0,0|0,2 2,2', 9: '2,2 0,2 0,4 2,4 2,0 0,0', '-': '0,2 2,2', A: '0,0 1,4 2,0|0.5,1.5 1.5,1.5', V: '0,4 1,0 2,4', K: '0,0 0,4|2,4 0,2 2,0', O: '0,0 2,0 2,4 0,4 0,0', P: '0,0 0,4 2,4 2,2 0,2', E: '2,4 0,4 0,0 2,0|0,2 1.5,2', N: '0,0 0,4 2,0 2,4' };
  const text = (str, size, fn, col) => {
    size *= 1.4; const u = size / 4, w = str.length * 3 * u - u;
    [...str].forEach((ch, i) => {
      for (const stroke of (F[ch] || '').split('|')) {
        const pts = stroke.split(' ').map((q) => q.split(',').map(Number)).map(([x, y]) => [i * 3 * u + x * u - w / 2, y * u - size / 2]);
        for (let k = 0; k < pts.length - 1; k++) {
          const a = fn(...pts[k]), b = fn(...pts[k + 1]), d = b.clone().sub(a), m = a.clone().add(b).multiplyScalar(0.5);
          glossy.along(new THREE.CapsuleGeometry(size * 0.1, d.length(), 2, 6), (p) => col(p).multiplyScalar(0.9), [m.x, m.y, m.z], [d.x, d.y, d.z]);
        }
      }
    });
  };
  const wrapY = (r, a0, y0) => (x, y) => { const a = a0 + x / r; return V(Math.sin(a) * r, y0 + y, Math.cos(a) * r); };

  // nozzles: boss, seam, stepped cap, pentagon nut, lettering
  const nozzle = (dir, y, r, len, big) => {
    const bag = new Bag(0.22);
    bag.add(lathe([[r * 1.02, 0.06], [r * 0.9, 0.105], [r * 0.9, len - 0.052], [r * 0.96, len - 0.048], [r * 0.96, len - 0.043], [r * 0.85, len - 0.042]], 56), yel);
    bag.add(lathe([[r * 0.85, len - 0.043], [r, len - 0.04], [r * 1.02, len - 0.034], [r, len - 0.006], [r * 0.94, len], [r * 0.76, len], [r * 0.72, len + 0.006], [r * 0.55, len + 0.008], [r * 0.3, len + 0.012], [0, len + 0.012]], 64), yel);
    bag.add(new THREE.BoxGeometry(0.014, 0.02, 0.012), yel, { at: [-r, len - 0.022, 0] });
    bag.add(new THREE.BoxGeometry(0.014, 0.02, 0.012), yel, { at: [r, len - 0.022, 0] });
    const ns = big ? 1 : 0.85;
    bag.add(new THREE.CylinderGeometry(0.028 * ns, 0.03 * ns, 0.012, 20), yel, { at: [0, len + 0.016, 0] });
    bag.add(facet(new THREE.CylinderGeometry(0.03 * ns, 0.034 * ns, 0.048 * ns, 4, 6)), worn, { at: [0, len + 0.022 + 0.022 * ns, 0], rot: [0, 0.3, 0] });
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, Math.atan2(dir[0], dir[2]), 0, 'YXZ'));
    for (const g of bag.parts) glossy.add(g, null, { at: [0, y, 0], quat: q });
  };
  nozzle([0, 0, 1], 0.468, 0.098, 0.19, true);
  nozzle([1, 0, 0], 0.49, 0.07, 0.196, false);
  nozzle([-1, 0, 0], 0.49, 0.07, 0.196, false);
  const face = (x, y) => V(x, y, 0.19 + 0.0115);
  text('AVK', 0.017, (x, y) => face(x - 0.048, y + 0.468 + 0.028), yel);
  text('1619', 0.016, (x, y) => face(x + 0.045, y + 0.468 - 0.038), yel);
  text('1619', 0.018, wrapY(0.1205, 0.1, 0.41), yel);
  text('140711', 0.018, wrapY(0.1215, 0.1, 0.382), yel);
  text('27-150-82', 0.018, wrapY(0.1935, 0.15, 0.017), yel);
  text('OPEN', 0.016, (x, y) => V(x, 0.8035, 0.047 - y), red);

  // chains: oval links hanging in a loop from each cap nut to a lug on the barrel
  const link = new THREE.TorusGeometry(0.008, 0.0028, 8, 16).scale(1, 2.3, 1);
  const zinc = (p) => c.set('#c2c7ca').multiplyScalar(0.85 + fbm(p.x * 60, p.y * 60, p.z * 60) * 0.5);
  const chain = (pts) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'centripetal');
    const n = Math.round(curve.getLength() / 0.029);
    for (let i = 0; i <= n; i++) {
      const t = curve.getTangentAt(i / n), p = curve.getPointAt(i / n);
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), t).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (i % 2) * Math.PI / 2 + 0.5));
      steel.add(link, zinc, { at: [p.x, p.y, p.z], quat: q });
    }
  };
  const ring = (at, dir, r) => { const g = new THREE.TorusGeometry(r, 0.0032, 6, 32), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i); if (y < 0) a.setXY(i, a.getX(i) * (1 + y / r * 0.6), y * 1.7); } g.computeVertexNormals(); steel.add(g, zinc, { at, rot: [0, Math.atan2(dir[0], dir[2]), 0] }); };
  ring([0, 0.468, 0.207], [0, 0, 1], 0.033);
  chain([[0.012, 0.436, 0.214], [0.015, 0.37, 0.215], [-0.04, 0.31, 0.19], [-0.11, 0.295, 0.13], [-0.14, 0.35, 0.07], [-0.11, 0.415, 0.045]]);
  for (const s of [-1, 1]) {
    ring([s * 0.213, 0.49, 0], [s, 0, 0], 0.029);
    chain([[s * 0.216, 0.462, 0.008], [s * 0.207, 0.39, 0.02], [s * 0.18, 0.3, 0.035], [s * 0.15, 0.34, 0.045], [s * 0.13, 0.405, 0.04], [s * 0.112, 0.43, 0.035]]);
    glossy.add(new THREE.BoxGeometry(0.022, 0.03, 0.014), yel, { at: [s * 0.112, 0.43, 0.035] });
  }

  const group = new THREE.Group();
  group.add(glossy.mesh(paintMaterial({ roughness: 0.34, normalMap: normal, bump: 0.22 })));
  group.add(steel.mesh(paintMaterial({ roughness: 0.38, metalness: 0.75 })));
  group.scale.setScalar(0.94);
  return group;
}
