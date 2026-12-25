// Broadleaf trees: a branching bark trunk and cards of real leaves cut from a photographed atlas.
// game.json: "leaves": ["plane"] (node tools/kiln.mjs leaves plane=LeafSet024) and "bark" in "materials".
//   const leaf = await loadLeaves();                      // inside createView
//   const t = makeTree({ seed: 3, height: 8 });           // -> {wood, leaves} geometry, base at y = 0
//   scene.add(new THREE.Mesh(t.wood, forgeMaterial()), new THREE.Mesh(t.leaves, leafMaterial(leaf.plane)));
// Instance both with the same matrices; make 3 or 4 seeds so a street does not repeat.
import * as THREE from 'three';
import { attribute, cameraPosition, dot, max, normalLocal, positionWorld, pow, texture, transformNormalToView, uniform } from 'three/tsl';
import atlases from 'kiln:leaves';
import { Forge } from './forge.js';
import { hasMaterial } from './materials.js';
import { rng } from './rng.js';

const image = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// every separate leaf in the atlas as its own cut-out
function cutLeaves(color, opacity, S = 512) {
  const read = (img) => { const x = canvas(S, S).getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, S, S); return x.getImageData(0, 0, S, S); };
  const rgb = read(color), a = read(opacity).data, seen = new Uint8Array(S * S), leaves = [];
  for (let start = 0; start < S * S; start++) {
    if (seen[start] || a[start * 4] < 128) continue;
    const stack = [start], pixels = [];
    let x0 = S, y0 = S, x1 = 0, y1 = 0;
    seen[start] = 1;
    while (stack.length) {
      const p = stack.pop(), x = p % S, y = (p - x) / S;
      pixels.push(p);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const q of [x > 0 && p - 1, x < S - 1 && p + 1, p - S, p + S]) {
        if (q !== false && q >= 0 && q < S * S && !seen[q] && a[q * 4] >= 128) { seen[q] = 1; stack.push(q); }
      }
    }
    if (pixels.length < S * S / 400) continue;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, c = canvas(w, h), x = c.getContext('2d'), out = x.createImageData(w, h);
    for (const p of pixels) {
      const at = ((Math.floor(p / S) - y0) * w + (p % S) - x0) * 4;
      out.data.set(rgb.data.subarray(p * 4, p * 4 + 3), at);
      out.data[at + 3] = 255;
    }
    x.putImageData(out, 0, 0);
    leaves.push(c);
  }
  if (!leaves.length) throw new Error('no leaves found in atlas');
  return leaves;
}

