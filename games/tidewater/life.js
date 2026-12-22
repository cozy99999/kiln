// Things that move: traffic, smoke, fire and turbine rotors.
import * as THREE from 'three/webgpu';
import { normalView } from 'three/tsl';
import { Forge } from '../../engine/forge.js';
import { rng } from '../../engine/rng.js';
import { N, LAND_Y, worldX, id, inside } from './map.js';
import { DIRS } from './roads.js';
import { buildVehicles } from './cars.js';

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler();

function pool(scene, geometry, material, cap) {
  const mesh = new THREE.InstancedMesh(geometry, material, cap);
  mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);
  return mesh;
}
const set = (mesh, i, x, y, z, ry, sx, sy = sx, sz = sx) => mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), s.set(sx, sy, sz)));

export function traffic(engine, sim, mat) {
  const R = rng(engine.seed + 9), MAX = 260;
  const { common, big } = buildVehicles();
  const kinds = [...common, ...big].map((g) => pool(engine.scene, g, mat, MAX));
  // Cars, plus a bus or a truck now and then.
  const pick = () => (R.chance(0.12) ? common.length + R.int(0, big.length - 1) : R.int(0, common.length - 1));
  const cars = [];
  const spawn = () => {
    const i = R.pick(sim.roads);
    const c = { x: i % N, z: (i / N) | 0, px: i % N, pz: (i / N) | 0, t: 1, v: R.range(0.8, 1.35), kind: pick(), wx: 0, wz: 0, ry: 0 };
    cars.push(c);
  };
  const turn = (c) => {
    const opts = DIRS.map(([dx, dz]) => [c.x + dx, c.z + dz]).filter(([x, z]) => inside(x, z) && sim.road[id(x, z)]);
    const ahead = opts.filter(([x, z]) => x !== c.px || z !== c.pz);
    const next = ahead.length ? R.pick(ahead) : opts[0];
    if (!next) return;
    c.px = c.x; c.pz = c.z; [c.x, c.z] = next;
  };
  return {
    cars,
    update(dt) {
      const want = Math.min(MAX, Math.floor(10 + sim.pop / 45));
      while (cars.length < want && sim.roads.length > 4) spawn();
      const used = kinds.map(() => 0);
      for (const c of cars) {
        c.t += dt * c.v;
        if (c.t >= 1) { c.t %= 1; turn(c); }
        const dx = c.x - c.px, dz = c.z - c.pz;
        // Keep to the right-hand lane.
        const tx = worldX(c.px + dx * c.t) - dz * 0.75, tz = worldX(c.pz + dz * c.t) + dx * 0.75;
        const k = c.wx || c.wz ? 1 - Math.exp(-dt * 10) : 1;
        c.wx += (tx - c.wx) * k; c.wz += (tz - c.wz) * k;
        if (dx || dz) { const a = Math.atan2(dx, dz); c.ry += Math.atan2(Math.sin(a - c.ry), Math.cos(a - c.ry)) * Math.min(1, dt * 9); }
        set(kinds[c.kind], used[c.kind]++, c.wx, LAND_Y + 0.13, c.wz, c.ry, 1);
      }
      kinds.forEach((mesh, i) => { mesh.count = used[i]; mesh.instanceMatrix.needsUpdate = true; });
    },
  };
}

// People on the pavements: each paces one sidewalk of a road tile and crosses to the next.
export function crowd(engine, sim, mat) {
  const R = rng(engine.seed + 17), MAX = engine.quality === 'high' ? 900 : 250;
  const coats = ['#23262d', '#3b3f46', '#6e5c48', '#2f4260', '#7b2f2a', '#8b8a84', '#3f5142'];
  const kinds = coats.map((coat) => {
    const f = new Forge();
    for (const x of [-0.022, 0.022]) f.box(0.028, 0.12, 0.032, '#26282e', { at: [x, 0, 0] });
    f.box(0.085, 0.115, 0.05, coat, { at: [0, 0.115, 0] });
    for (const x of [-0.054, 0.054]) f.box(0.02, 0.1, 0.028, coat, { at: [x, 0.125, 0] });
    f.ball(0.028, '#b98d72', { at: [0, 0.232, 0], detail: 0 });
    return pool(engine.scene, f.build(), mat, MAX);
  });
  const people = [];
  const place = (a) => {
    const i = R.pick(sim.roads), x = i % N, z = (i / N) | 0;
    const ns = sim.road[id(x, z - 1)] || sim.road[id(x, z + 1)];
    const ew = sim.road[id(x - 1, z)] || sim.road[id(x + 1, z)];
    a.alongZ = ns && (!ew || R.chance(0.5));
    a.x = worldX(x); a.z = worldX(z); a.side = (R.chance(0.5) ? 1 : -1) * R.range(1.32, 1.62);
    a.u = R.range(-2, 2); a.v = R.range(0.09, 0.2) * (R.chance(0.5) ? 1 : -1);
  };
  return {
    update(dt) {
      const want = Math.min(MAX, Math.floor(30 + sim.pop / 8));
      while (people.length < want && sim.roads.length > 4) { const a = { kind: R.int(0, kinds.length - 1) }; place(a); people.push(a); }
      const used = kinds.map(() => 0);
      for (const a of people) {
        a.u += a.v * dt;
        if (Math.abs(a.u) > 2) place(a);
        const px = a.alongZ ? a.x + a.side : a.x + a.u, pz = a.alongZ ? a.z + a.u : a.z + a.side;
        const ry = a.alongZ ? (a.v > 0 ? 0 : Math.PI) : (a.v > 0 ? Math.PI / 2 : -Math.PI / 2);
        set(kinds[a.kind], used[a.kind]++, px, LAND_Y + 0.24, pz, ry, 1);
      }
      kinds.forEach((mesh, i) => { mesh.count = used[i]; mesh.instanceMatrix.needsUpdate = true; });
    },
  };
}

