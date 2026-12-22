// Heightfield of the hill city, fitted to the road. Looks only.
import * as THREE from 'three';
import { groundMaterial } from '../../engine/forge.js';
import { rng } from '../../engine/rng.js';
import { track, HALF } from './track.js';

export const SUMMIT = { x: -82, z: -152 };
export const SHORE = 285;
const STEP = 3, samples = [];
for (let s = 0; s < track.length; s += STEP) { const i = Math.floor(s); samples.push([track.x[i], track.z[i], track.y[i], i]); }

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Distance to the nearest road centreline, plus that road height and arc length. */
export function nearRoad(x, z) {
  let d = 1e12, y = 0, s = 0;
  for (const p of samples) { const q = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (q < d) { d = q; y = p[2]; s = p[3]; } }
  return { d: Math.sqrt(d), y, s };
}

export function heightAt(x, z, near = nearRoad(x, z)) {
  let sum = 0, total = 0;
  for (let i = 0; i < samples.length; i += 3) {
    const p = samples[i], w = 1 / (((p[0] - x) ** 2 + (p[1] - z) ** 2 + 500) ** 2);
    sum += p[2] * w; total += w;
  }
  let h = sum / total;
  // the hills carry on behind the circuit, and roll gently everywhere off the road
  h += smooth(225, 420, -z) * (26 + 16 * Math.sin(x * 0.017) + 8 * Math.sin(x * 0.043 + 2));
  h += 22 * Math.exp(-((x - SUMMIT.x) ** 2 + (z - SUMMIT.z) ** 2) / 1100);
  h += smooth(270, 430, Math.abs(x)) * smooth(-500, 100, -z) * 22;
  h = near.y - 0.35 + (h - near.y + 0.35) * smooth(HALF + 7, HALF + 30, near.d);
  return h + (-6 - h) * smooth(SHORE - 25, SHORE + 8, z);
}

export function buildTerrain(scene) {
  const R = rng(41), size = 1200, cell = 4, n = size / cell + 1;
  const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), index = [];
  const c = new THREE.Color();
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * cell - size / 2, z = j * cell - size / 2, near = nearRoad(x, z), k = j * n + i;
    const y = heights[k] = heightAt(x, z, near);
    pos.set([x, y, z], k * 3);
    const hill = near.d > HALF + 10 && Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 58;
    const green = hill ? 1 : Math.max(smooth(18, 34, y) * smooth(16, 34, near.d), smooth(300, 380, Math.hypot(x, z)));
    const park = Math.sin(x * 0.045 + 1) * Math.sin(z * 0.052) > 0.55 && near.d > 25;
    if (z > SHORE - 12) c.set('#b9a985'); else if (near.d < HALF + 9) c.set('#8f8c88'); else if (green > 0.5 || park) c.set(R() < 0.5 ? '#5f7f3c' : '#6b8a42'); else c.set('#77746f');
    c.multiplyScalar(0.92 + R() * 0.12).toArray(col, k * 3);
    if (i && j) index.push(k - n - 1, k - 1, k - n, k - n, k - 1, k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, groundMaterial('concrete', { vertexColors: true, tile: 7, bump: 0.5 }));
  ground.receiveShadow = true;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 1200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2f5d74', roughness: 0.16, metalness: 0.55 }));
  water.position.set(0, -1.8, SHORE + 590);
  scene.add(ground, water);
  return (x, z) => {
    const fx = Math.max(0, Math.min(n - 1.001, (x + size / 2) / cell)), fz = Math.max(0, Math.min(n - 1.001, (z + size / 2) / cell));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * n + i;
    return (heights[k] * (1 - u) + heights[k + 1] * u) * (1 - v) + (heights[k + n] * (1 - u) + heights[k + n + 1] * u) * v;
  };
}
