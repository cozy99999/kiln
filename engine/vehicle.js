// Road cars with smooth lofted bodies, clear-coat paint, see-through glass over a simple interior and driver,
// wipers, door mirrors, real wheel arches and wheels with brake discs and calipers.
// Original, unbranded shapes. Nose along +x, wheels on the road at y = 0, about 4.5 m long.
//   const car = makeCar({ paint: '#8e1b1b', style: 'coupe' });   // sedan | coupe | hatch | suv
//   wheel: 'spoke' (default) | 'multi' | 'dish'; driver: false leaves the seat empty (parked cars)
//   detail: 0.5 halves the loft and wheel segments, for cars that are only scenery (parked, traffic)
//   scene.add(car.group);  car.spin(speed * dt / car.radius);
//   car.body (lean it in corners), car.brakes (.visible while braking)
// Paint and glass mirror scene.environment, so they look right with game.json "hdri".
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const PAINT = 0, GLASS = 1, TRIM = 2;
// x, then: half width, lower edge, beltline. roof: x, height. cabin: where the painted roof and pillars are.
const STYLES = {
  sedan: { body: [[-2.3, 0.7, 0.45, 0.82], [-2.15, 0.87, 0.32, 0.98], [-1.3, 0.94, 0.26, 0.97], [0, 0.93, 0.26, 0.93], [1.2, 0.93, 0.26, 0.88], [2.05, 0.86, 0.3, 0.74], [2.28, 0.66, 0.42, 0.62]],
    cabin: [[-1.55, 0.98], [-0.9, 1.38], [-0.3, 1.45], [0.3, 1.4], [1.1, 0.9]], roof: [-0.8, 0.28], pillars: [-0.2] },
  coupe: { body: [[-2.25, 0.74, 0.42, 0.86], [-2.05, 0.9, 0.3, 0.97], [-1.3, 0.97, 0.22, 0.95], [0, 0.93, 0.22, 0.86], [1.3, 0.95, 0.22, 0.82], [2.05, 0.87, 0.24, 0.66], [2.3, 0.68, 0.34, 0.52]],
    cabin: [[-1.75, 0.95], [-0.75, 1.24], [-0.2, 1.3], [0.2, 1.27], [1.05, 0.84]], roof: [-0.55, 0.2], pillars: [] },
  hatch: { body: [[-2.0, 0.76, 0.45, 0.95], [-1.88, 0.88, 0.3, 1.02], [-1.0, 0.91, 0.26, 0.99], [0.4, 0.9, 0.26, 0.95], [1.3, 0.89, 0.28, 0.88], [1.9, 0.82, 0.32, 0.76], [2.1, 0.64, 0.44, 0.64]],
    cabin: [[-1.95, 1.0], [-1.6, 1.44], [-0.5, 1.52], [0.25, 1.47], [1.05, 0.93]], roof: [-1.55, 0.22], pillars: [-0.4] },
  suv: { body: [[-2.25, 0.8, 0.55, 1.08], [-2.15, 0.94, 0.4, 1.16], [-1.2, 0.97, 0.36, 1.14], [0.4, 0.96, 0.36, 1.1], [1.3, 0.96, 0.36, 1.04], [2.1, 0.9, 0.4, 0.9], [2.28, 0.72, 0.52, 0.8]],
    cabin: [[-2.2, 1.14], [-2.0, 1.76], [-0.5, 1.84], [0.35, 1.78], [1.1, 1.07]], roof: [-1.95, 0.3], pillars: [-1.2, -0.25] },
};
const WHEEL = { r: 0.35, x: 1.38, z: 0.8 };

function curve(rows, x, col) { // Catmull-Rom through rows[i][col] against rows[i][0]
  let i = 0;
  while (i < rows.length - 2 && x > rows[i + 1][0]) i++;
  const p1 = rows[i], p2 = rows[i + 1], p0 = rows[i - 1] || p1, p3 = rows[i + 2] || p2;
  const h = p2[0] - p1[0], t = Math.min(1, Math.max(0, (x - p1[0]) / h));
  const m1 = (p2[col] - p0[col]) / (p2[0] - p0[0]) * h, m2 = (p3[col] - p1[col]) / (p3[0] - p1[0]) * h;
  const t2 = t * t, t3 = t2 * t;
  return p1[col] * (2 * t3 - 3 * t2 + 1) + m1 * (t3 - 2 * t2 + t) + p2[col] * (3 * t2 - 2 * t3) + m2 * (t3 - t2);
}

