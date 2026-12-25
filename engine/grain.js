// Material grain for characters: cloth weave, hair strands, skin pores, leather, lacquer, straw.
// One baked atlas over a whole person has about a millimetre per texel and no structure, so everything reads
// as painted plastic. This lays a small tiling pattern per material class over it, projected on the rest pose
// (no UVs needed, never swims on a skinned mesh). The patterns are mipmapped textures, so they soften with
// distance instead of shimmering. Features are a little larger than life so they still read from a game camera.
// Meshes are picked by material name "<anything>_<class>", as tools/blender/kit.py texturize(groups=) writes.
import * as THREE from 'three/webgpu';
import { positionGeometry, normalGeometry, positionView, normalView, normalMap, texture, float, vec2, materialColor, materialRoughness, mx_noise_float, vec3, mix } from 'three/tsl';
import { rng } from './rng.js';

const N = 512;

// tiling value noise: cx, cy lattice cells across the tile
function lattice(seed, cx, cy) {
  const R = rng(seed), v = Float32Array.from({ length: cx * cy }, () => R());
  const s = t => t * t * (3 - 2 * t);
  return (u, w) => {
    const x = u * cx, y = w * cy, i = Math.floor(x), j = Math.floor(y), fx = s(x - i), fy = s(y - j);
    const at = (a, b) => v[((b % cy + cy) % cy) * cx + ((a % cx + cx) % cx)];
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  };
}

// each returns (u, v) -> [tone -1..1, height 0..1, roughness -1..1]
const PATTERNS = {
  cloth() {
    const T = 18, warp = lattice(1, T, 9), weft = lattice(2, 9, T), fuzz = lattice(3, 256, 256), fade = lattice(4, 5, 5), wob = lattice(5, 24, 24);
    return (u, v) => {
      const x = u * T + (wob(u, v) - 0.5) * 0.5, y = v * T + (wob(v, u) - 0.5) * 0.5;
      const i = Math.floor(x), j = Math.floor(y), over = (i + j) & 1;
      const across = over ? x - i : y - j;
      const round = Math.sin(Math.PI * across);
      const slub = over ? warp((i + 0.5) / T, v) : weft(u, (j + 0.5) / T);
      const f = fuzz(u, v) - 0.5;
      return [(slub - 0.5) * 1.1 + (round - 0.65) * 0.8 + f * 0.5 + (fade(u, v) - 0.5) * 0.5, round * (0.6 + slub * 0.5) + f * 0.25, -f];
    };
  },
  hair() {
    const strand = lattice(11, 190, 3), lock = lattice(12, 34, 2), bend = lattice(13, 6, 6), shine = lattice(14, 60, 7);
    return (u, v) => {
      const x = u + (bend(u, v) - 0.5) * 0.06;
      const s = strand(x, v), l = lock(x, v);
      return [(s - 0.5) * 1.5 + (l - 0.5) * 1.2, s * 0.6 + l * 0.6, (0.5 - s) + (0.5 - shine(x, v))];
    };
  },
  skin() {
    const pore = lattice(21, 150, 150), fine = lattice(22, 320, 320), flush = lattice(23, 9, 9), freckle = lattice(24, 40, 40);
    return (u, v) => {
      const p = Math.max(0, 0.42 - pore(u, v)) * 2.4, f = fine(u, v) - 0.5;
      return [-p * 0.45 + f * 0.25 + (flush(u, v) - 0.5) * 0.55 - Math.max(0, freckle(u, v) - 0.74) * 1.6, 0.7 - p + f * 0.2, p * 0.6 + (flush(v, u) - 0.5) * 0.5];
    };
  },
  leather() {
    const a = lattice(31, 46, 46), b = lattice(32, 23, 23), wear = lattice(33, 6, 6);
    return (u, v) => {
      const crease = 1 - Math.min(1, Math.abs(a(u, v) - 0.5) * 7), big = 1 - Math.min(1, Math.abs(b(u, v) - 0.5) * 9);
      const w = wear(u, v) - 0.5;
      return [-crease * 0.35 - big * 0.3 + w * 0.8 + 0.15, 1 - crease * 0.6 - big * 0.4, w * -0.9 + crease * 0.4];
    };
  },
  lacquer() {
    const s1 = lattice(41, 3, 210), s2 = lattice(42, 170, 4), patch = lattice(43, 7, 7), pit = lattice(44, 200, 200);
    return (u, v) => {
      const p = patch(u, v), scratch = Math.max(0, s1(u + v * 0.3, v + u * 0.12) - 0.72) * 3 * p + Math.max(0, s2(u, v) - 0.76) * 3 * (1 - p);
      return [scratch * 0.9 + (p - 0.5) * 0.45, 0.6 - scratch * 0.5 + (pit(u, v) - 0.5) * 0.15, scratch + (p - 0.5) * 0.8];
    };
  },
  straw() {
    const fibre = lattice(51, 96, 5), band = lattice(52, 2, 22), fuzz = lattice(53, 256, 256);
    return (u, v) => {
      const f = fibre(u, v), b = Math.sin(v * Math.PI * 24);
      return [(f - 0.5) * 1.4 + (band(u, v) - 0.5) * 0.6 + (fuzz(u, v) - 0.5) * 0.4, f * 0.8 + Math.abs(b) * 0.3, 0.5 - f];
    };
  },
};

// hakama stripes over the same weave
PATTERNS.striped = () => {
  const weave = PATTERNS.cloth();
  return (u, v) => {
    const [t, h, r] = weave(u, v), s = (u * 5) % 1;
    const stripe = s < 0.09 ? 0.75 : (s > 0.16 && s < 0.2 ? 0.45 : -0.08);
    return [t * 0.85 + stripe * 0.55, h, r];
  };
};

