// The circuit, shared by sim and view: a closed spline resampled every metre. x east, z south, y up (metres).
// [x, z, height]
const POINTS = [
  [-60, 175, 0], [40, 175, 0], [135, 172, 0], [188, 142, 1], [176, 96, 3], [146, 62, 6], [172, 20, 10],
  [226, -28, 16], [232, -100, 25], [190, -146, 33], [128, -138, 39], [96, -96, 42], [52, -104, 44],
  [24, -158, 48], [-40, -200, 52], [-126, -205, 50], [-190, -168, 44], [-214, -108, 35], [-172, -78, 30],
  [-134, -40, 24], [-168, -4, 19], [-226, 30, 13], [-236, 100, 5], [-204, 158, 1], [-140, 175, 0],
];
export const HALF = 7;          // half road width
export const GRIP = 21;         // lateral acceleration the tyres hold, m/s^2

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
}

function build() {
  const n = POINTS.length, raw = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => POINTS[(i + k + n) % n]);
    for (let j = 0; j < 80; j++) raw.push([0, 1, 2].map((q) => catmull(a[q], b[q], c[q], d[q], j / 80)));
  }
  const at = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length];
    at.push(at[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = Math.floor(at[raw.length]), x = [], z = [], y = [];
  for (let s = 0, i = 0; s < length; s++) {
    const q = s * at[raw.length] / length;
    while (at[i + 1] < q) i++;
    const t = (q - at[i]) / (at[i + 1] - at[i]), a = raw[i], b = raw[(i + 1) % raw.length];
    x.push(a[0] + (b[0] - a[0]) * t); z.push(a[1] + (b[1] - a[1]) * t); y.push(Math.max(0, a[2] + (b[2] - a[2]) * t));
  }
  const w = (i) => ((i % length) + length) % length;
  // smooth the height so there are no kinks where spline segments meet
  let hs = y;
  for (let pass = 0; pass < 3; pass++) hs = hs.map((_, i) => { let s = 0; for (let k = -8; k <= 8; k++) s += hs[w(i + k)]; return s / 17; });
  const tx = [], tz = [], slope = [], curve = [], limit = [];
  for (let i = 0; i < length; i++) {
    const dx = x[w(i + 2)] - x[w(i - 2)], dz = z[w(i + 2)] - z[w(i - 2)], l = Math.hypot(dx, dz);
    tx.push(dx / l); tz.push(dz / l);
    slope.push((hs[w(i + 2)] - hs[w(i - 2)]) / 4);
  }
  for (let i = 0; i < length; i++) {
    let d = Math.atan2(tz[w(i + 6)], tx[w(i + 6)]) - Math.atan2(tz[w(i - 6)], tx[w(i - 6)]);
    d = Math.atan2(Math.sin(d), Math.cos(d));
    curve.push(d / 12);       // + is a right-hand turn
    limit.push(Math.min(90, Math.sqrt(GRIP / Math.max(1e-4, Math.abs(d / 12)))));
  }
  return { length, x, z, y: hs, tx, tz, slope, curve, limit, wrap: w };
}

export const track = build();

/** World point at distance s along the circuit, d metres right of the centre line. */
export function place(s, d = 0, out = {}) {
  const { length, wrap } = track, f = ((s % length) + length) % length, i = Math.floor(f), j = wrap(i + 1), t = f - i;
  const mix = (a) => a[i] + (a[j] - a[i]) * t;
  const tx = mix(track.tx), tz = mix(track.tz), l = Math.hypot(tx, tz);
  out.tx = tx / l; out.tz = tz / l;
  out.x = mix(track.x) - out.tz * d; out.z = mix(track.z) + out.tx * d; out.y = mix(track.y);
  out.slope = mix(track.slope);
  return out;
}
