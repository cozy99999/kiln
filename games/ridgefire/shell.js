// Shell flight and hit tests. Shared by the game, the bot's planning and the aiming preview.
import { heightAt, blockAt } from './world.js';

export const G = 9.81, VMAX = 62, DT = 1 / 60, SPLASH = 5.5;
export const BOXES = [
  { part: 'hull', x: 3.4, y0: 0, y1: 1.6, z: 1.75 },
  { part: 'turret', x: 1.8, y0: 1.6, y1: 2.7, z: 1.4 },
];

export function aimDir(tank, aim = tank.aim) {
  const c = Math.cos(aim.elev);
  return [tank.heading * c * Math.cos(aim.yaw), Math.sin(aim.elev), tank.heading * c * Math.sin(aim.yaw)];
}

export function launch(tank, aim = tank.aim) {
  const d = aimDir(tank, aim), v = aim.power * VMAX;
  return { x: tank.x + d[0] * 4.5, y: tank.y + 2.2 + d[1] * 4.5, z: tank.z + d[2] * 4.5, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, age: 0, owner: tank.side };
}

function tankAt(tanks, s) {
  for (const t of tanks) {
    if (t.dead || (t.side === s.owner && s.age < 0.4)) continue;
    const dx = s.x - t.x, dy = s.y - t.y, dz = s.z - t.z;
    for (const b of BOXES)
      if (Math.abs(dx) <= b.x && dy >= b.y0 && dy <= b.y1 && Math.abs(dz) <= b.z) return { tank: t, part: b.part };
  }
  return null;
}

// Distance from a point to a tank's armour.
export function tankDistance(t, x, y, z) {
  let best = Infinity;
  for (const b of BOXES) {
    const dx = Math.max(0, Math.abs(x - t.x) - b.x), dy = Math.max(0, t.y + b.y0 - y, y - t.y - b.y1), dz = Math.max(0, Math.abs(z - t.z) - b.z);
    best = Math.min(best, Math.hypot(dx, dy, dz));
  }
  return best;
}

// Advance one tick. Returns null while flying, else {kind, x, y, z, tank?, part?}. kind: tank, block, ground, water, out.
export function stepShell(world, tanks, s) {
  s.vx += world.wind * DT;
  s.vy -= G * DT;
  const n = Math.max(1, Math.ceil((Math.hypot(s.vx, s.vy, s.vz) * DT) / 0.45)), h = DT / n;
  for (let i = 0; i < n; i++) {
    s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h; s.age += h;
    const at = (kind, more) => ({ kind, x: s.x, y: s.y, z: s.z, ...more });
    const t = tankAt(tanks, s);
    if (t) return at('tank', t);
    if (blockAt(world, s.x, s.y, s.z)) return at('block');
    if (world.water !== undefined && s.y < world.water && heightAt(world, s.x, s.z) < world.water) return at('water');
    if (Math.abs(s.x) > 260 || Math.abs(s.z) > 120 || s.y < -40) return at('out');
    if (s.y <= heightAt(world, s.x, s.z)) return at('ground');
  }
  return null;
}

// Fly a shot to its end. Used for planning and for the aim preview.
export function trace(world, tanks, tank, aim, { maxTime = 14, every = 0 } = {}) {
  const s = launch(tank, aim), path = [];
  for (let i = 0; i < maxTime / DT; i++) {
    const hit = stepShell(world, tanks, s);
    if (every && i % every === 0) path.push([s.x, s.y, s.z]);
    if (hit) return { ...hit, time: i * DT, path };
  }
  return { kind: 'out', x: s.x, y: s.y, z: s.z, time: maxTime, path };
}
