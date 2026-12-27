// Positional sound effects synthesised with WebAudio. No files.
// A sound is a list of layers: noise or an oscillator through a filter with a fast envelope.
//   { n: 'noise'|'sine'|'sawtooth'|'square'|'triangle', f0, f1, dur, vol, at, attack, filter, q, drive, vib: [hz, depth] }
// For noise f0 -> f1 sweeps the filter; for an oscillator it sweeps the pitch.
// createSfx(engine, sounds).play(name, {x, y, z, gain}) adds what distance does: quieter, duller, later,
// panned by the camera, and wetter. Each sound may set {ref, max, gap} (loud range, voices, spacing).

let noiseBuf = null, driveCurve = null;
function noise(ctx) {
  if (noiseBuf?.sampleRate === ctx.sampleRate) return noiseBuf;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function curve() {
  if (driveCurve) return driveCurve;
  driveCurve = new Float32Array(512);
  for (let i = 0; i < 512; i++) driveCurve[i] = Math.tanh((i / 255.5 - 1) * 4);
  return driveCurve;
}

/** Schedule the layers of one sound into `dest` at time t. Works in an OfflineAudioContext too. */
export function voice(ctx, dest, layers, t, rate = 1) {
  let end = t;
  for (const l of layers) {
    const t0 = t + (l.at || 0) / rate, dur = l.dur / rate, t1 = t0 + dur;
    const f0 = l.f0 * rate, f1 = (l.f1 ?? l.f0) * rate;
    let src, node;
    if (l.n === 'noise') {
      src = ctx.createBufferSource(); src.buffer = noise(ctx); src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = l.filter || 'lowpass'; f.Q.value = l.q ?? 0.7;
      f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t1);
      node = src.connect(f);
    } else {
      src = ctx.createOscillator(); src.type = l.n;
      src.frequency.setValueAtTime(f0, t0); src.frequency.exponentialRampToValueAtTime(f1, t1);
      if (l.vib) {
        const lfo = ctx.createOscillator(), depth = ctx.createGain();
        lfo.frequency.value = l.vib[0]; depth.gain.value = l.vib[1] * rate;
        lfo.connect(depth).connect(src.frequency); lfo.start(t0); lfo.stop(t1);
      }
      node = src;
      if (l.filter) { const f = ctx.createBiquadFilter(); f.type = l.filter; f.frequency.value = l.cut ?? (l.filter === 'highpass' ? f0 * 0.7 : f0 * 4); f.Q.value = l.q ?? 0.7; node = src.connect(f); }
    }
    if (l.drive) { const w = ctx.createWaveShaper(); w.curve = curve(); node = node.connect(w); }
    const g = ctx.createGain(), a = Math.min(l.attack ?? 0.002, dur * 0.8);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(l.vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.001, t1);
    node.connect(g).connect(dest);
    src.start(t0, l.n === 'noise' ? Math.random() : 0); src.stop(t1 + 0.02);
    end = Math.max(end, t1);
  }
  return end;
}

