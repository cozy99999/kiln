// Rules: two tanks take turns lobbing shells across a destructible battlefield.
// Side 0 is the player when a human is playing; otherwise the computer plays both.
import { rng, hashNumbers } from '../../engine/rng.js';
import { TANKS, LEVELS } from './levels.js';
import { makeWorld, heightAt } from './world.js';
import { launch, stepShell, trace, aimDir, DT } from './shell.js';
import { makeTank, stepTank } from './tank.js';
import { explode, hurt, kill } from './blast.js';
import { createBot } from './bot.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ENEMY = [0, 0, 1, 1, 2, 2]; // enemy tank class per level
export const LIMITS = { yaw: 0.5, elev: [0.03, 1.4], power: [0.15, 1] };

export function createSim(seed) {
  const R = rng(seed);
  const sim = {
    tick: 0, events: [], R, seed, level: 0, phase: 'aim', turn: 0, timer: 0, turns: 0, shotId: 0,
    stats: { shots: 0, hits: 0, damage: 0, matches: 0, blocks: 0, craters: 0 },
  };
  let bots = [], hpBefore = 0;

  // human: side 0 is driven by input. tankClass: index into TANKS for side 0.
  sim.load = (level, tankClass = ENEMY[level], human = false) => {
    sim.level = level; sim.human = human; sim.tankClass = tankClass;
    sim.world = makeWorld(level, seed);
    const start = LEVELS[level].start;
    sim.tanks = [tankClass, ENEMY[level]].map((c, side) => makeTank(side, TANKS[c], start[side], sim.world));
    bots = [createBot(R, 0.9), createBot(R, human ? 0.55 + level * 0.14 : 0.9)];
    sim.phase = 'aim'; sim.turn = 0; sim.turns = 0; sim.shell = null; sim.prediction = null; sim.lastShot = [null, null]; sim.winner = null;
    sim.events.push({ type: 'level', level });
    sim.events.push({ type: 'turn', side: 0 });
  };

  const isBot = (side) => side === 1 || !sim.human;

  sim.drive = (side, dir) => {
    const t = sim.tanks[side];
    t.drive = t.dead || sim.phase === 'over' ? 0 : Math.sign(dir);
  };
  sim.aim = (side, a) => {
    const t = sim.tanks[side];
    if (t.dead) return;
    if (a.yaw !== undefined) t.aim.yaw = clamp(a.yaw, -LIMITS.yaw, LIMITS.yaw);
    if (a.elev !== undefined) t.aim.elev = clamp(a.elev, ...LIMITS.elev);
    if (a.power !== undefined) t.aim.power = clamp(a.power, ...LIMITS.power);
  };
  sim.fire = (side) => {
    if (sim.phase !== 'aim' || side !== sim.turn || sim.tanks[side].dead) return false;
    const t = sim.tanks[side];
    sim.shell = launch(t);
    sim.prediction = trace(sim.world, sim.tanks, t, t.aim);
    sim.path = [[sim.shell.x, sim.shell.y, sim.shell.z]];
    sim.phase = 'flight'; sim.timer = 0; sim.shotId++; sim.stats.shots++;
    hpBefore = sim.tanks[1 - side].hp;
    sim.events.push({ type: 'fire', side, pos: [sim.shell.x, sim.shell.y, sim.shell.z], dir: aimDir(t) });
    return true;
  };

  const finish = (winner, cause) => {
    sim.phase = 'over'; sim.timer = 0; sim.winner = winner; sim.stats.matches++;
    sim.tanks.forEach((t) => (t.drive = 0));
    sim.events.push({ type: 'result', winner, cause });
  };
  const checkEnd = () => {
    if (sim.phase === 'over') return;
    const [a, b] = sim.tanks;
    if (a.dead || b.dead) finish(a.dead && b.dead ? null : a.dead ? 1 : 0, 'destroyed');
  };
  const land = (hit) => {
    const side = sim.turn, me = sim.tanks[side], foe = sim.tanks[1 - side];
    explode(sim, hit, sim.shell);
    const damage = hpBefore - foe.hp;
    if (damage > 0) sim.stats.hits++;
    sim.path.push([hit.x, hit.y, hit.z]);
    sim.lastShot[side] = {
      path: sim.path, pos: [hit.x, hit.y, hit.z], kind: hit.kind, damage,
      along: (hit.x - foe.x) * me.heading, wide: (hit.z - foe.z) * me.heading,
    };
    sim.shell = null; sim.phase = 'settle'; sim.timer = 0;
  };
  const nextTurn = () => {
    sim.turns++;
    // two computer players that cannot reach each other: judge on armour left
    if (!sim.human && sim.turns >= 30) {
      const [a, b] = sim.tanks;
      return finish(a.hp / a.spec.hp >= b.hp / b.spec.hp ? 0 : 1, 'judged');
    }
    sim.turn = 1 - sim.turn; sim.phase = 'aim'; sim.timer = 0;
    sim.events.push({ type: 'turn', side: sim.turn });
  };

  sim.step = () => {
    sim.tick++; sim.timer++;
    const w = sim.world;
    if (sim.phase === 'aim' && isBot(sim.turn)) bots[sim.turn].think(sim, sim.turn);
    for (const side of [0, 1]) {
      if (!isBot(side) || sim.phase === 'over') continue;
      if (sim.phase === 'flight' && side !== sim.turn) bots[side].react(sim, side);
      else sim.tanks[side].drive = 0;
    }
    for (const t of sim.tanks) {
      const drop = stepTank(w, t, sim.tanks[1 - t.side]);
      if (drop > 2) hurt(sim, t, (drop - 2) * 9, 'Fall');
      if (w.water !== undefined && t.y < w.water - 1.2) kill(sim, t, 'Sunk in the river');
    }
    if (sim.phase === 'flight') {
      const hit = stepShell(w, sim.tanks, sim.shell) || (sim.timer > 1200 ? { kind: 'out', x: sim.shell.x, y: sim.shell.y, z: sim.shell.z } : null);
      if (hit) land(hit);
      else if (sim.tick % 4 === 0) sim.path.push([sim.shell.x, sim.shell.y, sim.shell.z]);
    } else if (sim.phase === 'settle') {
      // wait for anything falling to land before judging
      if (sim.timer > 1.5 / DT && sim.tanks.every((t) => t.dead || t.fallFrom === null)) {
        checkEnd();
        if (sim.phase === 'settle') nextTurn();
      }
    } else if (sim.phase === 'over') {
      if (sim.timer > 7 / DT && !sim.human) sim.load((sim.level + 1) % LEVELS.length);
    } else checkEnd();
  };

  sim.metrics = () => ({ ...sim.stats, level: sim.level, turn: sim.turns, hp0: sim.tanks[0].hp, hp1: sim.tanks[1].hp });
  sim.invariants = () => {
    const bad = [];
    for (const t of sim.tanks) {
      if (!(t.hp >= 0 && t.hp <= t.spec.hp)) bad.push('hp out of range');
      if (!(t.gas >= 0)) bad.push('negative gas');
      if (!Number.isFinite(t.x + t.y)) bad.push('tank position not finite');
      else if (t.y < heightAt(sim.world, t.x, t.z) - 3) bad.push('tank under the ground');
    }
    if (sim.shell && !Number.isFinite(sim.shell.x + sim.shell.y + sim.shell.z)) bad.push('shell position not finite');
    return bad;
  };
  sim.hash = () => hashNumbers([sim.tick, sim.level, sim.turn, sim.world.version, ...sim.tanks.flatMap((t) => [t.x, t.y, t.hp, t.gas]), ...(sim.shell ? [sim.shell.x, sim.shell.y] : [])]);

  sim.load(0);
  return sim;
}
