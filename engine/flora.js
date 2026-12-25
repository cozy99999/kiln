// Dry-country plants built from real geometry (no alpha cards): grass tufts, twiggy scrub, dead trees.
// Each vertex carries `sway` (0 rooted, 1 tip) so one material can move them all in the wind.
import * as THREE from 'three/webgpu';
import { attribute, float, mx_noise_float, positionLocal, sin, time, varying, vec3 } from 'three/tsl';
import { rng } from './rng.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

export function builder() {
  const pos = [], nor = [], col = [], sway = [], glow = [];
  const vert = (p, n, c, s, e = 0) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); sway.push(s); glow.push(e); };
  return {
    // one tapered strip through `pts`; normals lean outward from `centre` so a clump shades as one soft body
    strip(pts, width, color, centre, tipColor = color, rigid = 0) {
      const a = new THREE.Color(color), b = new THREE.Color(tipColor), n = pts.length - 1;
      let side = V().subVectors(pts[n], pts[0]).cross(UP);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      const at = (i) => {
        const t = i / n, w = width * (1 - t * 0.85) / 2, p = pts[i];
        const norm = V().subVectors(p, centre).normalize().addScaledVector(UP, 0.6).normalize();
        const c = a.clone().lerp(b, t).multiplyScalar(0.55 + 0.45 * Math.min(1, t * 2));   // self-shadowed at the root
        return [V().copy(p).addScaledVector(side, -w), V().copy(p).addScaledVector(side, w), norm, c, rigid ? 0 : t * t];
      };
      for (let i = 0; i < n; i++) {
        const [l0, r0, n0, c0, s0] = at(i), [l1, r1, n1, c1, s1] = at(i + 1);
        vert(l0, n0, c0, s0); vert(r0, n0, c0, s0); vert(r1, n1, c1, s1);
        vert(l0, n0, c0, s0); vert(r1, n1, c1, s1); vert(l1, n1, c1, s1);
      }
    },
    // a solid limb: tapered prism with its own normals
    // A broad leaf along the curve `at(t)`: narrow foot, belly, pointed tip, folded up along the midrib.
    // The fold and the paler vein are what stop a leaf reading as a strip of folded paper.
    leaf(at, width, color, tipColor, seg = 6, fold = 0.22) {
      const a = new THREE.Color(color), b = new THREE.Color(tipColor);
      const row = (i) => {
        const t = i / seg, p = at(t), dir = at(Math.min(1, t + 0.05)).sub(at(Math.max(0, t - 0.05))).normalize();
        const side = V().crossVectors(dir, UP).normalize(), up = V().crossVectors(side, dir).normalize();
        const w = width / 2 * (i === seg ? 0 : (0.22 + 0.78 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.04)) ** 0.75) * (1 - t ** 4 * 0.5));
        const c = a.clone().lerp(b, t * t).multiplyScalar((0.45 + 0.55 * Math.min(1, t * 1.8)) * (1 + 0.16 * Math.sin(i * 2.6)));
        const vein = c.clone().lerp(b, 0.45).multiplyScalar(1.25);
        const edge = (s) => [p.clone().addScaledVector(side, s * w).addScaledVector(up, w * fold * 2),
          up.clone().addScaledVector(side, -s * fold * 1.4).normalize(), c, t * t];
        return [edge(-1), [p, up, vein, t * t], edge(1)];
      };
      let prev = row(0);
      for (let i = 1; i <= seg; i++) {
        const next = row(i);
        for (const k of [0, 1]) {
          const q = [prev[k], prev[k + 1], next[k + 1], prev[k], next[k + 1], next[k]];
          for (const v of i === seg ? q.slice(0, 3) : q) vert(v[0], v[1], v[2], v[3]);
        }
        prev = next;
      }
    },
    limb(p0, p1, r0, r1, color, sides = 6) {
      const dir = V().subVectors(p1, p0).normalize();
      const u = V().crossVectors(dir, Math.abs(dir.y) > 0.9 ? V(1, 0, 0) : UP).normalize(), w = V().crossVectors(dir, u);
      const c = new THREE.Color(color);
      const ring = (p, r, i) => {
        const a = i / sides * Math.PI * 2, n = V().addScaledVector(u, Math.cos(a)).addScaledVector(w, Math.sin(a));
        return [V().copy(p).addScaledVector(n, r * (1 + 0.18 * Math.sin(a * 3 + p.y * 7))), n];
      };
      for (let i = 0; i < sides; i++) {
        const [a, na] = ring(p0, r0, i), [b, nb] = ring(p0, r0, i + 1), [d, nd] = ring(p1, r1, i), [e, ne] = ring(p1, r1, i + 1);
        vert(a, na, c, 0); vert(b, nb, c, 0); vert(e, ne, c, 0);
        vert(a, na, c, 0); vert(e, ne, c, 0); vert(d, nd, c, 0);
      }
    },
    // a lumpy seed pod or gas bulb; `e` is how strongly it shines by itself. Small ones get 20 triangles, not 80:
    // at a few centimetres across the extra facets are never seen, and pods were most of a bulb plant's cost.
    ball(at, r, color, e = 0, squash = 1, detail = r < 0.06 ? 0 : 1) {
      const c = new THREE.Color(color), g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const n = V().fromBufferAttribute(p, i).normalize(), q = V(n.x * r, n.y * r * squash, n.z * r).add(at);
        vert(q, n, c.clone().multiplyScalar(0.6 + 0.4 * (n.y * 0.5 + 0.5)), 0, e);
      }
      g.dispose();
    },
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
      g.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1));
      g.computeBoundingSphere();
      return g;
    },
  };
}

