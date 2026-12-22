// Headless gate: run the sim with no renderer. Invariants, determinism, goals, speed.
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { gameDir, config } from './common.mjs';

export async function test(name) {
  const cfg = await config(name), t = cfg.test;
  const { createSim } = await import(pathToFileURL(path.join(gameDir(name), 'sim.js')).href);
  const failures = [], rows = [];
  const random = Math.random, dateNow = Date.now;
  const trap = () => { throw new Error('simulation used Math.random/Date.now: use engine/rng.js'); };
  let ticks = 0, ms = 0;
  const run = (seed, check) => {
    const sim = createSim(seed);
    let mid = null;
    const start = performance.now();
    for (let i = 1; i <= t.ticks; i++) {
      sim.step(); sim.events.length = 0;
      if (i === Math.floor(t.ticks / 2)) mid = sim.metrics();
      if (check && i % (t.checkEvery || 100) === 0) for (const f of sim.invariants()) failures.push(`seed ${seed} tick ${i}: ${f}`);
      if (failures.length > 10) break;
    }
    ms += performance.now() - start; ticks += t.ticks;
    return { hash: sim.hash(), mid, end: sim.metrics() };
  };
  Math.random = trap; Date.now = trap;
  try {
    for (const seed of t.seeds) {
      const a = run(seed, true), b = run(seed, false);
      if (a.hash !== b.hash) failures.push(`seed ${seed}: not deterministic (${a.hash} vs ${b.hash})`);
      for (const g of t.goals) {
        const v = a.end[g.metric];
        if (g.min !== undefined && !(v >= g.min)) failures.push(`seed ${seed}: ${g.metric}=${v} below ${g.min}`);
        if (g.max !== undefined && !(v <= g.max)) failures.push(`seed ${seed}: ${g.metric}=${v} above ${g.max}`);
        if (g.minGain !== undefined && !(v - a.mid?.[g.metric] >= g.minGain)) failures.push(`seed ${seed}: ${g.metric} stalled (${a.mid?.[g.metric]} -> ${v})`);
      }
      rows.push({ seed, hash: a.hash, ...a.end });
    }
  } catch (e) {
    failures.push(e.stack.split('\n').slice(0, 4).join(' | '));
  } finally { Math.random = random; Date.now = dateNow; }
  return { ok: failures.length === 0, ticksPerSec: Math.round(ticks / (ms / 1000)), rows, failures: failures.slice(0, 12) };
}