function cluster(leaves, R) {
  const S = 512, c = canvas(S, S), x = c.getContext('2d');
  for (let i = 0; i < 110; i++) {
    const leaf = leaves[R.int(leaves.length)], a = R() * Math.PI * 2, r = Math.sqrt(R()) * S * 0.4;
    const h = R.range(52, 80), w = h * leaf.width / leaf.height;
    x.save();
    x.translate(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r);
    x.rotate(a + Math.PI / 2 + R.range(-0.9, 0.9));
    x.filter = `brightness(${R.range(0.65, 1.15) * (0.8 + 0.2 * i / 110)})`;
    x.drawImage(leaf, -w / 2, -h / 2, w, h);
    x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** -> {name: cluster texture} for every atlas in game.json "leaves". */
export async function loadLeaves() {
  const out = {};
  for (const set of atlases) out[set.name] = cluster(cutLeaves(await image(set.color), await image(set.opacity)), rng(11));
  return out;
}

// sky (engine.sky): leaves glow where the sun stands behind them (glow = how much). ambient tames a bright sky.
export function leafMaterial(map, { color = '#ffffff', sky, glow = 1, ambient = 1, gloss = 1 } = {}) {
  // gloss below 1 takes the white sky sheen off dark or red leaves
  const m = new (gloss < 1 ? THREE.MeshPhysicalNodeMaterial : THREE.MeshStandardNodeMaterial)({ map, color, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8, vertexColors: true });
  if (gloss < 1) m.specularIntensity = gloss;
  m.normalNode = transformNormalToView(normalLocal).normalize(); // crown-shaped shading, both faces alike
  m.emissiveNode = texture(map).rgb.mul(0.05); // light coming through the leaves
  if (sky) {
    const ray = positionWorld.sub(cameraPosition).normalize();
    const through = pow(max(dot(ray, sky.uniforms.sunDir), 0), 3).mul(0.32 * glow).add(0.03 * glow);
    m.emissiveNode = texture(map).rgb.mul(uniform(m.color)).mul(sky.uniforms.sunColor).mul(through).mul(attribute('color', 'vec3').r.pow(1.5));
  }
  m.envMapIntensity = ambient;
  return m;
}

const up = new THREE.Vector3(0, 1, 0);
function limb(F, from, to, r0, r1) {
  const d = to.clone().sub(from), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, 7, 1, true);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
  g.translate(from.x, from.y, from.z);
  F.add(g, F.bark || '#8d8172', { mat: hasMaterial('bark') ? 'bark' : null, tile: 1.2 });
}

/** height in metres; spread = crown radius / height; cards = leaf cards (2 triangles each), card = their size. */
// pads > 0 gathers the leaves in flat layers around the branch ends (open, irregular crown, as on a maple);
// otherwise they fill one round crown.
export function makeTree({ seed = 1, height = 8, spread = 0.32, trunk = 0.028, cards = 220, card = 1, pads = 0, bark } = {}) {
  const tips = [];
  const R = rng(seed), F = new Forge();
  F.bark = bark;
  const R0 = height * spread, H0 = height * 0.34, centre = new THREE.Vector3(0, height - H0, 0);
  const fork = new THREE.Vector3(R.range(-0.2, 0.2), height * 0.34, R.range(-0.2, 0.2));
  limb(F, new THREE.Vector3(), fork, height * trunk, height * trunk * 0.7);
  for (let i = 0; i < 6; i++) {
    const a = (i + R.range(-0.3, 0.3)) / 6 * Math.PI * 2, r = i ? R0 * R.range(0.45, 0.75) : 0;
    const mid = new THREE.Vector3(Math.cos(a) * r, centre.y + R.range(-0.5, 0.5) * H0, Math.sin(a) * r);
    limb(F, fork, mid, height * trunk * 0.5, height * trunk * 0.18);
    for (let j = 0; j < 2; j++) {
      const tip = mid.clone().add(new THREE.Vector3(R.range(-0.4, 0.4) * R0, R.range(0.1, 0.5) * H0, R.range(-0.4, 0.4) * R0));
      limb(F, mid, tip, height * trunk * 0.16, 0.015);
      tips.push(tip);
    }
  }
  const pos = [], nor = [], uv = [], col = [], index = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < cards; i++) {
    const z = R.range(-1, 1), a = R() * Math.PI * 2, k = Math.sqrt(1 - z * z), depth = 0.45 + 0.6 * Math.sqrt(R());
    const c = new THREE.Vector3(Math.cos(a) * k * R0 * depth, z * H0 * depth, Math.sin(a) * k * R0 * depth).add(centre);
    let shade;
    let size;
    if (pads) {
      const tip = tips[i % tips.length], r = R0 * pads * Math.sqrt(R()), b = R() * Math.PI * 2, up = R.range(-1, 1);
      c.set(tip.x + Math.cos(b) * r, tip.y + up * R0 * pads * 0.22, tip.z + Math.sin(b) * r);
      // leaves lie nearly flat, turned every way
      q.setFromEuler(e.set(-Math.PI / 2 + R.range(-0.7, 0.7), R() * 6.283, R.range(-0.7, 0.7), 'YXZ'));
      size = R0 * card * R.range(0.26, 0.42); shade = Math.min(1, 0.62 + up * 0.3 + (c.y - centre.y) / H0 * 0.16);
    } else {
      q.setFromEuler(e.set(R.range(-1.2, 1.2), R() * 6.283, R.range(-1.2, 1.2), 'XYZ'));
      size = R0 * card * R.range(0.42, 0.62); shade = Math.min(1, 0.25 + depth * 0.5 + (z + 1) * 0.18);
    }
    const base = i * 4;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(sx * size / 2, sy * size / 2, 0).applyQuaternion(q).add(c);
      pos.push(v.x, v.y, v.z);
      n.copy(v).sub(centre); n.y += R0 * 0.35; n.normalize();
      nor.push(n.x, n.y, n.z);
      uv.push((sx + 1) / 2, (sy + 1) / 2);
      col.push(shade, shade, shade);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  leaves.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  leaves.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  leaves.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  leaves.setIndex(index);
  return { wood: F.build(), leaves };
}