// A tuft of narrow blades arching out of one crown, about 0.5 m.
export function grassGeometry(seed, { blades = 90, width = 1, height = 0.5, colors = ['#6b5a37', '#c9ae72'] } = {}) {
  const R = rng(seed), B = builder(), centre = V(0, 0.05, 0);
  for (let i = 0; i < blades; i++) {
    const a = R() * 6.283, lean = R() ** 0.7, len = height * (0.45 + R() * 0.75), foot = R() * 0.09;
    const out = V(Math.cos(a), 0, Math.sin(a)), base = out.clone().multiplyScalar(foot);
    const mid = base.clone().addScaledVector(out, len * lean * 0.35).setY(len * (0.65 - lean * 0.15));
    const tip = base.clone().addScaledVector(out, len * lean * 0.85).setY(len * (1 - lean * 0.6));
    B.strip([base, mid, tip], (0.022 + R() * 0.014) * width, colors[0], centre, colors[1]);
  }
  return B.build();
}

// A rounded dome of bare wiry stems with pale dry heads, about 0.8 m.
export function scrubGeometry(seed, { stems = 150, width = 1, radius = 0.5, colors = ['#4d4236', '#a89c80', '#c4ad6e'] } = {}) {
  const R = rng(seed), B = builder(), centre = V(0, radius * 0.45, 0);
  for (let i = 0; i < stems; i++) {
    const a = R() * 6.283, up = 0.15 + R() * 0.85, flat = Math.sqrt(1 - up * up), len = radius * (0.75 + R() * 0.45);
    const tip = V(Math.cos(a) * flat * len * 1.15, up * len * 1.15, Math.sin(a) * flat * len * 1.15);
    const jit = () => R.range(-0.07, 0.07);
    const mid = tip.clone().multiplyScalar(0.45).add(V(jit(), jit() + 0.04, jit()));
    B.strip([V(jit(), 0, jit()), mid, tip], 0.028 * width, colors[0], centre, colors[1]);
    for (let k = 0; k < 3; k++) {
      const from = mid.clone().lerp(tip, R()), to = from.clone().add(V(jit() * 2, 0.04 + R() * 0.09, jit() * 2));
      B.strip([from, to], 0.02 * width, colors[1], centre, i % 4 ? colors[1] : colors[2]);
    }
  }
  return B.build();
}

