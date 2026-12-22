import { line } from '../../engine/kit.js';
import { fbm2 } from './noise.js';
const front = line([[-60, -1], [-6, 0], [1, 0], [5, -1.15], [9, -2.0], [17, -3.5], [24, -5.5], [40, -10.1], [70, -17]]);
const left = line([[-60, -3], [-12, -0.3], [2, 0], [15, -2], [32, -5.1], [55, -9], [90, -16]]);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function height(x, z) {
  const w = smooth(-14, -55, x);
  let y = front(z) * (1 - w) + left(z) * w;
  y -= smooth(22, 70, x) * 4;
  const rough = smooth(0, 5, Math.max(z, -x - 9, x - 3));
  return y + rough * (fbm2(x * 0.22, z * 0.22) - 0.5) * 0.55 + rough * (fbm2(x * 1.3, z * 1.3) - 0.5) * 0.1;
}
