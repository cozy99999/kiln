import * as THREE from 'three/webgpu';

// Marks that lie on uneven ground: craters, blood, scorch, footprints. All share one mesh (one draw
// call); each is a small grid draped over height(x, z). The oldest is reused when the ring is full.
export function decals({ map, normalMap = null, height, capacity = 64, segments = 6, lift = 0.03, roughness = 1, roughnessMap = null, metalness = 0, order = 1 }) {
  const n = segments + 1, per = n * n;
  const pos = new Float32Array(capacity * per * 3), nor = new Float32Array(capacity * per * 3),
    col = new Float32Array(capacity * per * 3), uv = new Float32Array(capacity * per * 2), index = [];
  for (let s = 0; s < capacity; s++) {
    const base = s * per;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) uv.set([i / segments, j / segments], (base + j * n + i) * 2);
    for (let j = 0; j < segments; j++) for (let i = 0; i < segments; i++) {
      const a = base + j * n + i;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  const material = new THREE.MeshStandardNodeMaterial({
    map, normalMap, roughnessMap, vertexColors: true, transparent: true, depthWrite: false, roughness, metalness,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = order;
  const c = new THREE.Color(), up = new THREE.Vector3();
  let next = 0;
  /** Returns the mark's slot; pass it back to redraw the same mark, e.g. a pool that is still spreading. */
  function add(x, z, size, angle = Math.random() * 6.283, color = 0xffffff, slot) {
    if (slot === undefined) { slot = next; next = (next + 1) % capacity; }
    const base = slot * per;
    const ca = Math.cos(angle) * size, sa = Math.sin(angle) * size, e = 0.25;
    c.set(color);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = i / segments - 0.5, v = j / segments - 0.5, k = (base + j * n + i) * 3;
      const px = x + u * ca + v * sa, pz = z - u * sa + v * ca;
      pos[k] = px; pos[k + 1] = height(px, pz) + lift; pos[k + 2] = pz;
      up.set(height(px - e, pz) - height(px + e, pz), 2 * e, height(px, pz - e) - height(px, pz + e)).normalize();
      nor[k] = up.x; nor[k + 1] = up.y; nor[k + 2] = up.z;
      col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
    }
    for (const a of ['position', 'normal', 'color']) geo.attributes[a].needsUpdate = true;
    return slot;
  }
  return { mesh, add };
}

// Value noise for painting decal art, seeded so every run paints the same mark.
function artNoise(seed) {
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const G = 64, grid = Float32Array.from({ length: G * G }, R);
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    const g = (p, q) => grid[(((q % G) + G) % G) * G + (((p % G) + G) % G)];
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  };
  const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.3, y * 2.3) * 0.3 + noise(x * 5.1, y * 5.1) * 0.15;
  return { R, noise, fbm };
}
const step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Height field (canvas rows) to a tangent-space normal map.
function normalFrom(height, size, strength) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  const h = (p, q) => height[Math.min(size - 1, Math.max(0, q)) * size + Math.min(size - 1, Math.max(0, p))];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (h(x + 2, y) - h(x - 2, y)) * strength, dy = (h(x, y + 2) - h(x, y - 2)) * strength;
    const l = Math.hypot(dx, dy, 1), k = (y * size + x) * 4;
    // canvas rows run downwards, texture v runs upwards
    img.data[k] = (-dx / l * 0.5 + 0.5) * 255; img.data[k + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

// Liquid on soil (blood, ichor, oil): a greyscale map to tint with the mark's colour, a normal map
// for the raised edge and a roughness map, so only the deep part shines and the soaked rim is dull.
// kind 'pool' is a slow spread with lobed edges; 'splat' is a thrown hit with fingers and droplets.
// Round dots stamped together read as polka dots; a warped noise outline does not.
export function liquidArt(kind = 'pool', size = 256, seed = 11) {
  const { R, fbm } = artNoise(seed);
  const splat = kind === 'splat';
  // droplets flung outwards, each drawn long along its flight
  const drops = Array.from({ length: splat ? 70 : 22 }, () => {
    const a = R() * 6.283, d = splat ? 0.34 + R() ** 0.8 * 0.6 : 0.68 + R() * 0.28;
    const w = (splat ? 0.008 + R() ** 3 * 0.045 : 0.008 + R() ** 2 * 0.026) * (1.15 - d * 0.6);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, c: Math.cos(a), s: Math.sin(a), w, l: w * (splat ? 1.4 + R() * 2.6 : 1 + R() * 0.5) };
  });
  const height = new Float32Array(size * size);
  const color = document.createElement('canvas'), rough = document.createElement('canvas');
  color.width = color.height = rough.width = rough.height = size;
  const cg = color.getContext('2d'), rg = rough.getContext('2d');
  const ci = cg.createImageData(size, size), ri = rg.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * 2 - 1, v = y / size * 2 - 1;
    const wu = u + (fbm(u * 3.1 + 5, v * 3.1) - 0.5) * 0.34, wv = v + (fbm(u * 3.1, v * 3.1 + 17) - 0.5) * 0.34;
    const r = Math.hypot(wu, wv), a = Math.atan2(wv, wu);
    let edge; // how far inside the liquid this point is, in decal radii
    if (splat) {
      const finger = fbm(Math.cos(a) * 4.5 + 31, Math.sin(a) * 4.5 + 7);
      edge = 0.22 + step(0.42, 0.8, finger) ** 2 * 0.55 - r + (fbm(u * 9, v * 9) - 0.5) * 0.12;
    } else edge = 0.5 - r + (fbm(u * 3.6 + 2, v * 3.6 + 9) - 0.5) * 0.55 + (fbm(u * 11, v * 11) - 0.5) * 0.1;
    for (const o of drops) {
      const dx = u - o.x, dy = v - o.y;
      if (Math.abs(dx) > o.l || Math.abs(dy) > o.l) continue;
      edge = Math.max(edge, (1 - Math.hypot((dx * o.c + dy * o.s) / o.l, (dy * o.c - dx * o.s) / o.w)) * o.w);
    }
    const grain = fbm(x / 3 + 40, y / 3 + 11), clot = fbm(x / 21 + 3, y / 21 + 29);
    const wet = step(0, 0.02, edge), deep = step(0.015, 0.14, edge);
    const soak = step(-0.16, 0, edge + (grain - 0.5) * 0.12) * (1 - wet);
    const k = (y * size + x) * 4;
    // thin liquid shows the soil through it (darker, grainy); the deep part is even, with clots
    const shade = wet ? (150 + deep * 90 - step(0.55, 0.75, clot) * 85 * deep) * (1 - (1 - deep) * (grain - 0.5) * 0.9) : 95 + grain * 60;
    ci.data[k] = ci.data[k + 1] = ci.data[k + 2] = Math.min(255, shade);
    ci.data[k + 3] = 255 * Math.max(wet * (0.8 + deep * 0.16), soak * 0.5);
    ri.data[k] = ri.data[k + 1] = ri.data[k + 2] = 255 * (wet ? 0.96 - step(0, 0.08, edge) * 0.38 + (grain - 0.5) * 0.25 : 1);
    ri.data[k + 3] = 255;
    height[y * size + x] = step(0, 0.05, edge) * 0.5 + deep * step(0.55, 0.75, clot) * 0.25 + (grain - 0.5) * (1 - deep) * 0.45 * (wet || soak);
  }
  cg.putImageData(ci, 0, 0); rg.putImageData(ri, 0, 0);
  const map = new THREE.CanvasTexture(color); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const roughnessMap = new THREE.CanvasTexture(rough); roughnessMap.anisotropy = 8;
  return { map, roughnessMap, normalMap: normalFrom(height, size, size / 60) };
}