// A leafless, wind-bent tree: trunk and three orders of crooked limbs.
export function deadTreeGeometry(seed, { height = 4.5, color = '#5a4a3d' } = {}) {
  const R = rng(seed), B = builder();
  const grow = (from, dir, len, r, order) => {
    let p = from.clone(), d = dir.clone();
    const parts = order ? 3 : 4;
    for (let i = 0; i < parts; i++) {
      d.add(V(R.range(-0.4, 0.4), R.range(-0.15, 0.35), R.range(-0.4, 0.4))).normalize();
      const q = p.clone().addScaledVector(d, len / parts), r0 = r * (1 - i / parts * 0.55), r1 = r * (1 - (i + 1) / parts * 0.55);
      B.limb(p, q, r0, r1, color, order ? 4 : 8);
      if (order < 3 && i > 0) {
        const side = V(R.range(-1, 1), R.range(0, 0.9), R.range(-1, 1)).normalize();
        grow(q, side, len * R.range(0.45, 0.7), r1 * 0.7, order + 1);
      }
      p = q;
    }
  };
  grow(V(0, -0.15, 0), V(R.range(-0.2, 0.2), 1, R.range(-0.2, 0.2)).normalize(), height * 0.7, height * 0.055, 0);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + R(), out = V(Math.cos(a), 0, Math.sin(a));
    B.limb(V(0, 0.22, 0), out.clone().multiplyScalar(height * 0.16).setY(-0.08), height * 0.03, 0.02, color, 5);   // roots
  }
  return B.build();
}

// Fleshy off-world plant: a rosette of broad arching leaves with coloured tips, and stalks carrying glowing bulbs.
export function bulbPlantGeometry(seed, { leaves = 11, size = 0.8, stalks = 3, colors = ['#24464a', '#b4552e'], bulb = '#ff9a3c', shine = 1.6, seg = 6 } = {}) {
  const R = rng(seed), B = builder(), centre = V(0, 0.1, 0);
  for (let i = 0; i < leaves; i++) {
    const a = i / leaves * 6.283 + R() * 0.5, len = size * (0.55 + R() * 0.6), rise = 0.35 + R() * 0.55;
    const out = V(Math.cos(a), 0, Math.sin(a));
    const curl = 1.6 + R() * 0.8;
    const at = (t) => out.clone().multiplyScalar(0.04 + t * len * (1 - rise * 0.45)).setY(len * rise * Math.sin(t * curl));
    B.leaf(at, size * (0.16 + R() * 0.08), colors[0], colors[1], seg);
  }
  // a few young upright blades fill the heart of the rosette
  for (let i = 0; i < Math.ceil(leaves * 0.45); i++) {
    const a = R() * 6.283, len = size * (0.3 + R() * 0.3), out = V(Math.cos(a), 0, Math.sin(a));
    B.leaf((t) => out.clone().multiplyScalar(0.02 + t * t * len * 0.45).setY(len * t * (1.25 - 0.3 * t)), size * (0.09 + R() * 0.04), colors[0], colors[1], seg);
  }
  for (let i = 0; i < stalks; i++) {
    const a = R() * 6.283, h = size * (0.7 + R() * 0.8), foot = V(Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06);
    const knee = V(Math.cos(a) * h * 0.18, h * 0.6, Math.sin(a) * h * 0.18), top = V(Math.cos(a) * h * 0.24, h, Math.sin(a) * h * 0.24);
    B.limb(foot, knee, size * 0.035, size * 0.022, colors[0], 5);
    B.limb(knee, top, size * 0.022, size * 0.014, colors[0], 5);
    // a small drooping cluster of seed pods reads as a plant; one big ball reads as a street lamp
    for (let j = 0; j < 3; j++) {
      const off = V((R() - 0.5) * 0.12, -j * 0.055 + (R() - 0.5) * 0.04, (R() - 0.5) * 0.12).multiplyScalar(size);
      B.ball(top.clone().add(off), size * (0.022 + R() * 0.018), bulb, shine * (0.45 + R() * 0.55), 1.7, seg > 2 ? 1 : 0);
    }
  }
  return B.build();
}

