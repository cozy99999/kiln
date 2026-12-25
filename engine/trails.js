// Things that streak: light trails and skid marks (ribbons), sparks (stretched points), pools of light on the ground.
import * as THREE from 'three';

/**
 * A ribbon laid down point by point. life: seconds until a point has faded (Infinity = skid marks that stay until overwritten).
 * add(at: Vector3, side: Vector3 (half width), strength 0..1); lift() breaks the line; update(dt).
 */
const edges = {};
/** Opacity across a ribbon: a hot core that fades out (light), or a flat band with a worn edge (rubber, mud). */
function softEdge(soft) {
  if (edges[soft]) return edges[soft];
  const n = 64, d = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = Math.abs((i + 0.5) / n * 2 - 1);
    d.set([255, 255, 255, 255 * (soft ? Math.max(0, Math.exp(-x * x * 7) - 0.001) : 1 - THREE.MathUtils.smoothstep(x, 0.7, 1))], i * 4);
  }
  const t = new THREE.DataTexture(d, n, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return edges[soft] = t;
}

let blob;
/** The dark patch under a vehicle or crate that stands on the ground. Screen-space occlusion is too thin to hold a car down at night. */
export function contactShadow(length, width, { opacity = 0.85, y = 0.02 } = {}) {
  if (!blob) {
    const n = 64, d = new Uint8Array(n * n * 4), s = THREE.MathUtils.smoothstep;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.max(0, Math.abs((i + 0.5) / n * 2 - 1) - 0.55) / 0.45, z = Math.max(0, Math.abs((j + 0.5) / n * 2 - 1) - 0.4) / 0.6;
      d[(j * n + i) * 4 + 3] = 255 * (1 - s(Math.hypot(x, z), 0, 1));
    }
    blob = new THREE.DataTexture(d, n, n); blob.minFilter = blob.magFilter = THREE.LinearFilter; blob.needsUpdate = true;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(length, width).rotateX(-Math.PI / 2).translate(0, y, 0), new THREE.MeshBasicMaterial({ color: 0, map: blob, opacity, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  m.renderOrder = 1;
  return m;
}

export function createRibbon(scene, { points = 64, color = '#ffffff', gain = 1, opacity = 1, life = 0.5, additive = true, soft = additive } = {}) {
  const pos = new Float32Array(points * 6), rgba = new Float32Array(points * 8), index = [];
  const c = new THREE.Color(color).multiplyScalar(gain);
  const age = new Float32Array(points).fill(1e9), force = new Float32Array(points), joined = new Uint8Array(points);
  const geo = new THREE.BufferGeometry();
  const P = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), C = new THREE.BufferAttribute(rgba, 4).setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < points; i++) { const a = i * 2, b = ((i + 1) % points) * 2; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const I = new THREE.BufferAttribute(new Uint32Array(index), 1).setUsage(THREE.DynamicDrawUsage);
  const uv = new Float32Array(points * 4);
  for (let i = 0; i < points; i++) uv.set([0.02, 0.5, 0.98, 0.5], i * 4);
  geo.setAttribute('position', P); geo.setAttribute('color', C); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(I);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: softEdge(soft), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: !additive, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: !additive }));
  mesh.frustumCulled = false; mesh.renderOrder = additive ? 4 : 1;
  scene.add(mesh);
  let head = 0, open = false, dirty = true;
  const link = (i, on) => { // the quad from point i to the next one
    const a = i * 2, b = ((i + 1) % points) * 2, o = i * 6;
    I.array.set(on ? [a, a + 1, b, b, a + 1, b + 1] : [0, 0, 0, 0, 0, 0], o); joined[i] = on ? 1 : 0;
  };
  for (let i = 0; i < points; i++) link(i, false);
  return {
    mesh,
    add(at, side, strength = 1) {
      const i = head, prev = (head + points - 1) % points;
      for (const s of [-1, 1]) { const k = i * 6 + (s > 0 ? 3 : 0); pos[k] = at.x + side.x * s; pos[k + 1] = at.y + side.y * s; pos[k + 2] = at.z + side.z * s; }
      age[i] = 0; force[i] = strength;
      link(i, false); link(prev, open);
      open = true; head = (head + 1) % points; dirty = true;
    },
    lift() { open = false; },
    clear() { open = false; for (let i = 0; i < points; i++) { link(i, false); age[i] = 1e9; } dirty = true; },
    update(dt) {
      if (life === Infinity && !dirty) return;
      for (let i = 0; i < points; i++) {
        age[i] += dt;
        const f = life === Infinity ? force[i] : force[i] * Math.max(0, 1 - age[i] / life) ** 1.6;
        for (let s = 0; s < 2; s++) { const k = i * 8 + s * 4; rgba[k] = c.r; rgba[k + 1] = c.g; rgba[k + 2] = c.b; rgba[k + 3] = f * opacity; }
      }
      P.needsUpdate = C.needsUpdate = I.needsUpdate = true; dirty = false;
    },
  };
}

