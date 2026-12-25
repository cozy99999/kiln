// Rules of Reedwind: a swordsman crosses the pampas valley, clears the camp, duels the leader.
import { rng, hashNumbers } from '../../engine/rng.js';
import { BOUNDS, SOLIDS, pathX, CAMP, ARENA } from './world.js';

export const DT = 1 / 60;
export const MOVES = {
  light1: { dur: 0.56, hit: 0.24, dmg: 22, chain: 0.34 },
  light2: { dur: 0.56, hit: 0.22, dmg: 24, chain: 0.34 },
  light3: { dur: 0.86, hit: 0.38, dmg: 38 },
  heavy: { dur: 1.1, hit: 0.6, dmg: 58 },
  parry: { dur: 0.5 }, roll: { dur: 0.72 }, hit: { dur: 0.36 },
};
const FOES = {
  bandit: { hp: 70, windup: 0.75, recover: 1.0, dmg: 14, speed: 2.9 },
  boss: { hp: 280, windup: 0.62, recover: 0.95, dmg: 20, speed: 3.2 },
};
const angleTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (e, to, rate) => { const d = wrap(to - e.yaw); e.yaw = wrap(e.yaw + Math.sign(d) * Math.min(Math.abs(d), rate * DT)); };

export function createSim(seed) {
  const R = rng(seed);
  const sim = { tick: 0, events: [], manual: false, react: 0.22, control: { mx: 0, mz: 0, sprint: false, attack: false, heavy: false, parry: false, roll: false } };
  let player, foes, phase, endT, wins = 0, deaths = 0, kills = 0, parries = 0;

  const emit = (type, data) => sim.events.push({ type, ...data });
  function foe(kind, x, z, group) {
    return { id: foes.length, kind, group, x, z, homeX: x, homeZ: z, yaw: Math.PI, hp: FOES[kind].hp, max: FOES[kind].hp, state: 'idle', t: 0, wait: R.range(0.4, 2), wind: FOES[kind].windup, heavy: false, combo: 0, side: R.chance(0.5) ? 1 : -1, moving: 0 };
  }
  function reset() {
    player = { x: pathX(0), z: 0, yaw: 0, hp: 100, state: 'free', t: 0, move: null, queued: false, struck: false, moving: 0, calm: 9 };
    foes = [];
    phase = 'road'; endT = 0;
    for (const z of [30, 46]) foes.push(foe('bandit', pathX(z) + R.range(-1.5, 1.5), z, z));
    foes.push(foe('bandit', pathX(46) + 2.4, 48, 46));
    for (const [dx, dz] of [[-4, -3], [4, -2], [-3, 4], [3.5, 3]]) foes.push(foe('bandit', CAMP.x + dx, CAMP.z + dz, 'camp'));
    foes.push(foe('boss', ARENA.x, ARENA.z + 4, 'boss'));
    emit('reset');
  }
  const alive = () => foes.filter((f) => f.state !== 'dead');

  function collide(e, r) {
    for (const [x, z, sr] of SOLIDS) {
      const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz), min = sr + r;
      if (d < min && d > 1e-4) { e.x = x + dx / d * min; e.z = z + dz / d * min; }
    }
    e.x = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, e.x));
    e.z = Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, e.z));
  }
  const step = (e, yaw, speed) => { e.x += Math.sin(yaw) * speed * DT; e.z += Math.cos(yaw) * speed * DT; };

  function nearest(from, range, cone) {
    let best = null, score = Infinity;
    for (const f of alive()) {
      const d = dist(from, f), a = Math.abs(wrap(angleTo(from, f) - from.yaw));
      if (d > range || a > cone) continue;
      if (d + a < score) { score = d + a; best = f; }
    }
    return best;
  }

  function start(name) {
    player.state = name.startsWith('light') ? 'light' : name;
    player.move = name; player.t = 0; player.queued = false; player.struck = false;
    emit('player', { move: name });
  }

  function hurtFoe(f, dmg, heavy) {
    const open = f.state === 'stagger' || f.state === 'recover';
    if (f.kind === 'boss' && !open && !heavy) { emit('clash', { x: f.x, z: f.z, id: f.id }); return; }
    if (f.state === 'stagger') dmg *= 1.6;
    f.hp -= dmg;
    emit('hit', { x: f.x, z: f.z, id: f.id, heavy });
    if (f.hp <= 0) {
      f.hp = 0; f.state = 'dead'; f.t = 0; kills++;
      player.hp = Math.min(100, player.hp + 14);
      emit('kill', { x: f.x, z: f.z, id: f.id });
    } else if (f.kind === 'bandit' || heavy) {
      if (f.state !== 'stagger') { f.state = 'flinch'; f.t = 0; emit('foe', { id: f.id, act: 'flinch' }); }
    }
  }

  function updatePlayer(c) {
    const p = player;
    p.t += DT; p.calm += DT; p.moving = 0;
    if (p.state === 'dead') return;
    const want = Math.hypot(c.mx, c.mz);
    const free = p.state === 'free';
    const late = !free && MOVES[p.move]?.chain && p.t > MOVES[p.move].chain;

    if (c.roll && (free || late || (p.state === 'parry' && p.t > 0.25))) {
      if (want > 0.1) p.yaw = Math.atan2(c.mx, c.mz);
      start('roll');
    } else if (c.parry && (free || late)) {
      const f = nearest(p, 5, Math.PI);
      if (f) p.yaw = angleTo(p, f);
      start('parry');
    } else if (c.attack || c.heavy) {
      const f = nearest(p, 4, free ? Math.PI * 0.75 : 1.4);
      if (free) { if (f) p.yaw = angleTo(p, f); start(c.heavy ? 'heavy' : 'light1'); }
      else if (p.state === 'light' && c.attack) p.queued = true;
    }
    if (p.state === 'light' && p.queued && p.move !== 'light3' && p.t > MOVES[p.move].chain) {
      const f = nearest(p, 4, 1.8);
      if (f) p.yaw = angleTo(p, f);
      start(p.move === 'light1' ? 'light2' : 'light3');
    }

    if (p.state === 'free') {
      if (want > 0.1) {
        const speed = (c.sprint ? 6.2 : 3.7) * Math.min(1, want);
        turn(p, Math.atan2(c.mx, c.mz), 12);
        step(p, Math.atan2(c.mx, c.mz), speed);
        p.moving = speed;
      }
    } else if (p.state === 'roll') {
      step(p, p.yaw, 6.6 * (1 - 0.6 * p.t / MOVES.roll.dur));
    } else {
      const m = MOVES[p.move];
      if (m.dmg) {
        const f = nearest(p, 3.2, 1.3);
        if (p.t < m.hit && (!f || dist(p, f) > 1.3)) step(p, p.yaw, p.state === 'heavy' ? 1.6 : 2.2);
        if (!p.struck && p.t >= m.hit) {
          p.struck = true;
          emit('swing', { heavy: p.state === 'heavy' });
          for (const e of alive()) {
            if (dist(p, e) < 2.3 && Math.abs(wrap(angleTo(p, e) - p.yaw)) < 1.15) hurtFoe(e, m.dmg, p.state === 'heavy');
          }
        }
      }
    }
    if (p.state !== 'free' && p.t >= MOVES[p.move].dur) { p.state = 'free'; p.move = null; p.t = 0; }
    collide(p, 0.35);
    if (p.calm > 4 && p.hp < 100) p.hp = Math.min(100, p.hp + 7 * DT);
  }

  function strike(f) {
    const p = player;
    emit('slash', { id: f.id, heavy: f.heavy });
    if (p.state === 'dead' || dist(f, p) > 2.5 || Math.abs(wrap(angleTo(f, p) - f.yaw)) > 1.2) return;
    if (p.state === 'roll' && p.t > 0.04 && p.t < 0.55) { emit('dodge', { x: p.x, z: p.z, id: f.id, heavy: f.heavy }); return; }
    if (p.state === 'parry' && p.t < 0.34 && !f.heavy) {
      parries++; f.state = 'stagger'; f.t = 0; f.combo = 0;
      emit('parry', { x: (p.x + f.x) / 2, z: (p.z + f.z) / 2, id: f.id });
      p.state = 'free'; p.move = null; p.t = 0;
      return;
    }
    const dmg = FOES[f.kind].dmg * (f.heavy ? 1.7 : 1);
    p.hp -= dmg;
    p.calm = 0;
    emit('hurt', { x: p.x, z: p.z, fx: f.x, fz: f.z, dmg });
    if (p.hp <= 0) { p.hp = 0; p.state = 'dead'; p.t = 0; deaths++; emit('death'); }
    else start('hit');
  }

  function updateFoes() {
    const p = player, live = alive();
    const attacking = () => live.filter((f) => f.state === 'windup').length;
    for (const f of foes) {
      f.t += DT; f.moving = 0;
      if (f.state === 'dead') continue;
      const spec = FOES[f.kind], d = dist(f, p), to = angleTo(f, p);
      if (f.state === 'idle') {
        const woke = p.state !== 'dead' && (d < (f.kind === 'boss' ? 12 : 11) || live.some((o) => o !== f && o.group === f.group && o.state !== 'idle'));
        if (woke) { f.state = 'approach'; f.t = 0; emit('foe', { id: f.id, act: 'wake' }); }
      } else if (p.state === 'dead') {
        f.state = 'idle';
      } else if (f.state === 'approach') {
        turn(f, to, 7);
        f.wait -= DT;
        const ring = f.kind === 'boss' ? 2.0 : 2.6 + (f.id % 3) * 0.5;
        const ready = f.wait <= 0 && attacking() < 1;
        const reach = ready ? 1.7 : ring;
        if (d > reach + 0.15) { step(f, to, spec.speed); f.moving = spec.speed; }
        else if (d < reach - 0.5) { step(f, to + Math.PI, 1.4); f.moving = -1.4; }
        else if (!ready) { step(f, to + f.side * Math.PI / 2, 0.9); f.moving = 0.9; }
        if (ready && d < 2.0) {
          f.state = 'windup'; f.t = 0;
          // no two cuts take the same time, so the blade has to be watched, not counted
          f.wind = spec.windup * R.range(0.7, 1.2);
          f.heavy = f.kind === 'boss' && R.chance(0.3);
          if (f.kind === 'boss' && !f.combo) f.combo = R.int(1, 3);
          emit('foe', { id: f.id, act: f.heavy ? 'heavy' : 'windup' });
        }
      } else if (f.state === 'windup') {
        const wind = f.wind * (f.heavy ? 1.55 : 1);
        if (f.t < wind - 0.18) turn(f, to, 5);
        else if (d > 1.5) { step(f, f.yaw, 4); f.moving = 4; }
        if (f.t >= wind) {
          f.state = 'recover'; f.t = 0;
          strike(f);
          if (f.state === 'recover') f.combo = Math.max(0, f.combo - 1);
        }
      } else if (f.state === 'recover') {
        if (f.combo > 0 && f.t > 0.4) { f.state = 'windup'; f.wind = spec.windup * R.range(0.7, 1.2); f.t = f.wind * 0.35; f.heavy = false; emit('foe', { id: f.id, act: 'windup', from: 0.35 }); }
        else if (f.t > spec.recover) { f.state = 'approach'; f.t = 0; f.wait = R.range(0.5, f.kind === 'boss' ? 1.4 : 2.6); f.side = R.chance(0.5) ? 1 : -1; }
      } else if (f.state === 'stagger') {
        if (f.t > 1.3) { f.state = 'approach'; f.t = 0; f.wait = R.range(0.3, 1); }
      } else if (f.state === 'flinch') {
        if (f.t > 0.42) { f.state = 'approach'; f.t = 0; f.wait = R.range(0.3, 1.2); }
      }
      collide(f, 0.35);
      for (const o of [p, ...live]) {
        if (o === f || o.state === 'dead') continue;
        const dx = f.x - o.x, dz = f.z - o.z, dd = Math.hypot(dx, dz);
        if (dd < 0.8 && dd > 1e-4) { f.x += dx / dd * (0.8 - dd) * 0.5; f.z += dz / dd * (0.8 - dd) * 0.5; }
      }
    }
  }

  // The bot reads a wind-up, waits its reaction time, then parries or rolls.
  function bot() {
    const c = { mx: 0, mz: 0, sprint: false, attack: false, heavy: false, parry: false, roll: false };
    const p = player;
    if (p.state === 'dead') return c;
    const live = alive();
    let target = null, best = Infinity;
    for (const f of live) { const d = dist(p, f) + (f.kind === 'boss' ? 100 : 0); if (d < best) { best = d; target = f; } }
    if (!target) return c;
    for (const f of live) {
      if (f.state !== 'windup' || dist(p, f) > 3) continue;
      const left = f.wind * (f.heavy ? 1.55 : 1) - f.t;
      if (f.t < sim.react) continue;
      if (f.heavy) { if (left < 0.3) { c.roll = true; c.mx = -Math.sin(angleTo(p, f)); c.mz = -Math.cos(angleTo(p, f)); } return c; }
      if (left < 0.2) { c.parry = true; return c; }
      if (left < 0.45) return c;
    }
    const d = dist(p, target), to = angleTo(p, target);
    if (d > 1.9) {
      const far = d > 14;
      const aimZ = far ? Math.min(p.z + 6, target.z) : target.z;
      const a = far ? Math.atan2(pathX(aimZ) - p.x, aimZ - p.z) : to;
      c.mx = Math.sin(a); c.mz = Math.cos(a);
      c.sprint = d > 20;
    } else {
      const open = target.state === 'stagger' || target.state === 'recover' || target.state === 'flinch';
      if (target.state === 'stagger' && p.state === 'free') c.heavy = true;
      else if (target.kind === 'bandit' || open) c.attack = true;
    }
    return c;
  }

  sim.step = () => {
    sim.tick++;
    const c = sim.manual ? sim.control : bot();
    updatePlayer(c);
    if (sim.manual) c.attack = c.heavy = c.parry = c.roll = false;
    updateFoes();
    const boss = foes[foes.length - 1];
    const next = boss.state === 'dead' ? 'won' : boss.state !== 'idle' ? 'duel' : player.z > CAMP.z - 16 ? 'camp' : 'road';
    if (next !== phase) { phase = next; if (next === 'won') wins++; emit('phase', { phase }); }
    if (phase === 'won' || player.state === 'dead') {
      endT += DT;
      if (endT > (phase === 'won' ? 9 : 4.5)) reset();
    }
  };
  sim.state = () => ({ player, foes, phase, endT });
  sim.metrics = () => ({ wins, deaths, kills, parries, hp: Math.round(player.hp), z: Math.round(player.z) });
  sim.invariants = () => {
    const bad = [];
    for (const e of [player, ...foes]) {
      if (!Number.isFinite(e.x + e.z + e.yaw + e.hp)) bad.push('not finite');
      if (e.x < BOUNDS.x0 - 1 || e.x > BOUNDS.x1 + 1 || e.z < BOUNDS.z0 - 1 || e.z > BOUNDS.z1 + 1) bad.push('out of bounds');
    }
    if (player.hp < 0 || player.hp > 100) bad.push('health out of range');
    return bad;
  };
  sim.hash = () => hashNumbers([sim.tick, wins, deaths, kills, player.x, player.z, player.hp, ...foes.flatMap((f) => [f.x, f.z, f.hp])]);
  foes = [];
  reset();
  return sim;
}