export function floraMaterial({ wind = 0.09 } = {}) {   // vertex `glow` makes parts shine
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.95, metalness: 0 });
  const p = varying(positionLocal);
  m.colorNode = attribute('color', 'vec3').mul(float(1).add(mx_noise_float(vec3(p.x.mul(14), p.y.mul(3), p.z.mul(14))).mul(0.3)));
  // positionLocal is already placed per instance here, so neighbours gust out of step.
  const gust = sin(time.mul(1.7).add(positionLocal.x.mul(0.35)).add(positionLocal.z.mul(0.22)))
    .add(sin(time.mul(4.3).add(positionLocal.x.mul(2.1))).mul(0.3));
  const push = gust.add(0.6).mul(attribute('sway', 'float')).mul(wind);
  m.positionNode = positionLocal.add(vec3(push, 0, push.mul(0.5)));
  m.emissiveNode = attribute('color', 'vec3').mul(attribute('glow', 'float'));
  return m;
}

// Hide tiles of small plants beyond `far` metres: they are under a pixel wide there and only cost triangles.
// A tile scattered with `lod` swaps to its thinner stand-in once its near edge is `lod.from` metres away.
// Beyond `shade` metres a tile stops casting: a small plant's shadow is a few pixels there, and costs a whole draw.
export function cullFar(meshes, camera, far, shade = 45) {
  for (const m of meshes) {
    const c = m.boundingSphere.center, d = Math.hypot(c.x - camera.position.x, c.z - camera.position.z) - m.boundingSphere.radius;
    const { low, from, cast } = m.userData;
    if (cast !== undefined) m.castShadow = cast && d < shade;
    m.visible = d < (low ? Math.min(from, far) : far);
    if (low) low.visible = d >= from && d < far;
  }
}

// Instance `geometries` over `spots` ({x, y, z, s, ry}, or rot/scale triples and a grey `shade`), split into square tiles so the unseen ones are culled.
// `lod: {geometries, from}` adds a cheaper copy of each tile (fewer, wider blades) that cullFar shows far off.
export function scatter(parent, geometries, spots, material, { tile = 40, cast = true, lod = null, mix = Infinity } = {}) {
  const bins = new Map(), o = new THREE.Object3D(), tint = new THREE.Color();
  spots.forEach((s, i) => {
    // `mix`: how many variants any one tile uses. Every variant in every tile is a draw call of its own, and
    // the eye only needs a couple side by side; which couple changes from tile to tile.
    const n = geometries.length, tx = Math.floor(s.x / tile), tz = Math.floor(s.z / tile);
    const g = mix >= n ? i % n : (((tx * 7 + tz * 13) % n) + n + (i % mix)) % n, key = g + ':' + Math.floor(s.x / tile) + ':' + Math.floor(s.z / tile);
    if (!bins.has(key)) bins.set(key, { g, list: [] });
    bins.get(key).list.push(s);
  });
  return [...bins.values()].map(({ g, list }) => {
    const make = (geo) => {
      const mesh = new THREE.InstancedMesh(geo, material, list.length);
      list.forEach((s, i) => {
        o.position.set(s.x, s.y, s.z);
        if (s.rot) o.rotation.set(...s.rot); else o.rotation.set(0, s.ry || 0, 0);
        if (s.scale) o.scale.set(...s.scale); else o.scale.setScalar(s.s || 1);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        if (s.shade !== undefined) mesh.setColorAt(i, tint.setScalar(s.shade));
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = mesh.userData.cast = cast; mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const mesh = make(geometries[g]);
    if (lod) {
      const low = make(lod.geometries[g % lod.geometries.length]);
      low.castShadow = false; low.userData = {}; low.visible = false;   // the stand-in is only shown far off
      Object.assign(mesh.userData, { low, from: lod.from });
    }
    return mesh;
  });
}