export function createSfx(engine, sounds) {
  let bus = null, ctx = null;
  const live = new Map(), last = new Map(), beds = new Map();
  function ready() {
    const a = engine.audio;
    if (!a.ctx || a.muted) return false;
    if (ctx !== a.ctx) {
      ctx = a.ctx;
      bus = ctx.createDynamicsCompressor(); // many guns at once stay under full scale
      bus.threshold.value = -14; bus.ratio.value = 6; bus.attack.value = 0.002; bus.release.value = 0.18;
      bus.connect(a.master);
      beds.clear();
    }
    return true;
  }
  function play(name, { x, y = 1, z, gain = 1 } = {}) {
    const s = sounds[name];
    if (!s || !ready()) return false;
    let d = 0, pan = 0;
    if (x !== undefined) {
      const c = engine.camera.position, e = engine.camera.matrixWorld.elements;
      const dx = x - c.x, dy = y - c.y, dz = z - c.z;
      d = Math.hypot(dx, dy, dz);
      pan = (dx * e[0] + dy * e[1] + dz * e[2]) / Math.max(d, 4) * 0.85;
    }
    const ref = s.ref ?? 12, level = gain * (d > ref ? (ref / d) ** 1.2 : 1);
    if (level < 0.012) return false;
    const now = ctx.currentTime, playing = (live.get(name) || []).filter((t) => t > now);
    if (playing.length >= (s.max ?? 4) || now - (last.get(name) ?? -1) < (s.gap ?? 0.03)) return false;
    last.set(name, now);
    const out = ctx.createGain(); out.gain.value = level;
    const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = 18000 / (1 + d / 28);
    const side = ctx.createStereoPanner(); side.pan.value = Math.max(-1, Math.min(1, pan));
    out.connect(air).connect(side).connect(bus);
    const wet = Math.min(0.9, (s.echo ?? 0.1) + d / 160);
    if (engine.audio.reverb) { const w = ctx.createGain(); w.gain.value = wet; side.connect(w).connect(engine.audio.reverb); }
    const end = voice(ctx, out, typeof s.layers === 'function' ? s.layers() : s.layers, now + Math.min(0.5, d / 343), 1 + (Math.random() - 0.5) * (s.jitter ?? 0.14));
    playing.push(end); live.set(name, playing);
    return true;
  }
  /** A looping noise bed (wind, rain, surf): filter cutoff drifts slowly so it never sounds static. */
  function bed(name, { cutoff = 400, drift = 250, speed = 0.07, vol = 0.12, type = 'lowpass' } = {}) {
    if (!ready() || beds.has(name)) return;
    const src = ctx.createBufferSource(); src.buffer = noise(ctx); src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = cutoff;
    const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = speed; depth.gain.value = drift;
    lfo.connect(depth).connect(f.frequency);
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(engine.audio.master);
    src.start(); lfo.start();
    beds.set(name, g);
  }
  // Wind in grass or reeds, in gusts with real quiet between them. A bed() that never stops is heard as hiss;
  // this is thousands of tiny rustles that swell and die away, plus a low breath of air. Call every frame.
  let windAt = 0;
  function gust(t, dur, vol) {
    const rate = 400, n = Math.ceil(dur * rate), leaves = new Float32Array(n), air = new Float32Array(n);
    for (let i = 0, g = 0; i < n; i++) {
      const swell = Math.sin((Math.PI * i) / (n - 1)) ** 2;
      g *= 0.55;
      if (Math.random() < 0.09 * swell) g = 0.35 + Math.random() * 0.65;
      leaves[i] = g * swell * vol;
      air[i] = swell ** 2 * vol * 0.22;
    }
    const pan = ctx.createStereoPanner(), from = Math.random() * 1.2 - 0.6;
    pan.pan.setValueAtTime(from, t); pan.pan.linearRampToValueAtTime(-from, t + dur);
    pan.connect(engine.audio.master);
    for (const [curve, freq, q] of [[leaves, 2300 + Math.random() * 900, 0.9], [air, 240 + Math.random() * 120, 2.5]]) {
      const src = ctx.createBufferSource(); src.buffer = noise(ctx); src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0; g.gain.setValueCurveAtTime(curve, t, dur);
      src.connect(f).connect(g).connect(pan);
      src.start(t, Math.random()); src.stop(t + dur + 0.05);
    }
  }
  function wind({ vol = 0.1, every = 7, length = 3.2 } = {}) {
    if (!ready()) return;
    const now = ctx.currentTime;
    if (windAt < now - 1 || windAt > now + 60) windAt = now + 0.3; // first call, or a new context
    if (windAt > now + 0.2) return;
    const dur = length * (0.7 + Math.random() * 0.6);
    gust(windAt + 0.05, dur, vol * (0.6 + Math.random() * 0.4));
    windAt += dur + every * (0.4 + Math.random() * 1.2);
  }
  return { play, bed, wind };
}
