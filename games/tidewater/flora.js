// Street trees: a bare trunk, a few limbs and a crown of many small leaves.
import * as THREE from 'three';
import { Forge } from '../../engine/forge.js';
import { rng } from '../../engine/rng.js';

const LEAVES = ['#46512f', '#55602f', '#6a6b33', '#7a5f2c'];

export function buildStreetTrees(seed) {
  const R = rng(seed + 31);
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, -0.6, 0, 1, 0, 0, 0, 0.6, 0], 3));
  leaf.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  leaf.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0.5, 0.5, 0, 1, 0.5, 0.5, 1], 2));
  leaf.setIndex([0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]);
  return [0, 1, 2].map((v) => {
    const f = new Forge();
    f.cyl(0.035, 0.06, 0.75, '#4a3f36', { seg: 6, at: [0, 0, 0], mat: 'bark' });
    for (let k = 0; k < 4; k++) f.cyl(0.012, 0.028, 0.42, '#4a3f36', { seg: 4, at: [0, 0.62, 0], rot: [R.range(0.4, 0.8), k * 1.6 + R(), 0], order: 'YXZ', mat: 'bark' });
    const tone = new THREE.Color(LEAVES[v]), c = new THREE.Color();
    for (let k = 0; k < 420; k++) {
      // denser toward the outside of a slightly squashed ball
      const u = R.range(-1, 1), a = R() * Math.PI * 2, d = Math.cbrt(R.range(0.15, 1)), w = Math.sqrt(1 - u * u);
      c.copy(tone).multiplyScalar(0.7 + 0.35 * (u + 1) * R.range(0.6, 1));
      f.add(leaf.clone(), c, { at: [Math.cos(a) * w * d * 0.52, 1.14 + u * d * 0.42, Math.sin(a) * w * d * 0.52], rot: [R.range(-1.2, 1.2), R() * 6, R.range(-1, 1)], scale: R.range(0.055, 0.085) });
    }
    return f.build();
  });
}
