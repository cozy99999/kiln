// The tank model: camouflaged armour, fittings, turret, gun and running tracks. Local +x is forward.
import * as THREE from 'three';
import { Forge } from '../../engine/forge.js';
import { refine, plate, mound, paint, scorch, burn, repair } from './armour.js';
import { WHEELS, linkGeometry, wheelGeometry, createTrack } from './tracks.js';

const ARMOUR = '#59603f', DARK = '#23241e', STEEL = '#3b3b35', CANVAS = '#6b6248', WOOD = '#5a4730', GLASS = '#1a2a30';
const PIVOT = [-0.1, 1.62, 0], TRUN = [1.3, 2.1, 0];

function hullArmour() {
  const f = new Forge();
  const add = (g, o) => f.add(refine(g, 0.2), ARMOUR, { mat: 'concrete', tile: 1.6, ...o });
  add(plate([[-3.3, 0.8], [-3.0, 0.5], [2.7, 0.5], [3.4, 1.0], [2.6, 1.15], [-3.3, 1.15]], 2.1));
  add(plate([[-3.4, 1.14], [2.95, 1.14], [3.5, 1.2], [2.0, 1.62], [-3.15, 1.62], [-3.4, 1.42]], 3.3, 0.07));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.98, 0.52, 0.05), { at: [-2.55 + i * 1.02, 0.9, s * 1.76], rot: [s * -0.03, 0, i % 3 === 1 ? 0.012 : -0.006] });
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.75, 0.07, 0.6), { at: [3.3, 1.14, s * 1.42], rot: [0, 0, -0.3] });
    add(new THREE.BoxGeometry(0.55, 0.07, 0.6), { at: [-3.55, 1.14, s * 1.42], rot: [0, 0, 0.28] });
    for (const x of [-2.2, -0.9, 0.5]) add(new THREE.BoxGeometry(1.05, 0.22, 0.34), { at: [x, 1.72, s * 1.42] });
  }
  return f.build();
}

function hullDetail() {
  const f = new Forge(), bar = (w, h, d, c, at, rot) => f.add(new THREE.BoxGeometry(w, h, d), c, { at, rot, mat: 'concrete', tile: 0.8 });
  const rod = (r, len, c, at, rot, seg = 10) => f.add(new THREE.CylinderGeometry(r, r, len, seg), c, { at, rot });
  for (let i = 0; i < 9; i++) bar(0.07, 0.04, 1.9, DARK, [-2.95 + i * 0.14, 1.64, 0]);
  bar(1.35, 0.02, 2.1, '#15150f', [-2.4, 1.625, 0]);
  // driver's hatch, periscopes, tow hooks, cable, tools
  rod(0.34, 0.07, STEEL, [2.0, 1.66, 0.45], [0, 0, 0]);
  for (const z of [0.2, 0.45, 0.7]) { bar(0.1, 0.1, 0.17, DARK, [2.42, 1.57, z], [0, 0, -0.27]); bar(0.02, 0.05, 0.13, GLASS, [2.48, 1.57, z], [0, 0, -0.27]); }
  for (const s of [-1, 1]) {
    f.add(new THREE.TorusGeometry(0.12, 0.035, 6, 12), STEEL, { at: [3.35, 0.82, s * 0.7], rot: [Math.PI / 2, 0, 0] });
    rod(0.11, 0.14, STEEL, [2.95, 1.42, s * 1.3], [0, 0, Math.PI / 2]); rod(0.08, 0.02, '#cfd2c4', [3.03, 1.42, s * 1.3], [0, 0, Math.PI / 2]);
    bar(0.04, 0.3, 0.3, STEEL, [2.98, 1.42, s * 1.3]);
    rod(0.04, 2.6, STEEL, [-1.2, 1.67, s * 1.14], [0, 0, Math.PI / 2], 6);
    rod(0.27, 1.15, CANVAS, [-3.65, 1.42, s * 0.85], [Math.PI / 2, 0, 0], 14);
    for (const d of [-0.35, 0.35]) rod(0.285, 0.05, DARK, [-3.65, 1.42, s * 0.85 + d], [Math.PI / 2, 0, 0], 14);
    bar(0.12, 0.2, 0.3, '#5a140e', [-3.43, 1.3, s * 1.45]);
  }
  rod(0.035, 1.7, WOOD, [0.2, 1.67, -1.2], [0, 0, Math.PI / 2], 6); bar(0.3, 0.05, 0.22, STEEL, [1.15, 1.65, -1.2]);
  for (let x = -2.9; x < 3; x += 0.34) for (const s of [-1, 1]) f.add(new THREE.SphereGeometry(0.022, 5, 4), STEEL, { at: [x, 1.1, s * 1.795] });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) bar(0.04, 0.54, 0.02, DARK, [-2.04 + i * 1.02, 0.9, s * 1.8]);
  return f.build();
}