// tile: metres per repeat. tone, rough: how much colour and roughness vary. bump: relief in metres.
// gloss: added to the baked roughness (positive is more matte). floor: least roughness. spec: strength of the
// dielectric highlight; lowering it is what stops cloth and skin reading as vinyl.
// macro: [size in metres, amount] of broad colour blotching, the only variation that still shows from a game
// camera once the fine tile has mipmapped flat. tint: multiplies the baked colour. flush: redness in the blotches.
export const GRAIN = {
  cloth: { tile: 0.16, tone: 0.5, bump: 0.0027, rough: 0.08, gloss: 0.1, floor: 0.9, spec: 0.2, macro: [0.09, 0.32] },
  striped: { tile: 0.16, tone: 0.5, bump: 0.0027, rough: 0.08, gloss: 0.1, floor: 0.9, spec: 0.2, macro: [0.11, 0.26] },
  hair: { tile: 0.13, tone: 0.75, bump: 0.003, rough: 0.3, gloss: 0.08, floor: 0.4, spec: 0.5 },
  skin: { tile: 0.14, tone: 0.34, bump: 0.0012, rough: 0.18, gloss: 0.05, floor: 0.55, spec: 0.4, macro: [0.035, 0.22], tint: [0.9, 0.78, 0.68], flush: 0.14 },
  leather: { tile: 0.16, tone: 0.42, bump: 0.0026, rough: 0.25, gloss: 0.08, floor: 0.55, spec: 0.4, macro: [0.07, 0.3] },
  lacquer: { tile: 0.3, tone: 0.3, bump: 0.0008, rough: 0.3, gloss: -0.04, floor: 0.25, spec: 0.8, macro: [0.08, 0.2] },
  straw: { tile: 0.2, tone: 0.5, bump: 0.0035, rough: 0.15, gloss: 0.05, floor: 0.75, spec: 0.3 },
};

const made = {};
function tileOf(kind) {
  if (made[kind]) return made[kind];
  const at = PATTERNS[kind](), data = new Uint8Array(N * N * 4);
  const byte = x => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 4) {
    const [tone, h, r] = at(i / N, j / N);
    data[k] = byte(0.5 + tone * 0.5); data[k + 1] = byte(h); data[k + 2] = byte(0.5 + r * 0.5); data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return made[kind] = t;
}

const PASSED = ['name', 'color', 'map', 'normalMap', 'normalScale', 'roughness', 'roughnessMap', 'metalness', 'metalnessMap', 'aoMap', 'emissive', 'emissiveMap', 'emissiveIntensity', 'vertexColors', 'side', 'transparent', 'alphaTest'];

export function grainMaterial(source, kind, opts = {}) {
  const { tile, tone, bump, rough, gloss, floor, spec, macro, tint, flush = 0 } = { ...GRAIN[kind], ...opts };
  const m = new THREE.MeshPhysicalNodeMaterial();
  m.specularIntensity = spec;
  for (const k of PASSED) {
    if (source[k] == null) continue;
    if (source[k].isColor || source[k].isVector2) m[k].copy(source[k]); else m[k] = source[k];
  }
  // three projections blended by the rest normal; v runs up the body so strands and weave hang straight
  const p = positionGeometry.div(tile), map = tileOf(kind);
  const w = normalGeometry.abs().pow(float(6)), sum = w.x.add(w.y).add(w.z);
  const s = texture(map, p.zy).mul(w.x).add(texture(map, p.xz).mul(w.y)).add(texture(map, p.xy).mul(w.z)).div(sum);
  const t = s.r.mul(2).sub(1), height = s.g.mul(bump);
  let colour = materialColor.rgb.mul(float(1).add(t.mul(tone)).max(0.2));
  if (tint) colour = colour.mul(vec3(...tint));
  if (macro) {
    const at = positionGeometry.div(macro[0]);
    const n = mx_noise_float(at).add(mx_noise_float(at.mul(2.7)).mul(0.5));
    colour = colour.mul(float(1).add(n.mul(macro[1])).max(0.4));
    if (flush) colour = colour.mul(mix(vec3(1), vec3(1 + flush, 1 - flush * 0.6, 1 - flush * 0.6), mx_noise_float(at.mul(0.6).add(7)).add(0.3).saturate()));
  }
  m.colorNode = colour;
  m.roughnessNode = materialRoughness.add(gloss).add(s.b.mul(2).sub(1).mul(rough)).max(floor).min(1);
  const base = m.normalMap ? normalMap(texture(m.normalMap), vec2(m.normalScale.x, m.normalScale.y)) : normalView;
  const sx = positionView.dFdx(), sy = positionView.dFdy();
  const r1 = sy.cross(base), r2 = base.cross(sx), det = sx.dot(r1);
  const slope = r1.mul(height.dFdx()).add(r2.mul(height.dFdy())).mul(det.sign());
  m.normalNode = base.mul(det.abs()).sub(slope).normalize();
  return m;
}

/** Gives every mesh under root whose material name ends in a known class its grain. opts: per-class overrides. */
export function grain(root, opts = {}) {
  const done = new Map();
  root.traverse(o => {
    if (!o.isMesh) return;
    const swap = src => {
      const kind = src.name.replace(/\.\d+$/, '').split('_').pop(); // Blender's ".001" copies
      if (!GRAIN[kind]) return src;
      if (!done.has(src)) done.set(src, grainMaterial(src, kind, opts[kind]));
      return done.get(src);
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  return root;
}
