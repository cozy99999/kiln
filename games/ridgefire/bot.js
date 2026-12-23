// Computer gunner. It plans with the same flight code the game uses, then adds aiming error that
// shrinks with every shot.
import { trace } from './shell.js';
import { tankDistance } from './shell.js';

const DEG = Math.PI / 180;
const ELEVS = [20, 30, 40, 48, 56, 65, 72];

export function plan(world, tanks, side) {
  const me = tanks[side], foe = tanks[1 - side];
  let best = null;
  for (const deg of ELEVS) {
    let lo = 0.2, hi = 1, yaw = 0;
    for (let i = 0; i < 9; i++) {
      const power = (lo + hi) / 2, aim = { yaw, elev: deg * DEG, power };
      const hit = trace(world, tanks, me, aim);
      const along = (hit.x - foe.x) * me.heading, wide = (hit.z - foe.z) * me.heading;
      const score = hit.tank === foe ? 0 : tankDistance(foe, hit.x, hit.y, hit.z) + 1 + (tankDistance(me, hit.x, hit.y, hit.z) < 7 ? 500 : 0);
      if (!best || score < best.score) best = { ...aim, score };
      // blocked low shots stop short: raise the power; overshoots lower it
      if (along < 0) lo = power; else hi = power;
      yaw -= Math.atan2(wide, Math.abs(foe.x - me.x)) * 0.8;
    }
    if (best.score === 0) break;
  }
  return best;
}

export function createBot(R, skill = 1) {
  let shots = 0, wait = 0, target = null, dodge = null;
  return {
    // Called every tick of its own turn.
    think(sim, side) {
      const t = sim.tanks[side];
      if (!target) {
        const p = plan(sim.world, sim.tanks, side);
        const err = (0.75 ** shots / skill);
        target = { yaw: p.yaw + R.range(-2.2, 2.2) * DEG * err, elev: p.elev + R.range(-1.5, 1.5) * DEG * err, power: p.power * (1 + R.range(-0.07, 0.07) * err) };
        wait = 150;
      }
      // swing the gun toward the solution, so the watcher can see it aim
      for (const k of ['yaw', 'elev', 'power']) t.aim[k] += (target[k] - t.aim[k]) * 0.05;
      if (--wait > 0) return;
      sim.aim(side, target);
      target = null; shots++;
      sim.fire(side);
    },
    // Called while the other side's shell is in the air: back away if it will land close.
    react(sim, side) {
      const t = sim.tanks[side];
      if (!dodge) {
        const hit = sim.prediction;
        const near = hit && tankDistance(t, hit.x, hit.y, hit.z) < 5;
        dodge = { at: sim.tick + R.int(30, 70), drive: near && t.gas > 8 && R.chance(Math.min(0.6, 0.25 * skill)) ? (R.chance(0.5) ? 1 : -1) : 0, shot: sim.shotId };
      }
      if (dodge.shot !== sim.shotId) dodge = null;
      else if (sim.tick > dodge.at && sim.tick < dodge.at + 110) t.drive = dodge.drive;
      else t.drive = 0;
    },
    reset() { target = null; dodge = null; },
  };
}