function turretArmour() {
  const f = new Forge(), add = (g, o) => f.add(refine(g, 0.2), ARMOUR, { mat: 'concrete', tile: 1.6, ...o });
  add(mound([[1.75, 0.38], [0.8, 1.36], [-1.3, 1.34], [-1.95, 0.85], [-1.95, -0.85], [-1.3, -1.34], [0.8, -1.36], [1.75, -0.38]], 0.02, 0.86, 0.17));
  add(mound([[-1.75, 0.85], [-2.45, 0.7], [-2.45, -0.7], [-1.75, -0.85]], 0.2, 0.55, 0.08));
  add(new THREE.CylinderGeometry(0.4, 0.45, 0.26, 16), { at: [-0.5, 0.98, -0.55] });
  add(new THREE.BoxGeometry(0.34, 0.62, 0.8), { at: [1.62, 0.46, 0] });
  add(new THREE.BoxGeometry(0.55, 0.28, 0.42), { at: [0.45, 1.0, 0.6] });
  return f.build();
}

function turretDetail() {
  const f = new Forge(), bar = (w, h, d, c, at, rot) => f.add(new THREE.BoxGeometry(w, h, d), c, { at, rot, mat: 'concrete', tile: 0.8 });
  const rod = (r, len, c, at, rot, seg = 8) => f.add(new THREE.CylinderGeometry(r, r, len, seg), c, { at, rot });
  rod(0.33, 0.07, STEEL, [-0.5, 1.13, -0.55], [0, 0, 0], 16); rod(0.3, 0.07, STEEL, [-0.45, 0.91, 0.5], [0, 0, 0], 14);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; bar(0.12, 0.08, 0.06, GLASS, [-0.5 + Math.cos(a) * 0.42, 1.05, -0.55 + Math.sin(a) * 0.42], [0, -a + Math.PI / 2, 0]); }
  bar(0.04, 0.17, 0.3, GLASS, [0.74, 1.02, 0.6]);
  // machine gun
  rod(0.03, 0.35, DARK, [-0.1, 1.25, -0.55], [0, 0, 0]); bar(0.42, 0.13, 0.11, DARK, [0, 1.45, -0.55]); rod(0.025, 0.7, DARK, [0.52, 1.46, -0.55], [0, 0, Math.PI / 2]); bar(0.18, 0.18, 0.12, '#343a26', [0, 1.4, -0.7]);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) rod(0.065, 0.3, DARK, [0.72 - i * 0.17, 0.52, s * 1.34], [s * 0.85, 0, -0.55]);
    rod(0.025, 1.5, DARK, [-1.75, 0.55, s * 1.16], [0, 0, Math.PI / 2], 6);
    for (const x of [-2.4, -1.75, -1.1]) rod(0.022, 0.4, DARK, [x, 0.4, s * 1.18], [0, 0, 0], 5);
    rod(0.008, 1.1, '#4a4c3c', [-2.1, 1.45, s * 0.95], [s * 0.06, 0, 0.07], 4); rod(0.05, 0.16, STEEL, [-1.72, 0.9, s * 0.88], [0, 0, 0]);
    rod(0.04, 0.05, STEEL, [0.3, 0.91, s * 1.05], [0, 0, 0]);
  }
  // stowage in the bustle rack
  rod(0.2, 1.5, CANVAS, [-2.55, 0.86, 0], [Math.PI / 2, 0, 0], 12); bar(0.34, 0.3, 0.55, '#444a2e', [-2.62, 0.42, -0.45]); bar(0.3, 0.38, 0.36, '#3d4329', [-2.6, 0.46, 0.5]);
  rod(0.17, 0.7, '#5d5840', [-1.3, 0.93, 0.85], [0, 0.3, Math.PI / 2], 10);
  return f.build();
}

