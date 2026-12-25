// A synthesized racing engine: firing-order harmonics through a throttle filter, gear shifts, turbo, wind and tyre squeal.
// const motor = createMotor(engine, { gears: 6, top: 66 }); each frame: motor.update({ speed, gas, slip, boost, on })
export function createMotor(engine, { gears = 6, top = 66, idle = 46, redline = 215, volume = 0.5 } = {}) {
  let n = null, gear = 0, cut = 0, last = 0;
  function start(ctx, out) {
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const bus = gain(0, out);
    const shape = ctx.createWaveShaper(), curve = new Float32Array(512);
    for (let i = 0; i < 512; i++) { const x = i / 256 - 1; curve[i] = Math.tanh(x * 2.6); }
    shape.curve = curve;
    const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.Q.value = 1.1;
    shape.connect(low).connect(bus);
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 180; body.gain.value = 7; body.connect(shape);
    // half, first, second and third orders, slightly detuned: that beating is what makes it an engine and not an organ
    const oscs = [[0.5, 'triangle', 0.5, 0], [1, 'sawtooth', 0.42, 0], [1, 'sawtooth', 0.3, 9], [2, 'square', 0.1, -6], [3, 'sawtooth', 0.09, 4]].map(([order, type, level, detune]) => {
      const o = ctx.createOscillator(); o.type = type; o.detune.value = detune; o.connect(gain(level, body)); o.start(); return { o, order };
    });
    const len = ctx.sampleRate * 2, buffer = ctx.createBuffer(1, len, ctx.sampleRate), d = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const hiss = (type, f, q) => { // looped noise through its own filter
      const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
      const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = f; filter.Q.value = q;
      const g = gain(0, out); src.connect(filter).connect(g); src.start(0, Math.random());
      return { g: g.gain, f: filter.frequency };
    };
    const whine = ctx.createOscillator(), wg = gain(0, out); whine.type = 'sine'; whine.connect(wg); whine.start();
    return { ctx, bus, low, oscs, wind: hiss('bandpass', 500, 0.5), tyre: hiss('bandpass', 1150, 7), turbo: hiss('highpass', 2600, 0.7), boost: hiss('lowpass', 420, 0.8), whine, wg };
  }
  return {
    get gear() { return gear + 1; },
    revs: 0,
    update({ speed, gas = 0, slip = 0, boost = false, on = true }) {
      // gears first: a dial can use them with the sound off
      const span = top / gears, want = Math.min(gears - 1, Math.max(0, Math.floor(speed / span)));
      if (want > gear || speed < gear * span - 2.5) { if (want !== gear) cut = 0.13; gear = want; }
      this.revs = Math.min(1.08, gear ? 0.52 + 0.48 * (speed - gear * span) / span : 0.12 + 0.88 * speed / span);
      const ctx = engine.audio.ctx;
      if (!ctx) return;
      n ??= start(ctx, engine.audio.master);
      const t = ctx.currentTime, dt = Math.min(0.1, t - last); last = t; cut -= dt;
      const hz = idle + (redline - idle) * Math.max(0.05, this.revs), load = cut > 0 ? 0.25 : gas ? 1 : 0.45;
      for (const { o, order } of n.oscs) o.frequency.setTargetAtTime(hz * order, t, cut > 0 ? 0.03 : 0.045);
      const set = (p, v, k = 0.06) => p.setTargetAtTime(on ? v : 0, t, k);
      n.low.frequency.setTargetAtTime(320 + load * 1500 * this.revs + load * 300 + (boost ? 900 : 0), t, 0.05);
      set(n.bus.gain, volume * (0.09 + 0.15 * load), 0.05);
      const v = Math.min(1.3, speed / top);
      set(n.wind.g, volume * 0.32 * v * v); n.wind.f.setTargetAtTime(350 + v * 900, t, 0.1);
      const squeal = Math.max(0, Math.min(1, (slip - 0.12) * 3)) * Math.min(1, speed / 14);
      set(n.tyre.g, volume * 0.5 * squeal); n.tyre.f.setTargetAtTime(950 + slip * 500 + Math.sin(t * 23) * 40, t, 0.04);
      set(n.turbo.g, volume * (gas && cut <= 0 ? 0.035 * this.revs : cut > 0 ? 0.09 : 0.005), 0.03);
      set(n.boost.g, volume * (boost ? 0.9 : 0), 0.08);
      n.whine.frequency.setTargetAtTime(700 + hz * 9, t, 0.05); set(n.wg.gain, volume * (boost ? 0.035 : 0.006 * this.revs));
    },
  };
}
