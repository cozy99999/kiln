// All audio is synthesised: a generative pad+pluck score and tiny SFX. No files.
const SCALE = [0, 2, 4, 7, 9]; // major pentatonic
const CHORDS = [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 9]];
const hz = (semi) => 220 * 2 ** (semi / 12);

export class Audio {
  constructor() { this.ctx = null; this.muted = false; this.night = 0; this.score = true; }
  start() {
    if (this.ctx) return this.ctx.resume();
    const C = window.AudioContext || window.webkitAudioContext;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.5; this.master.connect(ctx.destination);
    const len = ctx.sampleRate * 2.5, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    this.reverb = ctx.createConvolver(); this.reverb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.35; this.reverb.connect(wet).connect(this.master);
    let bar = 0;
    const play = () => {
      if (this.score === false) return;
      const chord = CHORDS[bar % CHORDS.length];
      for (const n of chord) this.tone(hz(n - 12), 0, 7, 0.035, 'triangle', 1.8);
      for (let i = 0; i < 8; i++) {
        if (Math.random() < (this.night > 0.5 ? 0.25 : 0.55))
          this.tone(hz(SCALE[Math.random() * SCALE.length | 0] + (Math.random() < 0.4 ? 24 : 12)), i * 0.75, 1.4, 0.05, 'sine', 0.01);
      }
      bar++;
    };
    play(); this.timer = setInterval(play, 6000);
  }
  tone(freq, delay, dur, vol, type = 'sine', attack = 0.01) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); g.connect(this.reverb);
    o.start(t); o.stop(t + dur + 0.05);
  }
  /** 'build' | 'good' | 'alarm' | 'click' */
  sfx(kind) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this.last || 0) < 0.12) return;
    this.last = now;
    if (kind === 'build') { this.tone(hz(SCALE[Math.random() * 5 | 0] + 24), 0, 0.25, 0.05, 'triangle'); }
    else if (kind === 'good') [0, 4, 7, 12].forEach((n, i) => this.tone(hz(n + 12), i * 0.09, 0.6, 0.08));
    else if (kind === 'alarm') [0, 1, 2].forEach((i) => this.tone(i % 2 ? 660 : 880, i * 0.18, 0.2, 0.06, 'square'));
    else this.tone(880, 0, 0.08, 0.04);
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.5; }
}