// stations along x, each a ring of [z, y]; material(x, segment) picks paint, glass or trim
function loft(xs, ring, material) {
  const pos = [], groups = [[], [], []], n = ring(xs[0]).length;
  for (const x of xs) for (const [z, y] of ring(x)) pos.push(x, y, z);
  const tri = (m, a, b, c) => groups[m].push(a, b, c);
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j, b = a + n, m = material((xs[i] + xs[i + 1]) / 2, j);
      tri(m, a, b, b + 1); tri(m, a, b + 1, a + 1);
    }
  for (const i of [0, xs.length - 1]) // close the ends
    for (let j = 1; j < n - 1; j++) {
      const a = i * n;
      i ? tri(material(xs[i], 0), a, a + j + 1, a + j) : tri(material(xs[i], 0), a, a + j, a + j + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(groups.flat());
  let at = 0;
  groups.forEach((list, m) => { if (list.length) g.addGroup(at, list.length, m); at += list.length; });
  g.computeVertexNormals();
  return g;
}
const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const mirror = (half) => [...half, ...half.slice(0, -1).reverse().map(([z, y]) => [-z, y])];

function shell(S, detail) {
  const along = (n) => Math.round(n * detail);
  const rows = S.body, x0 = rows[0][0], x1 = rows.at(-1)[0];
  const arch = (x) => {
    const d = Math.min(Math.abs(x - WHEEL.x), Math.abs(x + WHEEL.x)), R = WHEEL.r + 0.07;
    return d < R ? WHEEL.r + Math.sqrt(R * R - d * d) : 0;
  };
  const low = (x) => Math.max(curve(rows, x, 2), arch(x));
  const flank = loft(span(x0, x1, along(120)), (x) => {
    const w = curve(rows, x, 1), y0 = low(x), belt = Math.max(curve(rows, x, 3), y0 + 0.08), h = belt - y0;
    return mirror([[w * 0.95, y0], [w * 0.99, y0 + h * 0.18], [w, y0 + h * 0.55], [w * 0.975, y0 + h * 0.82], [w * 0.93, belt - 0.015], [w * 0.82, belt + 0.02], [w * 0.45, belt + 0.045], [0, belt + 0.055]]);
  }, (x, j) => {
    // the deck under the glass is the inside of the car, not paint
    const inside = x > S.cabin[0][0] + 0.2 && x < S.cabin.at(-1)[0] - 0.12 && j >= 4 && j <= 9;
    return j === 0 || j === 13 || inside ? TRIM : PAINT;
  });
  const floor = loft(span(x0, x1, along(120)), (x) => {
    const w = curve(rows, x, 1), y0 = low(x), base = curve(rows, x, 2);
    return mirror([[w * 0.95, y0], [w * 0.55, base], [0, base]]);
  }, () => TRIM);
  const C = S.cabin, roofY = (x) => curve(C.map(([a, b]) => [a, b]), x, 1);
  const cabin = loft(span(C[0][0], C.at(-1)[0], along(90)), (x) => {
    const belt = curve(rows, x, 3), top = Math.max(belt + 0.03, roofY(x)), w = curve(rows, x, 1), h = top - belt;
    const wb = w * 0.86, wt = wb - h * 0.34;
    return mirror([[wb, belt], [wb - (wb - wt) * 0.5, belt + h * 0.55], [wt, belt + h * 0.9], [wt * 0.86, top - 0.005], [wt * 0.5, top + 0.025], [0, top + 0.035]]);
  }, (x, j) => {
    const centre = j >= 3 && j <= 6, inRoof = x > S.roof[0] && x < S.roof[1];
    if (inRoof && j >= 2 && j <= 7) return PAINT;
    if (!centre && (j === 2 || j === 7)) return TRIM; // window frame
    return S.pillars.some((p) => Math.abs(x - p) < 0.045) ? TRIM : GLASS;
  });
  return [flank, floor, cabin];
}

let shared = null;
function materials() {
  return shared ||= {
    glass: new THREE.MeshPhysicalMaterial({ color: '#2b3943', metalness: 0.6, roughness: 0.03, envMapIntensity: 2, transparent: true, opacity: 0.58, depthWrite: false, side: THREE.DoubleSide }),
    cloth: new THREE.MeshStandardMaterial({ color: '#2a2724', roughness: 0.9 }),
    shirt: new THREE.MeshStandardMaterial({ color: '#5b6b82', roughness: 0.85 }),
    skin: new THREE.MeshStandardMaterial({ color: '#b98567', roughness: 0.7 }),
    caliper: new THREE.MeshStandardMaterial({ color: '#8c1610', metalness: 0.4, roughness: 0.4 }),
    trim: new THREE.MeshStandardMaterial({ color: '#0d0e10', roughness: 0.55, side: THREE.DoubleSide }),
    tyre: new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.92 }),
    rim: new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 1, roughness: 0.28 }),
    lamp: new THREE.MeshPhysicalMaterial({ color: '#dfe6ec', metalness: 0.9, roughness: 0.08, emissive: '#fff3d0', emissiveIntensity: 0.15 }),
    tail: new THREE.MeshPhysicalMaterial({ color: '#6e0705', roughness: 0.12, clearcoat: 1, emissive: '#ff1204', emissiveIntensity: 0.12 }),
    brake: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.15, 0.06) }),
    plate: new THREE.MeshStandardMaterial({ color: '#e6e6df', roughness: 0.4 }),
  };
}

