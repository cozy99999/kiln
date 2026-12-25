// Race logic, pure and seeded. Every car, yours included, is driven through the same five controls.
import { rng, hashNumbers } from '../../engine/rng.js';
import { track, HALF, GRIP } from './track.js';

const DT = 1 / 60, G = 9.81;
export const LAPS = 3;
export const TOP = 66;                       // flat-road top speed, m/s
export const NITRO_TOP = 1.24;
const POWER = 17, NITRO = 15, BRAKE = 26, LENGTH = 4.4, WIDTH = 2.1, WALL = HALF - 1.1;
const ASSIST = 0.66;                         // share of every bend the car follows by itself
const TURN = 5.5;                            // how quickly the nose answers the wheel, 1/s
const DRIFT_GRIP = 1.5;                      // a drift holds a tighter line than the tyres alone
export const RIVALS = [
  { name: 'VOSS', paint: '#e8e9ec', corner: 0.93, top: 0.975, err: 0.07 },
  { name: 'IBARRA', paint: '#f2a50f', corner: 0.91, top: 0.97, err: 0.08 },
  { name: 'KWAN', paint: '#0fae8c', corner: 0.89, top: 0.96, err: 0.1 },
  { name: 'MORROW', paint: '#15181d', corner: 0.87, top: 0.95, err: 0.12 },
  { name: 'PIKE', paint: '#5b35d6', corner: 0.84, top: 0.955, err: 0.16 },
];
export const YOU = { name: 'YOU', paint: '#c80f1e', corner: 1.0, top: 1, err: 0 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const idle = () => ({ steer: 0, gas: false, brake: false, drift: false, nitro: false });
/** Heading (radians off the road) that full lock asks for at speed v. */
const lock = (v) => Math.min(0.42, 10.5 / Math.max(1, v));

/** Highest speed from which the car can still slow to each coming corner's limit (times f). */
export function safeSpeed(s, f = 1, lead = 0) {
  let best = 999;
  const at = Math.floor(s + lead);
  for (let ds = 0; ds <= 130; ds += 3) {
    const i = track.wrap(at + ds), v = track.limit[i] * f;
    const brake = Math.max(8, BRAKE + G * track.slope[i]);
    best = Math.min(best, Math.sqrt(v * v + 2 * brake * ds));
  }
  return best;
}

/** 0 keep it pinned, 1 get ready, 2 brake: early enough for a person's reaction time. */
export const pace = (p, v) => (v > safeSpeed(p, 1.12, v * 0.35) ? 2 : v > safeSpeed(p, 1.06, v * 0.7) ? 1 : 0);

export function createSim(seed, { pilot = 'bot', delay = 0.3 } = {}) {
  const R = rng(seed);
  const sim = { tick: 0, events: [], cars: [], phase: 'countdown', clock: -3, input: idle(), human: false, races: 0, crashes: 0, passes: 0, style: 0, best: 0, results: [] };
  let finishedFor = 0, queue = [];

  const reset = () => {
    sim.phase = 'countdown'; sim.clock = -3.5; sim.results = []; sim.crashes = 0; sim.passes = 0; sim.style = 0; finishedFor = 0; queue = [];
    sim.cars = [...RIVALS, YOU].map((c, i) => ({
      ...c, you: c === YOU, p: -10 - i * 7, v: 0, d: i % 2 ? 3 : -3, h: 0, yaw: 0, wheel: 0, slip: 0, drifting: 0, driftFor: 0, driftGain: 0,
      nitro: c === YOU ? 0.35 : 0.2, boosting: false, draft: 0, scrape: 0, hit: 0, gas: false, brake: false, near: {},
      lap: 0, lapStart: 0, lapTimes: [], time: 0, done: false, mistake: 0, form: 0.99 + R() * 0.02,
    }));
    sim.events.push({ type: 'reset' });
  };

  /** A person takes the wheel (or races again). Returns true when it began a race. */
  sim.start = () => {
    if (sim.human && !(sim.phase === 'finished' && finishedFor > 1.5)) return false;
    sim.human = true; reset(); return true;
  };
  sim.setInput = (i) => Object.assign(sim.input, i);
  sim.player = () => sim.cars[sim.cars.length - 1];
  sim.standings = () => [...sim.cars].sort((a, b) => (a.done && b.done ? a.time - b.time : a.done ? -1 : b.done ? 1 : b.p - a.p));
  sim.place = () => sim.standings().indexOf(sim.player()) + 1;

  const gapTo = (c, o) => (((o.p - c.p) % track.length) + track.length) % track.length;

  /** The driver every car has until a person takes over: reads the road, returns the controls. */
  const bot = (c, ahead, gap) => {
    const i = track.wrap(Math.floor(c.p)), out = idle();
    const safe = safeSpeed(c.p, c.corner * (c.mistake > 0 ? 1.12 : 1), c.v * 0.05);
    const cruise = c.done ? 30 : 999;
    out.gas = c.v < Math.min(safe, cruise);
    out.brake = c.v > Math.min(safe, cruise) + 1.5;
    const bend = track.curve[track.wrap(i + Math.round(10 + c.v * 0.5))];
    let lane = clamp(bend * 45, -1, 1) * (HALF - 3);
    if (ahead && gap < 9 + c.v * 0.35 && Math.abs(ahead.d - lane) < 2.8 && ahead.v < c.v + 6) lane = ahead.d + (ahead.d > 0 ? -3.4 : 3.4);
    const need = c.v * track.curve[i] * (1 - ASSIST) / (TURN * lock(c.v));
    out.steer = clamp(need + (lane - c.d) * 0.22 - c.h * 1.6, -1, 1);
    const k = track.curve[i];
    out.drift = !c.done && c.v > 22 && c.v > track.limit[i] * 0.86 && out.steer * k > 0 && Math.abs(out.steer) > 0.25;
    out.nitro = !c.done && c.nitro > (c.boosting ? 0.02 : 0.45) && safe > c.v + (c.boosting ? 3 : 12) && c.v > 20;
    return out;
  };

  const drive = (c) => {
    const i = track.wrap(Math.floor(c.p)), k = track.curve[i], lim = track.limit[i];
    let ahead = null, gap = 1e9;
    for (const o of sim.cars) if (o !== c) { const g = gapTo(c, o); if (g < gap) { gap = g; ahead = o; } }
    c.mistake = Math.max(0, c.mistake - DT);
    if (!c.you && c.mistake === 0 && sim.tick % 90 === 0 && R() < c.err * 0.5) c.mistake = 1.6;

    let ctl;
    if (c.you && sim.human && !c.done) ctl = sim.input;
    else if (c.you && pilot === 'floor') ctl = { ...idle(), gas: true };
    else {
      ctl = bot(c, ahead, gap);
      if (c.you && delay > 0) { queue.push(ctl); ctl = queue.length > delay / DT ? queue.shift() : { ...idle(), gas: true }; } // a person's reaction time
    }
    c.gas = ctl.gas && !ctl.brake; c.brake = ctl.brake;
    c.wheel += (ctl.steer - c.wheel) * (Math.abs(ctl.steer) < Math.abs(c.wheel) ? 0.2 : 0.13);

    // a drift starts with the handbrake and some lock, and lasts while both are held
    const want = ctl.drift && c.v > 16 && Math.abs(c.wheel) > (c.drifting ? 0.08 : 0.22);
    if (want && !c.drifting) { c.drifting = Math.sign(c.wheel); c.driftFor = 0; c.driftGain = 0; }
    if (!want && c.drifting) {
      if (c.you && c.driftFor > 0.6) { const pts = Math.round(c.driftGain * 1000); sim.style += pts; sim.events.push({ type: 'drift', points: pts, t: c.driftFor }); }
      c.drifting = 0;
    }
    if (c.drifting) c.driftFor += DT;
    const wantSlip = c.drifting ? c.drifting * (0.3 + 0.26 * Math.min(1, c.driftFor * 1.6) + 0.12 * c.wheel * c.drifting) : 0;
    c.slip += (wantSlip - c.slip) * (c.drifting ? 0.07 : 0.09);

    // slipstream
    const tow = ahead && gap > 4 && gap < 30 && Math.abs(ahead.d - c.d) < 2.2 && c.v > 25;
    c.draft = clamp(c.draft + (tow ? DT * 2 : -DT), 0, 1);
    // nitro is earned: by drifting, by following close, by passing close
    if (c.drifting) { const g = 0.3 * DT * Math.min(1, Math.abs(c.slip) / 0.4) * Math.min(1, c.v / 40); c.nitro += g; c.driftGain += g; }
    if (tow) c.nitro += 0.07 * DT;
    const wasBoost = c.boosting;
    c.boosting = ctl.nitro && c.nitro > (c.boosting ? 0 : 0.08) && !c.brake;
    if (c.boosting) c.nitro -= 0.34 * DT;
    c.nitro = clamp(c.nitro, 0, 1);
    if (c.boosting && !wasBoost) sim.events.push({ type: 'nitro', you: c.you });

    let top = TOP * c.top * c.form * (1 + 0.08 * c.draft) * (c.boosting ? NITRO_TOP : 1);
    if (!c.you) { // gentle catch-up, so the pack stays in sight
      const lead = c.p - sim.player().p;
      top *= lead > 0 ? 1 - 0.12 * Math.min(1, lead / 110) : 1 + 0.045 * Math.min(1, -lead / 120);
    }
    let a = c.brake ? -BRAKE : c.gas ? (POWER + (c.boosting ? NITRO : 0)) * (1 - (c.v / top) ** 2) : -3 - c.v * 0.05;
    a -= G * track.slope[i] * 0.7;
    if (c.drifting) a -= 2.2 + 3 * Math.abs(c.slip);

    // Too fast for the bend: the car runs wide, more the faster it is, until the rail stops it.
    const grip = c.drifting && c.drifting * k > 0 ? DRIFT_GRIP : 1.12;
    const load = c.v * c.v * Math.abs(k) / (GRIP * grip), held = load > 1 ? 1 / load : 1;
    c.over = Math.max(0, load - 1);
    if (load > 1) a -= 9 * Math.min(1.5, load - 1);
    const turn = TURN * (c.wheel * lock(c.v) - c.h) + c.v * k * ASSIST * held;
    c.h = clamp(c.h + (turn - c.v * k) * DT, -0.6, 0.6);
    c.v = clamp(c.v + a * DT, 0, TOP * 1.4);
    c.d += c.v * Math.sin(c.h) * DT;
    c.p += c.v * Math.cos(c.h) * DT;
    c.yaw = c.h + c.slip;

    // the rail: a glancing touch scrapes along it, a square hit costs real speed
    c.hit = Math.max(0, c.hit - DT * 2);
    c.scrape = Math.max(0, c.scrape - DT * 5);
    if (Math.abs(c.d) > WALL) {
      const side = Math.sign(c.d), into = c.v * Math.sin(c.h) * side;
      c.d = side * WALL;
      if (into > 0) {
        if (into > 4.5 && c.hit < 0.2) {
          c.v *= clamp(1 - into * 0.028, 0.55, 1); c.hit = Math.min(1, into / 10);
          if (c.you) sim.crashes++;
          sim.events.push({ type: 'crash', you: c.you, side, force: c.hit });
        }
        c.h = 0;
        c.v -= c.v * 0.35 * DT;
        c.scrape = 1; c.scrapeSide = side;
      }
    }
    // passing close at speed pays
    if (c.you && sim.phase === 'race') for (const o of sim.cars) {
      if (o === c) continue;
      const lead = c.p - o.p, was = c.near[o.name];
      if (was !== undefined && was < 0 && lead >= 0) {
        sim.passes++;
        const close = Math.abs(o.d - c.d) < 3.3 && c.v > 25;
        if (close) { c.nitro = Math.min(1, c.nitro + 0.15); sim.style += 150; }
        sim.events.push({ type: 'pass', name: o.name, close });
      }
      c.near[o.name] = lead;
    }
  };

  const bump = () => {
    for (let i = 0; i < sim.cars.length; i++) for (let j = i + 1; j < sim.cars.length; j++) {
      let a = sim.cars[i], b = sim.cars[j];
      let g = (((b.p - a.p) % track.length) + track.length) % track.length;
      if (g > track.length / 2) { [a, b] = [b, a]; g = track.length - g; }   // b is now in front
      const dd = b.d - a.d;
      if (g >= LENGTH || Math.abs(dd) >= WIDTH) continue;
      const side = dd > 0 || (dd === 0 && i % 2) ? 1 : -1, push = (WIDTH - Math.abs(dd)) * 0.5;
      a.d = Math.max(-WALL, Math.min(WALL, a.d - side * push));
      b.d = Math.max(-WALL, Math.min(WALL, b.d + side * push));
      if (a.h * side > 0) a.h *= 0.8;         // neither keeps steering into the other
      if (b.h * side < 0) b.h *= 0.8;
      if (g > 1.6 && a.v > b.v) {             // nose into tail
        const m = (a.v + b.v) / 2;
        if (a.v - b.v > 6 && (a.you || b.you)) sim.events.push({ type: 'bump', p: b.p, d: (a.d + b.d) / 2 });
        a.v = m - 0.8; b.v = m + 0.4;
        a.p -= (LENGTH - g) * 0.2;
      }
    }
  };

  const laps = (c) => {
    if (c.done) return;
    const lap = Math.floor(c.p / track.length) + 1;
    if (c.p < 0 || lap <= c.lap) return;
    if (c.lap > 0) {
      const t = sim.clock - c.lapStart;
      c.lapTimes.push(t);
      if (c.you && (!sim.best || t < sim.best)) sim.best = t;
      if (c.you) sim.events.push({ type: 'lap', lap, t });
    }
    c.lap = lap; c.lapStart = sim.clock;
    if (lap > LAPS) {
      c.done = true; c.time = sim.clock;
      sim.results.push(c.name);
      if (c.you) { sim.phase = 'finished'; sim.races++; sim.finalPlace = sim.results.length; sim.events.push({ type: 'finish', place: sim.results.length, time: c.time }); }
    }
  };

  reset();
  sim.step = () => {
    sim.tick++;
    const was = sim.clock;
    sim.clock += DT;
    if (sim.phase === 'countdown') {
      if (Math.ceil(-sim.clock) !== Math.ceil(-was) && sim.clock < 0 && sim.clock > -3) sim.events.push({ type: 'count', n: Math.ceil(-sim.clock) });
      if (sim.clock >= 0) { sim.phase = 'race'; sim.events.push({ type: 'go' }); }
      return;
    }
    for (const c of sim.cars) drive(c);
    bump();
    for (const c of sim.cars) laps(c);
    if (sim.phase === 'finished') {
      finishedFor += DT;
      if (!sim.human && finishedFor > 8) reset();
    }
  };
  sim.metrics = () => {
    const c = sim.player();
    return { phase: sim.phase, time: +Math.max(0, c.done ? c.time : sim.clock).toFixed(1), lap: c.lap, place: sim.place(), speed: Math.round(c.v), nitro: +c.nitro.toFixed(2), style: sim.style, passes: sim.passes,
      crashes: sim.crashes, best: +sim.best.toFixed(1), races: sim.races, finishers: sim.results.length, distance: Math.round(c.p) };
  };
  sim.invariants = () => {
    const bad = [];
    for (const c of sim.cars) {
      if (![c.p, c.v, c.d].every(Number.isFinite)) bad.push(c.name + ' is not finite');
      if (Math.abs(c.d) > HALF) bad.push(c.name + ' left the road');
      if (sim.phase === 'race' && sim.clock > 8 && !c.done && c.v < 1) bad.push(c.name + ' is stuck');
    }
    return bad;
  };
  sim.hash = () => hashNumbers([sim.tick, sim.clock, sim.crashes, ...sim.cars.flatMap((c) => [c.p, c.v, c.d])]);
  return sim;
}
