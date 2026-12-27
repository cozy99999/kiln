// Injected before page load by film.mjs. Until __film.start() the page runs on real time (loading);
// after it, every rAF/timer/clock read follows a virtual clock that only moves in __film.step().
(() => {
  const realRaf = window.requestAnimationFrame.bind(window), realNow = performance.now.bind(performance);
  const realST = window.setTimeout.bind(window), realSI = window.setInterval.bind(window);
  const realCT = window.clearTimeout.bind(window), realCI = window.clearInterval.bind(window);
  const dateBase = Date.now(), DT = 1000 / 60, SR = 48000;
  let virtual = false, V = 0, rid = 0, tid = 0;
  const free = new Map(), queue = new Map(), timers = new Map(), realIds = new Map();
  // seeded Math.random: a take looks the same every time it is shot
  let s = 0x9e3779b9; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.requestAnimationFrame = (cb) => {
    const id = ++rid;
    if (virtual) queue.set(id, cb);
    else { free.set(id, cb); realRaf((t) => { const f = free.get(id); if (f) { free.delete(id); f(t); } }); }
    return id;
  };
  window.cancelAnimationFrame = (id) => { queue.delete(id); free.delete(id); };
  const addTimer = (cb, ms, args, every) => {
    const id = ++tid;
    if (!virtual) { realIds.set(id, (every ? realSI : realST)(cb, ms, ...args)); return id; }
    timers.set(id, { cb, args, at: V + Math.max(0, +ms || 0), every: every ? Math.max(1, +ms || 0) : 0 });
    return id;
  };
  window.setTimeout = (cb, ms, ...a) => addTimer(cb, ms, a, false);
  window.setInterval = (cb, ms, ...a) => addTimer(cb, ms, a, true);
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); if (realIds.has(id)) { realCT(realIds.get(id)); realCI(realIds.get(id)); realIds.delete(id); } };
  performance.now = () => (virtual ? V : realNow());
  const realDate = Date.now.bind(Date);
  Date.now = () => (virtual ? dateBase + V : realDate());

  // Audio: the game's own AudioContext becomes an OfflineAudioContext that renders one frame of sound per frame of picture.
  const Offline = window.OfflineAudioContext, osuspend = Offline.prototype.suspend, oresume = Offline.prototype.resume;
  const F = window.__film = { audio: null, frames: 0, length: 0 };
  class FilmAudio extends Offline {
    constructor() { super(2, Math.max(SR, F.length), SR); F.audio = this; }
    resume() { return Promise.resolve(); }
  }
  window.AudioContext = window.webkitAudioContext = FilmAudio;
  const q = (n) => Math.round((n * SR) / 60 / 128) * 128 / SR; // frame n's end, on a render quantum
  F.start = () => {
    virtual = true; V = realNow();
    for (const [id, cb] of free) queue.set(id, cb);
    free.clear();
  };
  F.audioBegin = async () => {
    const a = F.audio; if (!a) return false;
    const first = osuspend.call(a, 0); F.render = a.startRendering(); await first; F.af = 0; return true;
  };
  F.step = async () => {
    V += DT;
    for (;;) { // timers that fall due this frame, in order
      let best = null, bid = 0;
      for (const [id, t] of timers) if (t.at <= V && (!best || t.at < best.at)) { best = t; bid = id; }
      if (!best) break;
      if (best.every) best.at += best.every; else timers.delete(bid);
      try { best.cb(...best.args); } catch (e) { console.error(e); }
    }
    const cbs = [...queue]; queue.clear();
    for (const [, cb] of cbs) cb(V);
    F.frames++;
    if (F.audio && F.af !== undefined) {
      const p = osuspend.call(F.audio, q(++F.af)); oresume.call(F.audio); await p;
    }
    const dev = window.__kiln?.engine?.renderer?.backend?.device;
    if (dev?.queue?.onSubmittedWorkDone) await dev.queue.onSubmittedWorkDone();
    await new Promise((r) => realRaf(() => realRaf(r))); // let the compositor present the canvas
  };
  F.audioEnd = async () => {
    const a = F.audio; if (F.af === undefined) return null;
    oresume.call(a);
    const buf = await F.render, n = Math.round((F.frames * SR) / 60);
    const l = buf.getChannelData(0), r = buf.getChannelData(1), out = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { out[2 * i] = l[i] || 0; out[2 * i + 1] = r[i] || 0; }
    const u8 = new Uint8Array(out.buffer); let bin = '';
    for (let i = 0; i < u8.length; i += 32768) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
    return btoa(bin);
  };
})();
