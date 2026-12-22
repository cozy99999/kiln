// Pure game logic: no DOM, no three.js, no Math.random. A bot plays it.
import { createPhysics } from '../../engine/physics.js';
import { rng, hashNumbers } from '../../engine/rng.js';

const physicsFactory = () => createPhysics({ hz: 60 });
const spare = [];
for (let i = 0; i < 8; i++) spare.push(await physicsFactory()); // createSim stays synchronous

export function createSim(seed) {
  const R = rng(seed), phys = spare.pop();
  if (!phys) throw new Error('out of preallocated worlds');
  phys.staticBox([0, -0.5, 0], [14, 1, 10]);
  const sim = { tick: 0, level: 0, toppled: 0, shots: 0, events: [], crates: [], balls: [] };
  const clear = () => {
    for (const o of [...sim.crates, ...sim.balls]) phys.world.removeRigidBody(o.body);
    sim.crates = []; sim.balls = [];
  };
  const nextLevel = () => {
    clear(); sim.level++; sim.shots = 0;
    const base = 3 + R.int(3);
    for (let row = 0; row < base; row++)
      for (let c = 0; c < base - row; c++) {
        const p = [(c - (base - row - 1) / 2) * 1.05, 0.5 + row, 0];
        sim.crates.push({ body: phys.dynamicBox(p, [1, 1, 1], 0.6), y: p[1], down: false, hue: R.int(3) });
      }
    sim.events.push({ type: 'level', level: sim.level });
  };
  const fire = () => {
    const standing = sim.crates.filter((c) => !c.down);
    if (!standing.length || sim.shots >= 6) return nextLevel();
    const t = R.pick(standing).body.translation(), from = [R.range(-6, 6), 2, 12], T = 0.7;
    const body = phys.dynamicBall(from, 0.45, 2.5);
    body.setLinvel({ x: (t.x - from[0]) / T, y: (t.y - from[1]) / T + 4.9 * T, z: (t.z - from[2]) / T }, true);
    sim.balls.push({ body }); sim.shots++;
    sim.events.push({ type: 'shot' });
  };
  nextLevel();

  sim.step = () => {
    sim.tick++;
    if (sim.tick % 120 === 100) fire();
    phys.step();
    for (const c of sim.crates) {
      if (!c.down && c.body.translation().y < c.y - 0.6) { c.down = true; sim.toppled++; }
    }
  };
  sim.metrics = () => ({ level: sim.level, toppled: sim.toppled, standing: sim.crates.filter((c) => !c.down).length });
  sim.invariants = () => [...sim.crates, ...sim.balls].some((o) => !Number.isFinite(o.body.translation().y)) ? ['a body has a non-finite position'] : [];
  sim.hash = () => hashNumbers([sim.tick, sim.toppled, ...sim.crates.flatMap((c) => Object.values(c.body.translation()))]);
  return sim;
}
