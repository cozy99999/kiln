// Race logic, pure and seeded. The driver only works the gas; steering is automatic.
import { rng, hashNumbers } from '../../engine/rng.js';
import { track, HALF, GRIP } from './track.js';

const DT = 1 / 60, G = 9.81;
export const LAPS = 3;
export const TOP = 66;                       // flat-road top speed, m/s
const SPIN_OVER = 0.6, SPIN_TIME = 1.6, SPIN_EXIT = 9, RECOVER = 1;
const POWER = 17, BRAKE = 24, LENGTH = 4.6, WIDTH = 2.1;
export const RIVALS = [
  { name: 'VOSS', paint: '#d23b2f', corner: 0.975, top: 0.98, err: 0.07 },
  { name: 'IBARRA', paint: '#f2b417', corner: 0.96, top: 0.975, err: 0.08 },
  { name: 'KWAN', paint: '#1f9e6e', corner: 0.94, top: 0.97, err: 0.1 },
  { name: 'MORROW', paint: '#e9e6df', corner: 0.915, top: 0.965, err: 0.12 },
  { name: 'PIKE', paint: '#7b3fbf', corner: 0.89, top: 0.96, err: 0.16 },
];
export const YOU = { name: 'YOU', paint: '#1479e0', corner: 0.975, top: 1, err: 0 };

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

// the pace note shown on the pedal: 0 keep it pinned, 1 get ready, 2 lift. Red comes early enough
// to allow for a person's reaction time.
export const pace = (p, v) => (v > safeSpeed(p, 1.04, v * 0.38) ? 2 : v > safeSpeed(p, 0.99, v * 0.75) ? 1 : 0);