/** Hot sparks that fly, bounce once and streak along their own path. burst(at, {dir, count, speed, spread}). */
export function createSparks(scene, { capacity = 260, color = '#ffb45a', gain = 7, life = 0.7, width = 0.018 } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(gain), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), capacity);
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  scene.add(mesh);
  const live = Array.from({ length: capacity }, () => ({ t: 9, life: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), floor: 0 }));
  const m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), mid = new THREE.Vector3();
  let next = 0, busy = true;
  return {
    mesh,
    burst(at, { dir = { x: 0, y: 1, z: 0 }, count = 12, speed = 9, spread = 0.5, floor = at.y - 0.4 } = {}) {
      for (let i = 0; i < count; i++) {
        const s = live[next++ % capacity], k = speed * (0.35 + Math.random() * 0.9);
        s.t = 0; s.life = life * (0.4 + Math.random() * 0.8); s.floor = floor; s.p.copy(at);
        s.v.set(dir.x + (Math.random() - 0.5) * spread * 2, dir.y + (Math.random() - 0.3) * spread * 2, dir.z + (Math.random() - 0.5) * spread * 2).multiplyScalar(k);
      }
      busy = true;
    },
    update(dt, camera) {
      if (!busy) return;
      busy = false;
      live.forEach((s, i) => {
        s.t += dt;
        if (s.t >= s.life) { m.makeScale(0, 0, 0); mesh.setMatrixAt(i, m); return; }
        busy = true;
        s.v.y -= 14 * dt; s.p.addScaledVector(s.v, dt);
        if (s.p.y < s.floor && s.v.y < 0) { s.p.y = s.floor; s.v.y *= -0.45; s.v.x *= 0.7; s.v.z *= 0.7; }
        const fade = 1 - s.t / s.life, long = Math.min(1.4, s.v.length() * 0.035) * fade + 0.02;
        X.copy(s.v).normalize(); Z.copy(camera.position).sub(s.p).normalize(); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y);
        m.makeBasis(X.multiplyScalar(long), Y.multiplyScalar(width * (0.4 + fade)), Z).setPosition(mid.copy(s.p));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** A round soft spot, brightest in the middle; for pools of light and lamp halos. */
export function glowMap(size = 128, power = 2) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), d = g.createImageData(size, size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const r = Math.hypot(i + 0.5 - size / 2, j + 0.5 - size / 2) / (size / 2), k = (j * size + i) * 4;
    d.data[k] = d.data[k + 1] = d.data[k + 2] = 255 * Math.max(0, 1 - r) ** power; d.data[k + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return new THREE.CanvasTexture(c);
}

/**
 * Material for a decal that LIGHTS what is under it (dst + dst * colour) instead of painting over it:
 * hundreds of lamp pools for the price of a few triangles, with the road's own texture showing.
 */
export const poolMaterial = (o = {}) => new THREE.MeshBasicMaterial({ map: glowMap(), transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...o });

/**
 * Light lying on ground that slopes, bends or steps, in one draw call. A flat pool plane is cut off with a hard edge wherever the ground rises
 * through it, so each pool here is a small grid laid on the ground.
 * pools: [{ s, d, w, len, color: THREE.Color }] (colour may exceed 1); at(s, d) -> [x, y, z] gives the ground at a point along and across.
 */
export function createPools(scene, pools, at, { along = 10, across = 8, lift = 0.05, map = glowMap(128, 1.7) } = {}) {
  const pos = [], uv = [], col = [], index = [];
  for (const p of pools) {
    const base = pos.length / 3;
    for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) {
      const u = i / along, v = j / across, q = at(p.s + (u - 0.5) * p.len, p.d + (v - 0.5) * p.w);
      pos.push(q[0], q[1] + lift, q[2]); uv.push(u, v); col.push(p.color.r, p.color.g, p.color.b);
      if (i < along && j < across) { const a = base + i * (across + 1) + j, b = a + across + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  const mat = poolMaterial({ map, color: '#ffffff' }); mat.vertexColors = true; mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 1; mesh.frustumCulled = false; scene.add(mesh);
  return mesh;
}

/**
 * Lay a flat decal that moves with something (headlight beams, a shadow) on ground that slopes or bends. Build it from a subdivided plane.
 * `const lay = draped(mesh)` once; every frame, after moving the parent, `lay((x, z, world) => groundHeight, lift)`; x, z are the point in the mesh's own frame.
 */
export function draped(mesh) {
  const a = mesh.geometry.attributes.position, rest = a.array.slice(), v = new THREE.Vector3(), inv = new THREE.Matrix4();
  a.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false;
  return (ground, lift = 0.06) => {
    mesh.updateWorldMatrix(true, false); inv.copy(mesh.matrixWorld).invert();
    for (let i = 0; i < a.count; i++) {
      const x = rest[i * 3], z = rest[i * 3 + 2];
      v.set(x, rest[i * 3 + 1], z).applyMatrix4(mesh.matrixWorld);
      v.y = ground(x, z, v) + lift; v.applyMatrix4(inv); a.setXYZ(i, v.x, v.y, v.z);
    }
    a.needsUpdate = true;
  };
}