// Blast crater art: colour plus a normal map, so a flat mark reads as a bowl with a thrown-up rim.
export function craterArt(size = 256, seed = 5) {
  const { fbm } = artNoise(seed);
  const height = new Float32Array(size * size);
  const color = document.createElement('canvas'); color.width = color.height = size;
  const cg = color.getContext('2d'), ci = cg.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * 2 - 1, v = y / size * 2 - 1, a = Math.atan2(v, u);
    const n = fbm(x / 14, y / 14), fine = fbm(x / 4 + 9, y / 4 + 3), grit = fbm(x / 2.2 + 51, y / 2.2 + 13);
    const r = Math.hypot(u, v) + (n - 0.5) * 0.3;
    const ray = fbm(a * 9 + 20, r * 1.5); // spokes of thrown soil
    const bowl = -(1 - step(0.05, 0.46, r)), rim = Math.exp(-(((r - 0.52) / 0.1) ** 2)) * 0.45;
    const clods = step(0.56, 0.74, fbm(x / 6 + 77, y / 6 + 5)) * step(0.25, 0.45, r) * (1 - step(0.7, 0.95, r));
    height[y * size + x] = bowl * 0.8 + rim + (fine - 0.5) * 0.35 * (1 - step(0.55, 0.95, r)) + clods * 0.22;
    const soot = (1 - step(0.12, 0.5, r)) * (0.6 + n * 0.6), lip = Math.min(1, rim * 2), thrown = step(0.5, 0.64, ray) * (1 - step(0.6, 0.98, r)) * step(0.45, 0.6, r);
    const grain = 0.55 + fine * 0.5 + grit * 0.4, k = (y * size + x) * 4;
    // fresh subsoil on the lip and in the spokes is paler than the weathered surface
    const fresh = Math.max(lip, thrown * 0.7) + clods * 0.5;
    const base = [98 - soot * 56 + fresh * 58, 79 - soot * 46 + fresh * 46, 63 - soot * 37 + fresh * 34];
    for (let c = 0; c < 3; c++) ci.data[k + c] = Math.min(255, base[c] * grain);
    ci.data[k + 3] = 255 * Math.min(1, Math.max((1 - step(0.42, 0.72, r)) * 0.94, lip * 0.85, thrown * 0.7, clods * 0.9));
  }
  cg.putImageData(ci, 0, 0);
  const map = new THREE.CanvasTexture(color); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return { map, normalMap: normalFrom(height, size, size / 13) };
}

// Seeded canvas for decal art: draw(ctx, size, random) paints on a transparent square.
export function decalTexture(draw, size = 256, seed = 7) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  draw(c.getContext('2d'), size, R);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
