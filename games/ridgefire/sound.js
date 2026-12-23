// Cannon and blast noise from a shared noise buffer; far bangs arrive late and dull.
export function createSound(engine) {
  let noise = null;
  const burst = (delay, dur, vol, freq) => {
    const { audio } = engine, ctx = audio.ctx;
    if (!ctx || audio.muted) return;
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const a = noise.getChannelData(0); let s = 7;
      for (let i = 0; i < a.length; i++) { s = (s * 16807) % 2147483647; a[i] = s / 1073741823.5 - 1; }
    }
    const t = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(70, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(audio.master); src.start(t); src.stop(t + dur);
  };
  const far = (pos) => { const c = engine.camera.position; return Math.hypot(pos[0] - c.x, pos[1] - c.y, pos[2] - c.z); };
  return {
    cannon(pos) { const d = far(pos); burst(d / 340, 0.9, 0.9 / (1 + d / 60), 2600 / (1 + d / 90)); },
    boom(pos, size = 1) { const d = far(pos); burst(d / 340, 1.2 + size * 0.5, Math.min(1, size * 0.9 / (1 + d / 90)), 1400 / (1 + d / 120)); },
    clank(pos) { const d = far(pos); burst(d / 340, 0.25, 0.6 / (1 + d / 60), 5000); },
  };
}