export function createSim(seed, { pilot = 'bot' } = {}) {
  const R = rng(seed);
  const sim = { tick: 0, events: [], cars: [], phase: 'countdown', clock: -3, gas: false, human: false, races: 0, crashes: 0, best: 0, results: [] };
  let finishedFor = 0;

  const reset = () => {
    sim.phase = 'countdown'; sim.clock = -3.5; sim.results = []; sim.crashes = 0; finishedFor = 0;
    // you start at the back of the grid
    sim.cars = [...RIVALS, YOU].map((c, i) => ({
      ...c, you: c === YOU, p: -10 - i * 7, v: 0, d: i % 2 ? 3 : -3, dv: 0, yaw: 0, wobble: 0, slide: 0, draft: 0, gas: false,
      slip: 0, side: 0, spin: 0, spinT: 0, spinDir: 1, lap: 0, lapStart: 0, lapTimes: [], time: 0, done: false, mistake: 0, corner0: c.corner, form: 0.99 + R() * 0.02,
    }));
    sim.events.push({ type: 'reset' });
  };

  /** The one player control. */
  sim.setGas = (on) => {
    const press = on && !sim.gas;
    sim.gas = !!on;
    if (!press) return;
    if (!sim.human) { sim.human = true; reset(); }
    else if (sim.phase === 'finished' && finishedFor > 1.5) reset();
  };
  sim.player = () => sim.cars[sim.cars.length - 1];
  sim.standings = () => [...sim.cars].sort((a, b) => (a.done && b.done ? a.time - b.time : a.done ? -1 : b.done ? 1 : b.p - a.p));
  sim.place = () => sim.standings().indexOf(sim.player()) + 1;

  const botGas = (c) => {
    if (c.you && pilot === 'floor') return true;
    return c.v < safeSpeed(c.p, c.corner * (c.mistake > 0 ? 1.18 : 1), c.v * 0.05);
  };

  const drive = (c) => {
    const s = ((c.p % track.length) + track.length) % track.length, i = Math.floor(s);
    c.gas = c.done ? c.v < 25 : c.you && sim.human ? sim.gas : botGas(c);
    c.mistake = Math.max(0, c.mistake - DT);
    // now and then a rival brakes too late
    if (!c.you && c.mistake === 0 && sim.tick % 90 === 0 && R() < c.err * 0.5) c.mistake = 1.6;

    // slipstream behind another car
    let ahead = null, gap = 1e9;
    for (const o of sim.cars) {
      if (o === c) continue;
      const g = (((o.p - c.p) % track.length) + track.length) % track.length;
      if (g < gap) { gap = g; ahead = o; }
    }
    const tow = ahead && gap > 4 && gap < 28 && Math.abs(ahead.d - c.d) < 2.2 && c.v > 25;
    c.draft = Math.max(0, Math.min(1, c.draft + (tow ? DT * 2 : -DT)));

    let top = TOP * c.top * c.form * (1 + 0.1 * c.draft);
    if (!c.you) { // gentle catch-up, so the pack stays in sight
      const lead = c.p - sim.player().p;
      top *= lead > 60 ? 0.95 : lead < -90 ? 1.04 : 1;
    }
    let a = c.gas ? POWER * (1 - (c.v / top) ** 2) : -BRAKE;
    a -= G * track.slope[i] * (c.gas ? 0.6 : 1);
    if (c.wobble > 0) a = Math.min(a, 3.5);

    // Too fast for the bend: the tyres let go and the car drifts to the outside, a little more every moment it is
    // still over. Much too fast, or into the barrier, and it spins. The slide never turns round on the driver: it
    // keeps the side it started on, even when the road bends the other way.
    const spinning = c.spinT > 0;
    const lim = track.limit[i], over = spinning || c.wobble > 0 ? 0 : Math.max(0, c.v / lim - 1.04);
    const outside = -Math.sign(track.curve[i]);
    if (over > 0 && Math.abs(c.slip) < 0.3) c.side = outside;
    c.slide += (Math.min(1, over * 6) - c.slide) * 0.2;
    if (spinning) {
      a = (SPIN_EXIT - c.v) * 2.2;
      c.slip *= 0.97;
      c.spinT = Math.max(0, c.spinT - DT);
      const t = 1 - c.spinT / SPIN_TIME;
      c.spin = c.spinT > 0 ? c.spinDir * Math.PI * 2 * t * (2 - t) : 0;   // one full turn, slowing as it comes round
      if (c.spinT === 0) c.wobble = RECOVER;
    } else if (over > 0 && outside === c.side) {
      // the cornering force the tyres cannot give, m/s^2
      const excess = Math.min(14, GRIP * ((c.v / lim) ** 2 - 1));
      c.slip = Math.max(-9, Math.min(9, c.slip + c.side * excess * DT));
      a -= 30 * over;
    } else c.slip *= 0.92;                                               // grip comes back
    c.v = Math.max(0, Math.min(TOP * 1.2, c.v + a * DT));

    // steering: the racing line hugs the inside of the bend that is coming
    const bend = track.curve[track.wrap(i + Math.round(10 + c.v * 0.5))];
    let lane = Math.max(-1, Math.min(1, bend * 45)) * (HALF - 2.8);
    if (ahead && gap < 9 + c.v * 0.3 && Math.abs(ahead.d - lane) < 2.6 && ahead.v < c.v + 6)
      lane = ahead.d + (ahead.d > 0 ? -3.2 : 3.2);
    // no steering while the tyres are sliding, and only gently just after a spin
    const hands = spinning || c.slide > 0.05 ? 0 : 1, most = 5 - 3.8 * Math.min(1, c.wobble);
    const steer = Math.max(-most, Math.min(most, (lane - c.d) * 1.6)) * hands;
    c.dv += (steer - c.dv) * 0.12;
    const before = c.d;
    c.d += (c.dv + c.slip) * DT * (c.v > 3 ? 1 : c.v / 3);
    // the nose follows the path, except in a drift, where the tail steps out and the nose stays turned in
    c.yaw = Math.atan2(c.dv, Math.max(12, c.v)) - (spinning ? 0 : c.slip * 0.03);

    const spinOut = () => {
      c.spinT = SPIN_TIME; c.spinDir = -c.side || 1; c.mistake = 0;
      if (c.you) sim.crashes++;
      sim.events.push({ type: 'crash', you: c.you, s, side: c.side });
    };
    if (over > SPIN_OVER) spinOut();
    const wall = HALF - 1.15;
    if (Math.abs(c.d) > wall) {
      c.d = Math.sign(c.d) * wall;
      if (over > 0.1) { c.v *= 0.6; if (c.spinT === 0) spinOut(); }     // a real hit
      else if (over > 0 || Math.abs(c.slip) > 1) c.v *= 0.99;            // scraping along it
      c.dv = 0; c.slip = 0;                                              // it stays on that side: no bounce back
    }
    c.wobble = Math.max(0, c.wobble - DT);
    c.p += c.v * DT;
  };

  const bump = () => {
    for (let i = 0; i < sim.cars.length; i++) for (let j = i + 1; j < sim.cars.length; j++) {
      let a = sim.cars[i], b = sim.cars[j];
      let g = (((b.p - a.p) % track.length) + track.length) % track.length;
      if (g > track.length / 2) { [a, b] = [b, a]; g = track.length - g; }   // b is now in front
      const dd = b.d - a.d;
      if (g >= LENGTH || Math.abs(dd) >= WIDTH) continue;
      const side = dd > 0 || (dd === 0 && i % 2) ? 1 : -1, push = (WIDTH - Math.abs(dd)) * 0.15, wall = HALF - 1.15;
      a.d = Math.max(-wall, Math.min(wall, a.d - side * push));
      b.d = Math.max(-wall, Math.min(wall, b.d + side * push));
      if (g > 1.6 && a.v > b.v) {             // nose into tail
        const m = (a.v + b.v) / 2;
        if (a.v - b.v > 6 && (a.you || b.you)) sim.events.push({ type: 'bump' });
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
      if (c.you) { sim.phase = 'finished'; sim.races++; sim.events.push({ type: 'finish', place: sim.results.length, time: c.time }); }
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
    return { phase: sim.phase, time: +Math.max(0, c.done ? c.time : sim.clock).toFixed(1), lap: c.lap, place: sim.place(), speed: Math.round(c.v),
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