const box = (w, h, d, x, y, z, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)).translate(x, y, z);
const pair = (w, h, d, x, y, z, r) => mergeGeometries([box(w, h, d, x, y, z, r), box(w, h, d, x, y, -z, r)]);

const cache = new Map();
function parts(style, detail) {
  const key = style + detail;
  if (cache.has(key)) return cache.get(key);
  const S = STYLES[style] || STYLES.sedan, rows = S.body, nose = rows.at(-1), tail = rows[0];
  const front = nose[0], back = tail[0], w = nose[1], belt = curve(rows, 0.95, 3);
  // interior: what shows above the beltline
  const C = S.cabin, roofY = (x) => curve(C, x, 1), seatX = (S.roof[0] + S.roof[1]) / 2 + 0.15;
  const deck = curve(rows, seatX, 3), head = Math.min(deck + 0.32, roofY(seatX) - 0.13);
  const screen = C.at(-1)[0];
  const wiper = (z0, z1) => new THREE.TubeGeometry(new THREE.LineCurve3(
    new THREE.Vector3(screen - 0.1, roofY(screen - 0.1) + 0.05, z0), new THREE.Vector3(screen - 0.24, roofY(screen - 0.24) + 0.05, z1)), 4, 0.012, 5, false);
  const glassX = C.at(-2)[0] + 0.2; // where the mirror stalks stand
  const out = {
    cloth: mergeGeometries([
      pair(0.16, head - deck + 0.02, 0.44, seatX - 0.22, (deck + head) / 2 - 0.04, 0.36, 0.07),
      pair(0.11, 0.14, 0.22, seatX - 0.24, head + 0.02, 0.36, 0.05),
      box(0.3, 0.1, w * 1.45, screen - 0.3, curve(rows, screen - 0.3, 3) + 0.07, 0, 0.04),
    ]),
    steer: new THREE.TorusGeometry(0.17, 0.02, 8, 24).rotateY(Math.PI / 2).rotateZ(0.4).translate(seatX + 0.45, deck + 0.08, -0.36),
    driver: {
      shirt: box(0.2, Math.max(0.1, head - deck - 0.06), 0.4, seatX - 0.08, (deck + head) / 2 - 0.05, -0.36, 0.08),
      skin: new THREE.SphereGeometry(0.11, 16, 12).scale(0.92, 1.12, 0.92).translate(seatX - 0.04, head, -0.36),
    },
    wipers: mergeGeometries([wiper(-0.6, -0.12), wiper(0.02, 0.48)]),
    shell: shell(S, detail),
    trim: mergeGeometries([
      box(0.08, 0.16, w * 1.1, front - 0.005, nose[3] - 0.1, 0), box(0.14, 0.09, w * 2.1, front - 0.09, nose[2] - 0.04, 0),
      box(0.14, 0.1, tail[1] * 2, back + 0.08, tail[2] - 0.04, 0), pair(1.6, 0.1, 0.06, 0, rows[3][2] + 0.04, rows[3][1] - 0.03),
      pair(0.05, 0.035, 0.16, glassX + 0.02, belt + 0.07, curve(rows, glassX, 1) * 0.93 + 0.04, 0.01),
    ]),
    paint: mergeGeometries([pair(0.11, 0.11, 0.17, glassX, belt + 0.11, curve(rows, glassX, 1) * 0.93 + 0.14, 0.045), pair(0.16, 0.025, 0.02, -0.55, belt - 0.11, curve(rows, -0.55, 1))]),
    mirror: pair(0.008, 0.08, 0.13, glassX - 0.057, belt + 0.11, curve(rows, glassX, 1) * 0.93 + 0.14, 0.003),
    lamp: pair(0.1, 0.075, 0.34, front - 0.03, nose[3] - 0.02, w * 0.66, 0.035),
    tail: pair(0.07, 0.09, 0.42, back + 0.005, tail[3] - 0.07, tail[1] * 0.68, 0.03),
    brake: pair(0.03, 0.06, 0.36, back - 0.035, tail[3] - 0.07, tail[1] * 0.68),
    plate: mergeGeometries([box(0.02, 0.12, 0.42, back - 0.005, tail[3] - 0.24, 0), box(0.02, 0.11, 0.4, front + 0.035, nose[2] + 0.06, 0)]),
  };
  cache.set(key, out);
  return out;
}

