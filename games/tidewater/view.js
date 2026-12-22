// How Tidewater looks. Mirrors sim state into instances each tick, then animates the life on top.
import * as THREE from 'three';
import { forgeMaterial, night } from '../../engine/forge.js';
import { orbit } from '../../engine/camera.js';
import { rng } from '../../engine/rng.js';
import { N, LAND_Y, worldX, id, inside } from './map.js';
import { I_, CIVIC } from './sim.js';
import { buildTerrain } from './terrain.js';
import { buildModels } from './models.js';
import { buildRoadKit, DIRS, VARIANTS } from './roads.js';
import { buildStreetTrees } from './flora.js';
import { traffic, effects, crowd } from './life.js';
import { signMaterial } from '../../engine/signs.js';

export async function createView(engine, sim) {
  const mat = forgeMaterial({ roughness: 0.8 });
  // Everything that stays outdoors weathers; moving things stay clean.
  const grimy = forgeMaterial({ roughness: 0.85, weather: engine.quality === 'high' ? 1 : 0, ground: LAND_Y, reflect: engine.quality === 'high' ? 1 : 0 });
  const R = rng(engine.seed + 21);
  const models = await buildModels(engine.seed), kit = buildRoadKit();
  const land = buildTerrain(engine, sim.map, mat, models.trees);
  const cars = traffic(engine, sim, mat), fx = effects(engine, mat), walkers = crowd(engine, sim, mat);
  engine.sky.haze = 0.75;
  engine.sky.fog.near = 130; engine.sky.fog.far = 820;
  // The island is wider than the default shadow box.
  const shadow = engine.sky.sun.shadow.camera;
  shadow.left = shadow.bottom = -150; shadow.right = shadow.top = 150; shadow.far = 600; shadow.updateProjectionMatrix();
  engine.sky.radius = 150;

  const roadB = new Map(), extraB = new Map(); // tile index -> batch, made on first use
  const roadBatch = (n) => {
    if (!roadB.has(n)) {
      const b = engine.batch(kit.tiles[n].road, grimy, 500, { shadows: false, grow: 0 });
      b.mesh.receiveShadow = true;
      roadB.set(n, b);
      if (kit.tiles[n].extra) extraB.set(n, engine.batch(kit.tiles[n].extra, grimy, 500, { grow: 0 }));
    }
    return [roadB.get(n), extraB.get(n)].filter(Boolean);
  };
  const vents = new Map(); // road cell -> where its steam rises
  const lampB = engine.batch(models.lamp, mat, 600);
  const treeB = buildStreetTrees(engine.seed).map((g) => engine.batch(g, mat, 900));
  const buildB = new Map(); // geometry -> batch
  const batchFor = (g) => buildB.get(g) || buildB.set(g, engine.batch(g, grimy, 500)).get(g);
  const signMat = signMaterial();
  const signBatch = (g) => buildB.get(g) || buildB.set(g, engine.batch(g, signMat, 500, { shadows: false })).get(g);
  // a building is two instances: its masonry and its lettering
  const place = (g, at) => [g, g.userData.signs].filter(Boolean).map((part) => {
    const batch = part === g ? batchFor(part) : signBatch(part);
    return { batch, item: batch.add(at) };
  });
  const infill = new Array(N * N);
  const rotorB = engine.batch(models.rotor, mat, 64, { grow: 0 });

  const roadAt = new Array(N * N), lotAt = new Array(N * N), civicAt = new Array(N * N);
  const chimneys = new Set(), turbines = [];
  let quiet = true; // no pop-in or sound while catching up with the world as created

  const local = (i, ry, lx, lz) => [worldX(i % N) + lx * Math.cos(ry) + lz * Math.sin(ry), worldX((i / N) | 0) - lx * Math.sin(ry) + lz * Math.cos(ry)];
  const isRoad = (x, z) => inside(x, z) && sim.road[id(x, z)];
  const facing = (i) => {
    const x = i % N, z = (i / N) | 0, open = DIRS.filter(([dx, dz]) => isRoad(x + dx, z + dz));
    const [dx, dz] = open.length ? open[i % open.length] : [0, 1];
    return Math.atan2(dx, dz);
  };

  const syncRoad = (i) => {
    const x = i % N, z = (i / N) | 0;
    let mask = 0;
    DIRS.forEach(([dx, dz], k) => { if (isRoad(x + dx, z + dz)) mask |= 1 << k; });
    const cur = roadAt[i];
    if (cur && cur.mask === mask) return;
    const variant = ((x * 73856093) ^ (z * 19349663)) >>> 3 & 1023;
    const n = mask + 16 * (variant % VARIANTS);
    if (cur) for (const p of cur.parts) p.batch.remove(p.item);
    else {
      land.clear(i);
      // a street lamp on some tiles, a pair of young trees on a few others
      const side = DIRS.findIndex((_, k) => !(mask & (1 << k)));
      if (side >= 0) {
        const [dx, dz] = DIRS[side], y = LAND_Y + 0.24;
        if ((x + z) % 3 === 0) lampB.add({ x: worldX(x) + dx * 1.7, y, z: worldX(z) + dz * 1.7, ry: Math.atan2(dz, -dx), instant: quiet });
        else if (variant % VARIANTS === 0) for (const off of [-0.9, 0.9]) treeB[(x + z) % treeB.length].add({ x: worldX(x) + dx * 1.72 + (dz ? off : 0), y, z: worldX(z) + dz * 1.72 + (dx ? off : 0), scale: R.range(0.85, 1.1), ry: R() * 6, instant: quiet });
      }
    }
    const at = { x: worldX(x), y: LAND_Y, z: worldX(z), instant: true };
    roadAt[i] = { mask, parts: roadBatch(n).map((batch) => ({ batch, item: batch.add(at) })) };
    vents.set(i, kit.tiles[n].stacks.map(([sx, sz]) => [at.x + sx, at.z + sz]));
  };

  const dropLot = (i) => {
    const cur = lotAt[i];
    if (!cur) return;
    for (const p of cur.parts) p.batch.remove(p.item);
    lotAt[i] = null; chimneys.delete(i);
  };
  const syncLot = (i) => {
    const z = sim.zone[i], l = sim.level[i], cur = lotAt[i];
    if (!z) return dropLot(i);
    if (cur && cur.zone === z && cur.level === l) return;
    const ry = cur ? cur.ry : facing(i), variant = cur && cur.zone === z ? cur.variant : R.int(0, 99);
    dropLot(i);
    land.clear(i);
    const options = models.zone[z][l];
    const parts = place(options[variant % options.length], { x: worldX(i % N), y: LAND_Y, z: worldX((i / N) | 0), ry, instant: quiet });
    const g = options[variant % options.length];
    g.computeBoundingBox();
    lotAt[i] = { zone: z, level: l, ry, variant, parts, height: g.boundingBox.max.y };
    if (z === I_ && l === 3) chimneys.add(i);
    if (!quiet) { fx.dust(worldX(i % N), worldX((i / N) | 0)); if (R.chance(0.3)) engine.audio.sfx('build'); }
  };

  const syncCivic = ({ kind, i }) => {
    if (civicAt[i]) return;
    land.clear(i);
    const ry = kind === 'turbine' ? 0.6 : facing(i), x = worldX(i % N), z = worldX((i / N) | 0);
    civicAt[i] = batchFor(models.civic[kind]).add({ x, y: LAND_Y, z, ry, instant: quiet });
    if (kind === 'turbine') { const [hx, hz] = local(i, ry, 0, 0.6); turbines.push({ x: hx, y: LAND_Y + 7, z: hz, ry, a: R() * 6, item: rotorB.add({ x: hx, y: LAND_Y + 7, z: hz, ry, instant: true }) }); }
    if (!quiet) fx.dust(x, z);
  };

  // City blocks are built solid: an interior cell hemmed in by buildings gets one too.
  const fillBlocks = () => {
    for (let i = 0; i < N * N; i++) {
      const x = i % N, z = (i / N) | 0;
      if (infill[i] || sim.zone[i] || sim.road[i] || civicAt[i]) continue;
      const near = DIRS.map(([dx, dz]) => (inside(x + dx, z + dz) ? lotAt[id(x + dx, z + dz)] : null));
      if (!near.every(Boolean)) continue;
      land.clear(i);
      const options = models.zone[near[i % 4].zone][near[i % 4].level];
      infill[i] = place(options[i % options.length], { x: worldX(x), y: LAND_Y, z: worldX(z), ry: (i % 4) * Math.PI / 2, instant: quiet });
    }
  };

  let seen = -1;
  const sync = () => {
    if (sim.tick === seen) return;
    seen = sim.tick;
    // Roads first so buildings know which way to face; a new road also re-shapes its neighbours.
    for (const i of sim.roads) syncRoad(i);
    for (let i = 0; i < N * N; i++) if (sim.zone[i] || lotAt[i]) syncLot(i);
    for (const c of sim.civics) syncCivic(c);
    fillBlocks();
  };
  sync();
  quiet = false;

  // ---- town bounds drive the camera
  const town = { x: 0, z: 0, r: 30 };
  const measure = () => {
    let sx = 0, sz = 0, n = 0;
    for (const i of sim.roads) { sx += worldX(i % N); sz += worldX((i / N) | 0); n++; }
    town.x = sx / n; town.z = sz / n;
    let far = 0;
    for (const i of sim.roads) far = Math.max(far, Math.hypot(worldX(i % N) - town.x, worldX((i / N) | 0) - town.z));
    town.r = Math.max(30, far);
  };
  measure();
  const hallX = worldX(sim.center[0]), hallZ = worldX(sim.center[1]);
  const tc = () => [town.x, LAND_Y + 3, town.z];

  let follow = null;
  const shots = [
    orbit({ center: () => [town.x * 0.5, 0, town.z * 0.5], radius: () => 165 + town.r * 0.8, height: () => 75 + town.r * 0.5, speed: 0.045, start: 0.8, fov: 42 }),
    orbit({ center: tc, radius: () => town.r * 1.15 + 34, height: () => town.r * 0.6 + 26, speed: 0.06, start: 2.4, fov: 40 }),
    // glide down a main street beside the hall
    (t) => { const z = hallZ + 8, x = hallX - 46 + t * 3.6; return { pos: [x, LAND_Y + 1.7, z + 0.9], look: [x + 20, LAND_Y + 4.2, z - 0.3], fov: 68 }; },
    // ride along behind a car
    () => {
      follow = follow || cars.cars[0];
      if (!follow) return { pos: [hallX + 40, 30, hallZ + 40], look: [hallX, 3, hallZ] };
      const sn = Math.sin(follow.ry), cs = Math.cos(follow.ry);
      return { pos: [follow.wx - sn * 5, LAND_Y + 2.6, follow.wz - cs * 5], look: [follow.wx + sn * 8, LAND_Y + 1.8, follow.wz + cs * 8], fov: 62 };
    },
    orbit({ center: tc, radius: () => town.r * 0.55 + 22, height: 14, speed: -0.07, start: 4.2, fov: 50 }),
    orbit({ center: () => [land.lighthouse.x, 7, land.lighthouse.z], radius: 42, height: 12, speed: 0.08, start: 1, fov: 48 }),
    orbit({ center: tc, radius: () => town.r + 120, height: 20, speed: 0.035, start: 5.3, fov: 34 }),
  ];

  // ---- HUD and news
  const news = (t) => engine.hud.news(t);
  const MILESTONES = [100, 250, 500, 1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000];
  let reached = 0, lastUpgrade = 0;
  while (sim.pop >= MILESTONES[reached]) reached++;
  news('Settlers have landed. A town hall goes up.');

  return {
    shots,
    onEvent(e) {
      if (e.type === 'civic' && e.kind !== 'hall') { news('A new ' + CIVIC[e.kind].name + ' opens.'); engine.audio.sfx('good'); }
      else if (e.type === 'fire') { news(e.fought ? 'Fire! Crews are on the way.' : 'Fire! No station covers this block.'); engine.audio.sfx('alarm'); }
      else if (e.type === 'saved') news('Fire out. The building is saved.');
      else if (e.type === 'burned') news('A building burned down and will be rebuilt.');
      else if (e.type === 'upgrade' && e.level === 4 && engine.time - lastUpgrade > 12) { lastUpgrade = engine.time; news('A new tower tops out downtown.'); }
    },
    update(dt, t) {
      sync();
      measure();
      if (engine.director.i !== 3) follow = null;
      const fires = [];
      for (const i of sim.lots) if (sim.fire[i]) fires.push({ x: worldX(i % N), z: worldX((i / N) | 0), y: LAND_Y + (lotAt[i] ? lotAt[i].height * 0.8 : 2), fought: sim.fire[i] < 45 });
      for (const i of chimneys) if (R() < dt * 2.2 && lotAt[i]) { const [cx, cz] = local(i, lotAt[i].ry, 1.1, 1.3); fx.chimney(cx, LAND_Y + 3.6, cz); }
      for (const list of vents.values()) for (const [sx, sz] of list) if (R() < dt * 5) fx.steam(sx, LAND_Y + 0.55, sz);
      for (const r of turbines) { r.a += dt * 1.7; const mesh = rotorB.mesh; spin(mesh, r); }
      cars.update(dt);
      walkers.update(dt);
      fx.update(dt, t, fires);
      land.update(dt, t, night.value);
      while (sim.pop >= MILESTONES[reached]) news('Population passes ' + MILESTONES[reached++].toLocaleString('en-US') + '.');
      engine.hud.stats({
        Residents: sim.pop.toLocaleString('en-US'), Jobs: sim.jobs.toLocaleString('en-US'), Treasury: '$' + Math.round(sim.money).toLocaleString('en-US'),
        Mood: Math.round(sim.happiness * 100) + '%', Buildings: sim.lots.length, Time: String(Math.floor(engine.sky.hour)).padStart(2, '0') + ':' + String(Math.floor(engine.sky.hour % 1 * 6) * 10).padStart(2, '0'),
      });
    },
  };
}

const m4 = new THREE.Matrix4(), rz = new THREE.Matrix4();
function spin(mesh, r) {
  m4.makeRotationY(r.ry).multiply(rz.makeRotationZ(r.a)).setPosition(r.x, r.y, r.z);
  mesh.setMatrixAt(r.item.i, m4);
  mesh.instanceMatrix.needsUpdate = true;
}
