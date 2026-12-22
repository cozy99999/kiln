// Tidewater: a town that governs itself. Pure logic, deterministic, no rendering.
import { rng, hashNumbers } from '../../engine/rng.js';
import { N, WATER, FOREST, id, inside, makeIsland } from './map.js';

export const R_ = 1, C_ = 2, I_ = 3;
export const POP = [0, 6, 16, 44, 120];
export const JOBS_C = [0, 4, 12, 34, 90];
export const JOBS_I = [0, 8, 20, 40, 40];
export const CIVIC = {
  hall:   { cost: 0, upkeep: 4, name: 'Town Hall' },
  park:   { cost: 120, upkeep: 1, name: 'park', radius: 6, value: 0.2 },
  school: { cost: 500, upkeep: 6, name: 'school', radius: 11, value: 0.16 },
  fire:   { cost: 450, upkeep: 6, name: 'fire station', radius: 13, value: 0.05 },
  turbine:{ cost: 380, upkeep: 2, name: 'wind turbine', power: 900 },
  tower:  { cost: 400, upkeep: 3, name: 'water tower', water: 2200 },
};
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function createSim(seed) {
  const R = rng(seed * 7919 + 1), map = makeIsland(seed);
  const size = N * N;
  const road = new Uint8Array(size), zone = new Uint8Array(size), level = new Uint8Array(size);
  const civic = new Array(size).fill(null), fire = new Uint16Array(size), value = new Float32Array(size);
  const sim = {
    tick: 0, events: [], map, road, zone, level, civic, fire, value,
    money: 9000, pop: 0, jobs: 0, happiness: 0.7, demand: [0, 1, 0.5, 0.5], power: [0, 0], water: [0, 0],
    fires: 0, burned: 0, roads: [], lots: [], civics: [],
    center: [N / 2, N / 2],
  };
  const emit = (type, x, z, extra) => sim.events.push({ type, x, z, ...extra });
  const free = (x, z) => inside(x, z) && map.flat[id(x, z)] && !road[id(x, z)] && !zone[id(x, z)] && !civic[id(x, z)];

  // ---- streets: grid of 4x4 blocks around the hall; cells on grid lines are road candidates.
  let ox = 0, oz = 0;
  const lineX = (x) => ((x - ox) % 4 + 4) % 4 === 0;
  const lineZ = (z) => ((z - oz) % 4 + 4) % 4 === 0;
  const planned = (x, z) => lineX(x) || lineZ(z);
  const buildable = (x, z) => inside(x, z) && map.flat[id(x, z)] && !civic[id(x, z)];

  const addRoad = (x, z) => {
    const i = id(x, z);
    if (road[i]) return;
    if (zone[i]) { zone[i] = level[i] = 0; sim.lots.splice(sim.lots.indexOf(i), 1); }
    road[i] = 1; sim.roads.push(i); sim.money -= 8;
    emit('road', x, z);
  };

  // Town hall: nearest flat block interior to the island centre.
  {
    let best = null;
    for (let z = 8; z < N - 8; z++)
      for (let x = 8; x < N - 8; x++) {
        let ok = true;
        for (let dz = -3; dz <= 3 && ok; dz++) for (let dx = -3; dx <= 3; dx++) if (!map.flat[id(x + dx, z + dz)]) { ok = false; break; }
        const d = Math.hypot(x - N / 2, z - N / 2);
        if (ok && (!best || d < best.d)) best = { x, z, d };
      }
    const b = best || { x: N / 2, z: N / 2 };
    ox = b.x - 2; oz = b.z - 2;
    sim.center = [b.x, b.z];
    for (let k = -2; k <= 2; k++) { addRoad(b.x + k, b.z - 2); addRoad(b.x + k, b.z + 2); addRoad(b.x - 2, b.z + k); addRoad(b.x + 2, b.z + k); }
    place('hall', id(b.x, b.z));
  }

  function place(kind, i) {
    civic[i] = kind; sim.money -= CIVIC[kind].cost;
    sim.civics.push({ kind, i });
    emit('civic', i % N, (i / N) | 0, { kind });
  }

  // Extend the street network by one straight segment toward the next grid junction.
  const extend = () => {
    const options = [];
    for (const i of sim.roads) {
      const x = i % N, z = (i / N) | 0;
      if (!lineX(x) || !lineZ(z)) continue;
      for (const [dx, dz] of DIRS) {
        const cells = [];
        for (let s = 1; s <= 4; s++) {
          const cx = x + dx * s, cz = z + dz * s;
          if (!buildable(cx, cz)) break;
          cells.push([cx, cz]);
          if (road[id(cx, cz)]) break;
        }
        if (cells.some(([cx, cz]) => !road[id(cx, cz)]) && cells.length >= 2) {
          const d = Math.hypot(x + dx * 3 - sim.center[0], z + dz * 3 - sim.center[1]);
          options.push({ cells, score: d + R() * 5 - (cells.length === 4 ? 3 : 0) });
        }
      }
    }
    if (!options.length) return false;
    options.sort((a, b) => a.score - b.score);
    for (const [x, z] of options[0].cells) addRoad(x, z);
    return true;
  };

  const roadside = (x, z) => DIRS.some(([dx, dz]) => inside(x + dx, z + dz) && road[id(x + dx, z + dz)]);
  const emptyLots = () => {
    const out = [];
    for (let z = 1; z < N - 1; z++)
      for (let x = 1; x < N - 1; x++) if (free(x, z) && !planned(x, z) && roadside(x, z)) out.push(id(x, z));
    return out;
  };

  const near = (i, type) => {
    const x = i % N, z = (i / N) | 0;
    let n = 0;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (inside(x + dx, z + dz) && type(id(x + dx, z + dz))) n++;
    return n;
  };
  const covered = (i, kind) => sim.civics.some((c) => c.kind === kind && Math.hypot(c.i % N - i % N, ((c.i / N) | 0) - ((i / N) | 0)) <= CIVIC[kind].radius);

  const revalue = () => {
    for (const i of sim.lots) {
      const x = i % N, z = (i / N) | 0;
      const d = Math.hypot(x - sim.center[0], z - sim.center[1]);
      let v = 0.62 - d / 46;
      v += Math.min(0.2, near(i, (j) => map.type[j] === WATER) * 0.03);
      v += Math.min(0.08, near(i, (j) => map.type[j] === FOREST && !road[j] && !zone[j]) * 0.01);
      for (const k of ['park', 'school', 'fire']) if (covered(i, k)) v += CIVIC[k].value;
      if (zone[i] !== I_) v -= Math.min(0.35, near(i, (j) => zone[j] === I_) * 0.035);
      value[i] = Math.max(0, Math.min(1, v));
    }
  };

  // ---- the mayor: one decision every few ticks.
  const civicSpot = (kind) => {
    const spots = emptyLots();
    if (!spots.length) return -1;
    let best = -1, bs = -Infinity;
    for (let k = 0; k < Math.min(60, spots.length); k++) {
      const i = R.pick(spots), x = i % N, z = (i / N) | 0;
      const d = Math.hypot(x - sim.center[0], z - sim.center[1]);
      let s = R() * 2;
      if (CIVIC[kind].radius) s += sim.lots.filter((j) => !covered(j, kind) && Math.hypot(j % N - x, ((j / N) | 0) - z) <= CIVIC[kind].radius).length - d * 0.05;
      else s += d;
      if (s > bs) { bs = s; best = i; }
    }
    return best;
  };
  const want = () => {
    const [ps, pd] = sim.power, [ws, wd] = sim.water, lots = sim.lots.length;
    if (pd > ps * 0.85) return 'turbine';
    if (wd > ws * 0.85) return 'tower';
    for (const [kind, per] of [['park', 14], ['fire', 55], ['school', 60]]) {
      const have = sim.civics.filter((c) => c.kind === kind).length;
      if (lots > per * (have + 0.4) && sim.lots.some((j) => !covered(j, kind))) return kind;
    }
    return null;
  };

  const govern = () => {
    const kind = want();
    if (kind && sim.money >= CIVIC[kind].cost) { const i = civicSpot(kind); if (i >= 0) return place(kind, i); }
    const spots = emptyLots();
    if (spots.length < 14 && sim.money > 90) extend();
    const [, r, c, ind] = sim.demand;
    const best = Math.max(r, c, ind);
    if (best < 0.08 || !spots.length || sim.money < 40) return;
    const z = best === r ? R_ : best === c ? C_ : I_;
    let pick = -1, ps = -Infinity;
    for (let k = 0; k < Math.min(40, spots.length); k++) {
      const i = R.pick(spots), x = i % N, zz = (i / N) | 0;
      const d = Math.hypot(x - sim.center[0], zz - sim.center[1]);
      const ind3 = near(i, (j) => zone[j] === I_), res = near(i, (j) => zone[j] === R_);
      const s = (z === I_ ? d * 0.35 + ind3 * 2 - res : z === C_ ? -d : -d * 0.4 - ind3 * 1.5) + R() * 3;
      if (s > ps) { ps = s; pick = i; }
    }
    if (pick < 0) return;
    zone[pick] = z; level[pick] = 1; sim.lots.push(pick); sim.money -= 30;
    emit('build', pick % N, (pick / N) | 0);
  };

  // Upgrade: demand + land value + utilities decide who grows taller.
  const develop = () => {
    for (let k = 0; k < 3 && sim.lots.length; k++) {
      const i = R.pick(sim.lots), z = zone[i], lv = level[i];
      if (lv >= (z === I_ ? 3 : 4) || fire[i]) continue;
      const need = z === I_ ? [0, 0.1, 0.15] : [0, 0.28, 0.55, 0.8];
      if (value[i] < need[lv] || sim.demand[z] < -0.15 || sim.power[0] < sim.power[1] || sim.water[0] < sim.water[1]) continue;
      if (R() > 0.25 + sim.happiness * 0.3) continue;
      level[i] = lv + 1;
      emit('upgrade', i % N, (i / N) | 0, { level: lv + 1 });
    }
  };

  const census = () => {
    let pop = 0, jc = 0, ji = 0, pd = 0, happy = 0, homes = 0;
    for (const i of sim.lots) {
      const z = zone[i], l = level[i];
      if (z === R_) { pop += POP[l]; happy += 0.35 + value[i] * 0.75; homes++; }
      else if (z === C_) jc += JOBS_C[l]; else ji += JOBS_I[l];
      pd += 2 + l * l;
    }
    sim.pop = pop; sim.jobs = jc + ji;
    const work = pop * 0.55;
    sim.demand = [0,
      Math.max(-1, Math.min(1, (sim.jobs * 1.15 + 60 - work) / (work + 60))),
      Math.max(-1, Math.min(1, (pop * 0.26 + 8 - jc) / (jc + 40))),
      Math.max(-1, Math.min(1, (pop * 0.27 + 10 - ji) / (ji + 40)))];
    const count = (k) => sim.civics.filter((c) => c.kind === k).length;
    sim.power = [220 + count('turbine') * CIVIC.turbine.power, pd];
    sim.water = [300 + count('tower') * CIVIC.tower.water, pop * 0.7 + sim.jobs * 0.3];
    const short = (sim.power[0] < pd ? 0.2 : 0) + (sim.water[0] < sim.water[1] ? 0.2 : 0);
    sim.happiness = Math.max(0, Math.min(1, (homes ? happy / homes : 0.75) - short - sim.fires * 0.01));
  };

  const budget = () => {
    const upkeep = sim.civics.reduce((s, c) => s + CIVIC[c.kind].upkeep, 0) + sim.roads.length * 0.04;
    sim.money += sim.pop * 0.025 + sim.jobs * 0.02 + 40 - upkeep * 1.5;
  };

  const blaze = () => {
    if (sim.tick % 90 === 0 && sim.lots.length > 25 && R.chance(0.45)) {
      const i = R.pick(sim.lots);
      if (!fire[i]) { const fought = covered(i, 'fire'); fire[i] = fought ? 45 : 130; emit('fire', i % N, (i / N) | 0, { fought }); }
    }
    let n = 0;
    for (const i of sim.lots) {
      if (!fire[i]) continue;
      n++;
      if (--fire[i] > 0) continue;
      const x = i % N, z = (i / N) | 0;
      if (covered(i, 'fire')) emit('saved', x, z);
      else { level[i] = 1; sim.burned++; emit('burned', x, z); }
    }
    sim.fires = n;
  };

  sim.step = () => {
    sim.tick++;
    if (sim.tick % 7 === 0) govern();
    if (sim.tick % 9 === 0) develop();
    blaze();
    if (sim.tick % 10 === 0) { revalue(); census(); }
    if (sim.tick % 20 === 0) budget();
  };

  sim.metrics = () => {
    const tall = sim.lots.filter((i) => level[i] >= 3 && zone[i] !== I_).length;
    return {
      pop: sim.pop, jobs: sim.jobs, money: Math.round(sim.money), happiness: +sim.happiness.toFixed(2),
      roads: sim.roads.length, buildings: sim.lots.length, towers: tall,
      homes: sim.lots.filter((i) => zone[i] === R_).length, shops: sim.lots.filter((i) => zone[i] === C_).length,
      works: sim.lots.filter((i) => zone[i] === I_).length, civics: sim.civics.length, burned: sim.burned,
    };
  };
  sim.invariants = () => {
    const bad = [];
    if (!Number.isFinite(sim.money) || !Number.isFinite(sim.pop)) bad.push('non-finite economy');
    for (const i of sim.lots) {
      if (road[i] || civic[i]) { bad.push('lot overlaps road/civic at ' + i); break; }
      if (!map.flat[i]) { bad.push('lot on unbuildable tile ' + i); break; }
    }
    if (new Set(sim.lots).size !== sim.lots.length) bad.push('duplicate lot');
    return bad;
  };
  sim.hash = () => hashNumbers([sim.tick, sim.money, sim.pop, ...sim.roads, ...sim.lots.map((i) => i * 16 + zone[i] * 8 + level[i])]);

  revalue(); census();
  return sim;
}
