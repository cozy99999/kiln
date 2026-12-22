// Sea surface height, shared by the view (mesh and everything floating on it).
export function waveHeight(x, z, time, storm) {
  const a = 0.35 + storm * 0.85;
  return a * (0.55 * Math.sin(x * 0.19 + z * 0.11 + time * 1.5)
    + 0.35 * Math.sin(z * 0.31 - x * 0.07 + time * 2.1)
    + 0.18 * Math.sin((x - z) * 0.57 + time * 3.3));
}
