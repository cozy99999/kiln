// Tank driving, falling and standing on terrain or structures.
import { heightAt, blockAt } from './world.js';
import { G, DT } from './shell.js';

export function makeTank(side, spec, start, world) {
  const t = {
    side, spec, heading: side ? -1 : 1, x: start.x, z: start.z, y: 0, vy: 0, speed: 0, drive: 0,
    hp: spec.hp, gas: spec.gas, dead: false, tracks: false, fallFrom: null,
    aim: { yaw: 0, elev: Math.PI / 4, power: 0.75 },
  };
  t.y = surfaceAt(world, t.x, 60, t.z);
  return t;
}

// Highest solid thing at (x, z) at or below fromY.
export function surfaceAt(w, x, fromY, z) {
  const floor = heightAt(w, x, z);
  for (let y = fromY; y > floor; y -= 0.25) {
    const hit = blockAt(w, x, y, z);
    if (hit) return hit.g.y0 + (Math.floor((y - hit.g.y0) / hit.g.sy) + 1) * hit.g.sy;
  }
  return floor;
}

// Ground the hull rests on: the middle of three samples, so small holes are bridged.
export function support(w, t, x) {
  const s = [-2.2, 0, 2.2].map((d) => surfaceAt(w, x + d, t.y + 0.9, t.z)).sort((a, b) => a - b);
  return s[1];
}

// Returns fall height when the tank lands this tick, else 0.
export function stepTank(w, t, other) {
  const want = t.dead || t.gas <= 0 ? 0 : t.drive * t.spec.speed * (t.tracks ? 0.5 : 1);
  t.speed += Math.max(-6 * DT, Math.min(6 * DT, want - t.speed));
  if (t.speed && t.fallFrom === null) {
    const dx = t.speed * t.heading * DT, nx = t.x + dx, front = nx + Math.sign(dx) * 3.6;
    const blocked = Math.abs(nx) > 170 || support(w, t, nx) - t.y > Math.abs(dx) * 0.9 + 0.05 ||
      blockAt(w, front, t.y + 1.3, t.z) || heightAt(w, front, t.z) - t.y > 2.6 ||
      (Math.abs(nx - other.x) < 8 && Math.abs(t.z - other.z) < 3.5 && Math.abs(nx - other.x) < Math.abs(t.x - other.x));
    if (blocked) t.speed = 0;
    else {
      t.x = nx;
      t.gas = Math.max(0, t.gas - Math.abs(dx));
      if (!t.gas) t.speed = 0;
    }
  }
  const floor = support(w, t, t.x);
  if (t.fallFrom === null && t.y - floor < 0.35) { t.y = floor; return 0; }
  if (t.fallFrom === null) t.fallFrom = t.y;
  t.vy -= G * DT;
  t.y += t.vy * DT;
  if (t.y > floor) return 0;
  const drop = t.fallFrom - floor;
  t.y = floor; t.vy = 0; t.fallFrom = null;
  return drop;
}