export function effects(engine, mat) {
  const R = rng(engine.seed + 13);
  const puff = new THREE.IcosahedronGeometry(1, 3);
  const vapour = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  vapour.opacityNode = normalView.z.abs().pow(3).mul(0.08);
  const smoke = pool(engine.scene, puff, vapour, 700);
  const flames = pool(engine.scene, new THREE.ConeGeometry(0.6, 2, 6).translate(0, 1, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.2, 0.25), transparent: true, opacity: 0.9 }), 80);
  const water = pool(engine.scene, puff, new THREE.MeshBasicMaterial({ color: '#8fd4ff', transparent: true, opacity: 0.8 }), 120);
  const parts = [], white = new THREE.Color('#e9e4dc'), dark = new THREE.Color('#4a4644'), dust = new THREE.Color('#d8c49a');
  const emit = (x, y, z, color, size, life, rise, spread = 0.3) => {
    if (parts.length < 700) parts.push({ x: x + R.range(-spread, spread), y, z: z + R.range(-spread, spread), color, size, life, age: 0, rise });
  };
  smoke.setColorAt(0, white);
  return {
    chimney(x, y, z) { emit(x, y, z, white, R.range(0.14, 0.22), 2.8, 1.1, 0.05); },
    steam(x, y, z) { emit(x, y, z, white, R.range(0.05, 0.09), 2.4, 0.45, 0.05); },
    dust(x, z) { for (let k = 0; k < 7; k++) emit(x, LAND_Y + 0.3, z, dust, R.range(0.35, 0.7), 1.1, 0.8, 1.7); },
    update(dt, t, fires) {
      let fn = 0, wn = 0;
      for (const f of fires) {
        for (let k = 0; k < 4; k++) set(flames, fn++, f.x + Math.sin(k * 2.4) * 0.9, f.y + Math.cos(k) * 0.3, f.z + Math.cos(k * 2.4) * 0.9, k, 0.8 + 0.3 * Math.sin(t * 13 + k * 3), 0.9 + 0.6 * Math.sin(t * 9 + k), 0.8);
        if (R() < dt * 9) emit(f.x, f.y + 1.5, f.z, dark, R.range(0.6, 1), 3.5, 2.4, 0.8);
        if (f.fought) for (let k = 0; k < 8 && wn < 120; k++) { const a = (t * 1.6 + k / 8) % 1; set(water, wn++, f.x + 3.2 * (1 - a), LAND_Y + 0.6 + Math.sin(a * Math.PI) * (f.y - LAND_Y + 1.2), f.z + 3.2 * (1 - a), 0, 0.22); }
      }
      flames.count = fn; water.count = wn; flames.instanceMatrix.needsUpdate = water.instanceMatrix.needsUpdate = true;
      for (let i = parts.length - 1; i >= 0; i--) {
        const a = parts[i];
        a.age += dt;
        if (a.age >= a.life) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
        a.y += a.rise * dt; a.x += dt * 0.35;
      }
      parts.forEach((a, i) => { const u = a.age / a.life; set(smoke, i, a.x, a.y, a.z, i, a.size * (0.5 + u * 1.6) * Math.min(1, (1 - u) * 3)); smoke.setColorAt(i, a.color); });
      smoke.count = parts.length; smoke.instanceMatrix.needsUpdate = true;
      if (smoke.instanceColor) smoke.instanceColor.needsUpdate = true;
    },
  };
}
