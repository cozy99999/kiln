// Heightfield of the hill city, fitted to the road. Looks only.
import * as THREE from 'three';
import { attribute, mx_noise_float, positionWorld } from 'three/tsl';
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
  const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), index = [], turf = [], lawn = new Float32Array(n * n);
  const c = new THREE.Color();
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * cell - size / 2, z = j * cell - size / 2, near = nearRoad(x, z), k = j * n + i;
    const y = heights[k] = heightAt(x, z, near);
    pos.set([x, y, z], k * 3);
    const hill = near.d > HALF + 10 && Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 58;
    const green = hill ? 1 : Math.max(smooth(18, 34, y) * smooth(16, 34, near.d), smooth(300, 380, Math.hypot(x, z)));
    const park = Math.sin(x * 0.045 + 1) * Math.sin(z * 0.052) > 0.55 && near.d > 25;
    if (z > SHORE - 12) c.set('#b9a985'); else if (near.d < HALF + 9) c.set('#8f8c88'); else if (green > 0.5 || park) { lawn[k] = 1; c.set(R() < 0.5 ? '#46592f' : '#526637'); } else c.set('#77746f');
    c.multiplyScalar(0.92 + R() * 0.12).toArray(col, k * 3);
    if (i && j) {
      const quad = [k - n - 1, k - 1, k - n, k - n, k - 1, k];
      index.push(...quad);
      if (quad.some((v) => lawn[v])) turf.push(...quad);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('lawn', new THREE.BufferAttribute(lawn, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  // grass is a second skin over the paving, with a ragged edge instead of the grid's steps
  const top = g.clone().setIndex(turf), sod = groundMaterial('grass', { vertexColors: true, tile: 3.2, bump: 1.2, macro: 0.35 });
  sod.opacityNode = attribute('lawn', 'float').add(mx_noise_float(positionWorld.mul(0.55)).mul(0.35));
  sod.alphaTest = 0.5; sod.polygonOffset = true; sod.polygonOffsetFactor = -2; sod.polygonOffsetUnits = -2;
  const lawns = new THREE.Mesh(top, sod);
  lawns.receiveShadow = true;
  const ground = new THREE.Mesh(g, groundMaterial('concrete', { vertexColors: true, tile: 7, bump: 0.5 }));
  ground.receiveShadow = true;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 1200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#1f4658', roughness: 0.22, metalness: 0.6 }));
  water.position.set(0, -1.8, SHORE + 590);
  scene.add(ground, lawns, water);
  return (x, z) => {
    const fx = Math.max(0, Math.min(n - 1.001, (x + size / 2) / cell)), fz = Math.max(0, Math.min(n - 1.001, (z + size / 2) / cell));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * n + i;
    return (heights[k] * (1 - u) + heights[k + 1] * u) * (1 - v) + (heights[k + n] * (1 - u) + heights[k + n + 1] * u) * v;
  };
}

/** Tree and bush spots in clumps over the summit hill; the top itself stays open. */
export function woods(ground) {
  const R = rng(63), out = [];
  for (let i = 0; i < 420 && out.length < 150; i++) {
    const a = R() * 6.283, r = 14 + Math.sqrt(R()) * 46, x = SUMMIT.x + Math.cos(a) * r, z = SUMMIT.z + Math.sin(a) * r;
    if (nearRoad(x, z).d < HALF + 11 || Math.sin(x * 0.16) * Math.sin(z * 0.19 + 1) < -0.1) continue;
    out.push({ x, y: ground(x, z) - (R() < 0.45 ? 1.1 : 0), z, s: R() < 0.45 ? 0.35 + R() * 0.2 : 0.7 + R() * 0.5, near: false });
  }
  return out;
}