const wheelCache = new Map();
function wheelParts(kind, detail) {
  const key = kind + detail;
  if (wheelCache.has(key)) return wheelCache.get(key);
  const around = (n) => Math.max(8, Math.round(n * detail));
  const r = WHEEL.r, face = (g) => g.rotateX(Math.PI / 2);
  const lathe = (pts) => face(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), around(36)));
  const tyre = lathe([[r * 0.66, -0.1], [r * 0.82, -0.125], [r * 0.95, -0.12], [r, -0.08], [r, 0.08], [r * 0.95, 0.12], [r * 0.82, 0.125], [r * 0.66, 0.1]]);
  const metal = [lathe([[r * 0.7, -0.09], [r * 0.66, 0.09], [r * 0.69, 0.115], [r * 0.6, 0.1], [r * 0.58, -0.02]]),
    face(new THREE.CylinderGeometry(r * 0.17, r * 0.19, 0.05, around(16))).translate(0, 0, 0.085)];
  const spoke = (a, w) => new THREE.BoxGeometry(r * w, r * 0.5, 0.035).translate(0, r * 0.38, 0.085).rotateZ(a);
  if (kind === 'dish') { // pressed steel wheel with a chrome cap: a plate with a ring of vents
    metal.push(lathe([[0, 0.1], [r * 0.3, 0.095], [r * 0.34, 0.06], [r * 0.6, 0.075]]));
  } else if (kind === 'multi') for (let i = 0; i < 16; i++) metal.push(spoke(i * Math.PI / 8, 0.055));
  else for (let i = 0; i < 10; i++) metal.push(spoke(Math.floor(i / 2) * Math.PI * 0.4 + (i % 2 ? 0.13 : -0.13), 0.09));
  for (let i = 0; i < 5; i++) { // wheel nuts
    const a = i * Math.PI * 0.4;
    metal.push(face(new THREE.CylinderGeometry(r * 0.035, r * 0.035, 0.03, around(8))).translate(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25, 0.115));
  }
  const dark = face(new THREE.CylinderGeometry(r * 0.64, r * 0.64, 0.02, around(28))).translate(0, 0, -0.03); // shadow inside the wheel
  const disc = face(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.025, around(32))).translate(0, 0, 0.02); // brake disc seen between spokes
  const caliper = new THREE.BoxGeometry(r * 0.22, r * 0.42, 0.05).translate(-r * 0.42, 0, 0.04); // does not turn
  const out = { tyre, rim: mergeGeometries(metal.map((g) => g.index ? g.toNonIndexed() : g)), dark, disc, caliper };
  wheelCache.set(key, out);
  return out;
}

export function makeCar({ paint = '#b8bcc2', style = 'sedan', wheel = 'spoke', driver = true, detail = 1 } = {}) {
  const M = materials(), P = parts(style, detail), W = wheelParts(wheel, detail);
  const coat = new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.45, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide });
  const solid = (g, m) => { const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; return mesh; };
  const group = new THREE.Group(), body = new THREE.Group();
  for (const g of P.shell) body.add(solid(g, [coat, M.glass, M.trim]));
  body.add(solid(P.paint, coat), solid(P.trim, M.trim), solid(P.lamp, M.lamp), solid(P.tail, M.tail), solid(P.plate, M.plate));
  body.add(solid(P.cloth, M.cloth), solid(P.steer, M.trim), solid(P.wipers, M.trim), solid(P.mirror, M.rim));
  if (driver) body.add(solid(P.driver.shirt, M.shirt), solid(P.driver.skin, M.skin));
  const brakes = new THREE.Mesh(P.brake, M.brake);
  brakes.visible = false;
  body.add(brakes);
  group.add(body);
  const wheels = [];
  for (const x of [-WHEEL.x, WHEEL.x]) for (const side of [-1, 1]) {
    const hub = new THREE.Group(), spin = new THREE.Group();
    spin.add(solid(W.tyre, M.tyre), solid(W.rim, M.rim), solid(W.dark, M.trim), solid(W.disc, M.rim));
    const caliper = solid(W.caliper, M.caliper);
    caliper.scale.x = side; // hub is turned half round on one side; keep the caliper on the same end of the car
    hub.add(spin, caliper);
    hub.position.set(x, WHEEL.r, side * WHEEL.z);
    if (side < 0) hub.rotation.y = Math.PI;
    spin.userData.sign = side;
    wheels.push(spin);
    group.add(hub);
  }
  // spin(angle): turn all four wheels forward by angle (radians)
  const spin = (angle) => wheels.forEach((w) => { w.rotation.z -= angle * w.userData.sign; });
  return { group, body, brakes, wheels, spin, radius: WHEEL.r };
}
