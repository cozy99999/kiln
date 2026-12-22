// Pure rules: squalls throw swimmers into the bay, the lighthouse beam finds them, the keeper's boat brings them home.
import { rng, hashNumbers } from '../../engine/rng.js';

export const HZ = 20, CAPACITY = 4;
export const ISLE = { x: 0, z: -30, r: 12 };
export const LIGHT = { x: -4, z: -33 };
export const DOCK = { x: 1.5, z: -12.5 };
const BAY = { x: 0, z: 2, r: 56 };
const SPEED = 10, TURN = 2.4;

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createSim(seed) {
  const R = rng(seed), dt = 1 / HZ;
  const rocks = [];
  for (let i = 0; i < 400 && rocks.length < 9; i++) {
    const rock = { x: R.range(-44, 44), z: R.range(-28, 46), r: R.range(2, 3.8) };
    if (dist(rock, BAY) < BAY.r - 6 && dist(rock, ISLE) > ISLE.r + 9 && dist(rock, DOCK) > 14 && rocks.every((o) => dist(o, rock) > o.r + rock.r + 11)) rocks.push(rock);
  }
  const obstacles = [...rocks, ISLE];
  const boat = { x: DOCK.x, z: DOCK.z, heading: 0, speed: 0, load: 0, unload: 0, goal: null, mode: 'waiting' };
  const sim = { tick: 0, events: [], rocks, boat, swimmers: [], saved: 0, lost: 0, storm: 0.4, beam: 0 };
  let nextSquall = 2 * HZ, ids = 0;

  const openWater = (p, margin) => dist(p, BAY) < BAY.r - 4 && obstacles.every((o) => dist(o, p) > o.r + margin);

  const squall = () => {
    let c;
    for (let i = 0; i < 100; i++) {
      c = { x: R.range(-48, 48), z: R.range(-30, 52) };
      if (openWater(c, 7) && dist(c, DOCK) > 18) break;
    }
    const n = R.int(1, sim.storm > 0.7 ? 4 : 2);
    for (let i = 0; i < n; i++) {
      let p = { x: c.x + R.range(-4, 4), z: c.z + R.range(-4, 4) };
      if (!openWater(p, 2)) p = { x: c.x, z: c.z };
      const life = R.range(24, 48);
      sim.swimmers.push({ id: ++ids, x: p.x, z: p.z, life, max: life, spotted: false, vx: R.range(-0.25, 0.25), vz: R.range(-0.25, 0.25), phase: R.range(0, 6.28) });
    }
    sim.events.push({ type: 'squall', n });
  };

  const drift = () => {
    for (let i = sim.swimmers.length - 1; i >= 0; i--) {
      const s = sim.swimmers[i];
      const nx = s.x + s.vx * dt * (0.5 + sim.storm), nz = s.z + s.vz * dt * (0.5 + sim.storm);
      if (openWater({ x: nx, z: nz }, 1.5)) { s.x = nx; s.z = nz; } else { s.vx = -s.vx; s.vz = -s.vz; }
      s.life -= dt;
      const bearing = Math.atan2(s.z - LIGHT.z, s.x - LIGHT.x);
      if (!s.spotted && (Math.abs(wrap(bearing - sim.beam)) < 0.1 || dist(s, boat) < 12)) { s.spotted = true; sim.events.push({ type: 'spotted', id: s.id }); }
      if (s.life <= 0) { sim.swimmers.splice(i, 1); sim.lost++; sim.events.push({ type: 'lost' }); }
    }
  };

  // Bot: fetch the best reachable swimmer; go home when full or when home is the better leg.
  const plan = () => {
    let best = null, score = Infinity;
    for (const s of sim.swimmers) {
      if (!s.spotted) continue;
      const d = dist(s, boat), slack = s.life - d / (SPEED * 0.8);
      const v = d + slack * 1.5 + (slack < 0 ? 500 : 0);
      if (v < score) { score = v; best = s; }
    }
    const full = boat.load >= CAPACITY;
    const goHome = full || (boat.load > 0 && (!best || dist(best, boat) > dist(boat, DOCK) + 8 * (CAPACITY - boat.load)));
    boat.goal = goHome ? DOCK : best || DOCK;
    boat.mode = goHome ? 'returning' : best ? 'rescuing' : 'waiting';
  };

  const sail = () => {
    const goal = boat.goal, d = dist(boat, goal);
    let dx = (goal.x - boat.x) / (d || 1), dz = (goal.z - boat.z) / (d || 1);
    for (const o of obstacles) {
      const od = dist(boat, o), gap = od - o.r;
      if (gap < 7) {
        const ax = (boat.x - o.x) / od, az = (boat.z - o.z) / od, w = Math.min(2.5, (7 - gap) / 4);
        // push away, and slide round on the side nearer the goal
        const side = -az * dx + ax * dz >= 0 ? 1 : -1;
        dx += ax * w * 0.7 - az * side * w; dz += az * w * 0.7 + ax * side * w;
      }
    }
    const err = wrap(Math.atan2(dz, dx) - boat.heading);
    boat.heading = wrap(boat.heading + Math.max(-TURN * dt, Math.min(TURN * dt, err)));
    const idle = boat.mode === 'waiting' && d < 2.5;
    const want = idle ? 0 : SPEED * Math.max(0.25, Math.cos(err)) * (1 - sim.storm * 0.2) * (goal === DOCK ? Math.min(1, 0.2 + d / 8) : Math.min(1, 0.45 + d / 8));
    boat.speed += (want - boat.speed) * 0.12;
    boat.x += Math.cos(boat.heading) * boat.speed * dt;
    boat.z += Math.sin(boat.heading) * boat.speed * dt;
    for (const o of obstacles) {
      const od = dist(boat, o), min = o.r + 0.8;
      if (od < min) { boat.x = o.x + (boat.x - o.x) / od * min; boat.z = o.z + (boat.z - o.z) / od * min; }
    }
  };

  sim.step = () => {
    sim.tick++;
    const time = sim.tick * dt;
    sim.storm = 0.58 + 0.42 * Math.sin(time * 6.283 / 80 - 1);
    sim.beam = wrap(time * 6.283 / 5);
    if (sim.tick >= nextSquall) {
      if (sim.swimmers.length < 8) squall();
      nextSquall = sim.tick + Math.round(R.range(9, 16) * (1.3 - sim.storm * 0.5) * HZ);
    }
    drift();
    plan();
    sail();
    for (let i = sim.swimmers.length - 1; i >= 0 && boat.load < CAPACITY; i--) {
      if (dist(sim.swimmers[i], boat) < 2.4) { sim.swimmers.splice(i, 1); boat.load++; sim.events.push({ type: 'aboard' }); }
    }
    if (boat.load && dist(boat, DOCK) < 3 && ++boat.unload >= HZ * 0.6) { boat.unload = 0; boat.load--; sim.saved++; sim.events.push({ type: 'saved', total: sim.saved }); }
  };

  sim.metrics = () => ({ saved: sim.saved, lost: sim.lost, aboard: boat.load, inWater: sim.swimmers.length, rate: +(sim.saved / Math.max(1, sim.saved + sim.lost)).toFixed(3), storm: +sim.storm.toFixed(2) });
  sim.invariants = () => {
    const out = [];
    if (![boat.x, boat.z, boat.heading].every(Number.isFinite)) out.push('boat position is not finite');
    if (boat.load < 0 || boat.load > CAPACITY) out.push('boat load ' + boat.load);
    if (dist(boat, BAY) > BAY.r + 6) out.push('boat left the bay');
    if (obstacles.some((o) => dist(boat, o) < o.r)) out.push('boat inside a rock');
    if (ids !== sim.saved + sim.lost + boat.load + sim.swimmers.length) out.push('a swimmer went missing from the books');
    return out;
  };
  sim.hash = () => hashNumbers([sim.tick, sim.saved, sim.lost, boat.x, boat.z, ...sim.swimmers.flatMap((s) => [s.x, s.z])]);
  return sim;
}
