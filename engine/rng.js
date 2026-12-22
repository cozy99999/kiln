// Seeded randomness. Simulation code must use this, never Math.random (the test runner traps it).
export function rng(seed = 1) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // int(n) -> 0..n-1; int(lo, hi) -> lo..hi inclusive
  next.int = (a, b) => (b === undefined ? Math.floor(next() * a) : a + Math.floor(next() * (b - a + 1)));
  next.range = (lo, hi) => lo + next() * (hi - lo);
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.chance = (p) => next() < p;
  return next;
}

// 2D value noise + fractal sum, for terrain.
export function noise2(seed = 1) {
  const r = rng(seed), p = new Float32Array(512);
  for (let i = 0; i < 512; i++) p[i] = r();
  const at = (x, y) => p[((x * 73 + y * 179) ^ (x * y * 31)) & 511];
  const fade = (t) => t * t * (3 - 2 * t);
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  n.fbm = (x, y, oct = 4) => {
    let s = 0, amp = 0.5, f = 1;
    for (let o = 0; o < oct; o++) { s += amp * n(x * f, y * f); amp *= 0.5; f *= 2; }
    return s;
  };
  return n;
}

export function hashNumbers(values) {
  let h = 0x811c9dc5;
  for (const v of values) { h ^= Math.round(v * 1000) | 0; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