function gunGeometry(length) {
  const f = new Forge(), rod = (r1, r2, a, b) => f.add(refine(new THREE.CylinderGeometry(r2, r1, b - a, 14), 0.3), ARMOUR, { at: [(a + b) / 2, 0, 0], rot: [0, 0, -Math.PI / 2], mat: 'concrete', tile: 1 });
  rod(0.25, 0.19, 0.2, 0.75); rod(0.14, 0.12, 0.75, length * 0.52); rod(0.18, 0.18, length * 0.52, length * 0.66); rod(0.115, 0.105, length * 0.66, length - 0.22); rod(0.14, 0.14, length - 0.22, length);
  return f.build();
}

const clean = (geo, offset) => { geo.userData.clean = geo.attributes.color.array.slice(); geo.userData.offset = offset; return geo; };

export function makeTankModel(spec, scheme, material, seed = 1) {
  const gunLen = spec.kind === 'light' ? 3.2 : spec.kind === 'heavy' ? 3.9 : 3.6;
  const group = new THREE.Group(), body = new THREE.Group(), turret = new THREE.Group(), gun = new THREE.Group();
  group.add(body); body.add(turret); turret.add(gun);
  turret.position.set(...PIVOT);
  const trunnion = [TRUN[0] - PIVOT[0], TRUN[1] - PIVOT[1], 0];
  gun.position.set(...trunnion);
  group.scale.setScalar(spec.kind === 'light' ? 0.92 : spec.kind === 'heavy' ? 1.07 : 1);

  const geos = [];
  const mesh = (parent, geo, offset, camo) => {
    if (camo) paint(geo, scheme, seed, offset); else clean(geo, offset);
    const m = new THREE.Mesh(geo, material); m.castShadow = m.receiveShadow = true;
    parent.add(m); geos.push(geo); return m;
  };
  mesh(body, hullArmour(), [0, 0, 0], true); mesh(body, hullDetail(), [0, 0, 0]);
  mesh(turret, turretArmour(), PIVOT, true); mesh(turret, turretDetail(), PIVOT);
  mesh(gun, gunGeometry(gunLen), TRUN, true);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.075, 12), new THREE.MeshBasicNodeMaterial({ color: '#050403' }));
  bore.rotation.y = Math.PI / 2; bore.position.x = gunLen + 0.003; gun.add(bore);

  const link = linkGeometry(), wheels = [], tracks = [];
  const plain = WHEELS.map((w) => clean(wheelGeometry(w.r, w.teeth, '#4a5033'), [w.x, w.y, 1.4]));
  geos.push(...plain, clean(link, [0, 0.3, 1.4]));
  for (const s of [-1, 1]) {
    WHEELS.forEach((w, i) => {
      const m = new THREE.Mesh(plain[i], material); m.position.set(w.x, w.y, s * 1.4); if (s < 0) m.rotation.y = Math.PI;
      m.castShadow = m.receiveShadow = true; body.add(m); wheels.push({ m, r: w.r, s });
    });
    const t = createTrack(link, material); t.mesh.position.z = s * 1.42; t.set(0, false); body.add(t.mesh); tracks.push(t);
  }

  let travel = 0, loose = false, recoil = 0;
  return {
    group, body, turret, gun, length: gunLen,
    recoil() { recoil = 1; },
    update(dt, moved = 0, broken = false) {
      travel += moved; recoil = Math.max(0, recoil - dt * 1.8);
      gun.position.x = trunnion[0] - 0.45 * recoil * recoil;
      body.rotation.z = 0.035 * recoil * recoil * Math.cos(turret.rotation.y);
      if (moved || broken !== loose) {
        loose = broken;
        for (const w of wheels) w.m.rotation.z = -w.s * travel / w.r;
        tracks[0].set(travel, false); tracks[1].set(travel, loose);
      }
    },
    scorch(point, radius = 1.3) {
      const local = group.worldToLocal(point.clone());
      for (const g of geos.slice(0, 5)) scorch(g, local, radius);
    },
    wreck() {
      for (const g of geos) burn(g);
      turret.position.set(PIVOT[0] - 0.35, PIVOT[1] + 0.22, 0.4);
      turret.rotation.set(0.17, turret.rotation.y + 0.7, -0.1);
      gun.rotation.z = -0.12;
      loose = true; tracks[1].set(travel, true);
    },
    reset() {
      for (const g of geos) repair(g);
      turret.position.set(...PIVOT); turret.rotation.set(0, 0, 0); gun.rotation.z = 0;
      recoil = 0; travel = 0; loose = false; for (const t of tracks) t.set(0, false);
    },
    muzzle(out = new THREE.Vector3()) { group.updateWorldMatrix(true, true); return gun.localToWorld(out.set(gunLen + 0.2, 0, 0)); },
  };
}
