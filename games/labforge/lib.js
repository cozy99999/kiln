// Shared helpers: noise, custom geometry, painting.
import * as THREE from 'three';
import { toCreasedNormals, mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE, toCreasedNormals, mergeGeometries, mergeVertices };

const hash = (x, y, z) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y = 0, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash(X, Y, Z), hash(X + 1, Y, Z), u), l(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u), v),
    l(l(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u), l(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u), v), w) * 2 - 1;
}
export const fbm = (x, y, z, o = 3) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; };
export function rand(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp01 = (t) => Math.min(1, Math.max(0, t));
export const smooth = (a, b, t) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };

// Grid surface from fn(u, v) -> Vector3, u closed if wrap.
export function grid(nu, nv, fn, wrap = true) {
  const pos = [], idx = [], cols = wrap ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) { const p = fn(i / nu, j / nv); pos.push(p.x, p.y, p.z); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * cols + i, b = j * cols + (i + 1) % cols, c = a + cols, d = b + cols;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// Surface of revolution about +y. profile: [[r, y], ...] bottom to top. mod(theta, y, r) -> radius.
export function lathe(profile, seg = 64, mod, sub = 0.012, crease = 0.6) {
  const pts = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i], [r1, y1] = profile[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(r1 - r0, y1 - y0) / sub));
    for (let k = 0; k < n; k++) pts.push([r0 + (r1 - r0) * k / n, y0 + (y1 - y0) * k / n]);
  }
  pts.push(profile[profile.length - 1]);
  const g = grid(seg, pts.length - 1, (u, v) => {
    const [r, y] = pts[Math.round(v * (pts.length - 1))], t = -u * Math.PI * 2;
    const rr = mod && r > 0 ? mod(t, y, r) : r;
    return V(Math.cos(t) * rr, y, Math.sin(t) * rr);
  });
  return toCreasedNormals(g, crease);
}

// Vertex colours from fn(position, normal) -> THREE.Color.
export function paint(g, fn) {
  const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3);
  const a = V(), b = V();
  for (let i = 0; i < p.count; i++) fn(a.fromBufferAttribute(p, i), b.fromBufferAttribute(n, i)).toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// A tileable bumpy normal map, for cast iron / paint / bark grain.
export function grainNormal(size = 256, cells = 32, strength = 2, stretch = 1) {
  const h = new Float32Array(size * size);
  const lat = (n, x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, f = (a, b) => hash((a + n) % n, (b + Math.round(n / stretch)) % Math.round(n / stretch), n); const l = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t); return l(l(f(X, Y), f(X + 1, Y), u), l(f(X, Y + 1), f(X + 1, Y + 1), u), v); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let s = 0;
    for (const [m, a] of [[1, 0.6], [2, 0.3], [4, 0.15]]) s += a * lat(cells * m, x / size * cells * m, y / size * cells * m / stretch);
    h[y * size + x] = s;
  }
  const data = new Uint8Array(size * size * 4);
  const H = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = V((H(x - 1, y) - H(x + 1, y)) * strength, (H(x, y - 1) - H(x, y + 1)) * strength, 1).normalize();
    data.set([n.x * 127.5 + 127.5, n.y * 127.5 + 127.5, n.z * 127.5 + 127.5, 255], (y * size + x) * 4);
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// A bag of painted parts that become one mesh. UVs are box projected at 'tile' metres.
export class Bag {
  constructor(tile = 0.3) { this.parts = []; this.tile = tile; }
  add(geo, color, { at, rot, scale, quat } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const q = quat || new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0])));
    g.applyMatrix4(new THREE.Matrix4().compose(V(...(at || [0, 0, 0])), q, V(...(scale || [1, 1, 1]))));
    if (typeof color === 'function') paint(g, color);
    else if (color != null) { const c = new THREE.Color(color); paint(g, () => c); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i += 3) {
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 3; k++) { x += Math.abs(n.getX(i + k)); y += Math.abs(n.getY(i + k)); z += Math.abs(n.getZ(i + k)); }
      for (let k = i; k < i + 3; k++) {
        const [u, v] = y >= x && y >= z ? [p.getX(k), p.getZ(k)] : x >= z ? [p.getZ(k), p.getY(k)] : [p.getX(k), p.getY(k)];
        uv[k * 2] = u / this.tile; uv[k * 2 + 1] = v / this.tile;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.parts.push(g);
    return this;
  }
  // part whose +y axis points along dir
  along(geo, color, at, dir, scale) { return this.add(geo, color, { at, scale, quat: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...dir).normalize()) }); }
  mesh(material) { return new THREE.Mesh(mergeGeometries(this.parts, false), material); }
}

export const paintMaterial = ({ roughness = 0.6, metalness = 0, normalMap = null, bump = 0.5, side } = {}) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, normalMap, normalScale: new THREE.Vector2(bump, bump), ...(side != null ? { side } : {}) });
