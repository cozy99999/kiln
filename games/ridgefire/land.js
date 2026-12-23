// Ground (with craters), grass, water and the far landscape. Reads the world only.
import * as THREE from 'three';
import { groundMaterial } from '../../engine/forge.js';
import { noise2, rng } from '../../engine/rng.js';
import { X0, Z0, NX, NZ } from './levels.js';
import { heightAt } from './world.js';

const X1 = X0 + NX - 1, Z1 = Z0 + NZ - 1;
const C = (s) => new THREE.Color(s);
const GREEN = { grass: C('#4f6422'), grass2: C('#6f7a2a'), dry: C('#968238'), soil: C('#4d3a27'), soil2: C('#33261a'), rock: C('#7b7266'), mud: C('#5a4c38') };
const SAND = { grass: C('#c29360'), grass2: C('#b07c4c'), dry: C('#d2a873'), soil: C('#7d5234'), soil2: C('#5c3a25'), rock: C('#a9603f'), mud: C('#8a6340') };
const FIELDS = ['#6c7a35', '#8b8a42', '#b29c56', '#566a2e', '#7c6a44', '#a3a052'].map(C);

function meshOf(pos, col, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

// a tuft of thin bent blades
function tuftGeo() {
  const R = rng(5), pos = [], col = [], nor = [];
  for (let b = 0; b < 22; b++) {
    const a = R() * 6.28, r = R() * 0.42, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.07 + R() * R() * 0.3, lean = 0.04 + R() * 0.14;
    const sx = Math.cos(a + 1.57) * 0.012, sz = Math.sin(a + 1.57) * 0.012;
    pos.push(x - sx, 0, z - sz, x + sx, 0, z + sz, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
    const k = 0.75 + R() * 0.4;
    col.push(0.95 * k, 0.95 * k, 0.95 * k, 0.95 * k, 0.95 * k, 0.95 * k, 1.3 * k, 1.3 * k, 1.05 * k);
    for (let i = 0; i < 3; i++) nor.push(0, 1, 0);
    // the back of each blade as its own triangle: a double-sided material would flip the normal and light it black
    const n = pos.length - 9;
    for (const v of [1, 0, 2]) { pos.push(...pos.slice(n + v * 3, n + v * 3 + 3)); col.push(...(v === 2 ? [1.3 * k, 1.3 * k, 1.05 * k] : [0.95 * k, 0.95 * k, 0.95 * k])); nor.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

function ripples() {
  const n = noise2(9), S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x2 = c.getContext('2d'), img = x2.createImageData(S, S), wrap = (v) => Math.sin(v / S * Math.PI * 2) * 3;
  const h = (i, j) => n.fbm(wrap(i) + wrap(j + 64), wrap(j) + wrap(i + 128));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const k = (i + S * j) * 4;
    img.data[k] = 128 + (h(i, j) - h(i + 1, j)) * 500; img.data[k + 1] = 128 + (h(i, j) - h(i, j + 1)) * 500; img.data[k + 2] = 255; img.data[k + 3] = 255;
  }
  x2.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40);
  return t;
}

export function createLand(engine) {
  const { scene } = engine, group = new THREE.Group(); scene.add(group);
  const mats = {
    grass: groundMaterial('grass', { vertexColors: true, tile: 5, bump: 1.4, roughness: 1 }),
    sand: groundMaterial('sand', { vertexColors: true, tile: 6, bump: 1.2 }),
  };
  const tuft = tuftGeo(), tuftMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const waterTex = ripples();
  const waterMat = new THREE.MeshStandardMaterial({ color: '#33493f', roughness: 0.06, metalness: 0.35, normalMap: waterTex, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.9 });
  let world, H0, mesh, tufts, spots = [], pal = GREEN, desert = false, noise;

  // far (0..1) drops the fine noise: the coarse far mesh would smear it into stripes
  const colourAt = (x, z, y, slope, dug, out, far = 0) => {
    const a = THREE.MathUtils.lerp(noise.fbm(x / 17, z / 17), noise.fbm(x / 150, z / 150), far);
    const b = THREE.MathUtils.lerp(noise.fbm(x / 4 + 40, z / 4), 0.5, far);
    out.copy(pal.grass).lerp(pal.grass2, THREE.MathUtils.smoothstep(a, 0.35, 0.65)).lerp(pal.dry, THREE.MathUtils.smoothstep(b, 0.55, 0.75) * 0.8);
    if (slope > 0.75) out.lerp(pal.rock, THREE.MathUtils.smoothstep(slope, 0.75, 1.4));
    if (desert && y > 9) out.lerp(pal.rock, 0.5 + 0.5 * Math.sin(y * 1.4 + a * 3));
    if (world.water !== undefined) out.lerp(pal.mud, 1 - THREE.MathUtils.smoothstep(y, world.water + 0.2, world.water + 2));
    if (dug > 0.05) out.lerp(b > 0.5 ? pal.soil : pal.soil2, Math.min(1, dug * 2.2));
    return out.multiplyScalar(0.86 + b * 0.28);
  };

  function paint() {
    const H = world.H, g = mesh.geometry, p = g.attributes.position, c = g.attributes.color, col = new THREE.Color();
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = i + NX * j, y = H[k], x = X0 + i, z = Z0 + j;
      const sx = H[k + (i < NX - 1 ? 1 : 0)] - H[k - (i > 0 ? 1 : 0)], sz = H[k + (j < NZ - 1 ? NX : 0)] - H[k - (j > 0 ? NX : 0)];
      // loose clods roughen dug ground
      const dug = Math.abs(H0[k] - y), rough = dug > 0.15 ? (noise(x * 0.9, z * 0.9) - 0.5) * 0.45 : 0;
      p.setY(k, y + rough);
      colourAt(x, z, y, Math.hypot(sx, sz) / 2, dug, col); c.setXYZ(k, col.r, col.g, col.b);
    }
    p.needsUpdate = c.needsUpdate = true; g.computeVertexNormals();
  }

  function placeTufts() {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    spots.forEach((t, n) => {
      const i = Math.round(t.x - X0) + NX * Math.round(t.z - Z0), y = heightAt(world, t.x, t.z);
      const gone = Math.abs(H0[i] - world.H[i]) > 0.25 || (world.water !== undefined && y < world.water + 0.3);
      tufts.setMatrixAt(n, m.compose(v.set(t.x, y - 0.02, t.z), q.setFromAxisAngle(up, t.a), s.setScalar(gone ? 0 : t.s)));
      // each tuft takes the colour of the ground it grows from
      tufts.setColorAt(n, colourAt(t.x, t.z, y, 0, 0, c));
    });
    tufts.instanceMatrix.needsUpdate = true; tufts.instanceColor.needsUpdate = true;
  }

  // height of the countryside at any point, joined to the edge of the field
  function groundAt(x, z) {
    const cx = Math.min(X1, Math.max(X0, x)), cz = Math.min(Z1, Math.max(Z0, z));
    const d = Math.hypot(x - cx, z - cz), t = THREE.MathUtils.smoothstep(d, 0, 90), far = THREE.MathUtils.smoothstep(d, 120, 600);
    const roll = 2 + noise.fbm(x / 110, z / 110) * 14 + far * noise.fbm(x / 260 + 9, z / 260) * (desert ? 90 : 75);
    return THREE.MathUtils.lerp(heightAt(world, cx, cz), roll, t);
  }

  // countryside beyond the playable strip: fields, hills, blue distance
  function farLand() {
    const axis = (lo, hi, step) => {
      const a = [];
      for (let v = lo - 900; v < lo - 40; v += 40) a.push(v);
      for (let v = lo - 40; v < lo; v += 8) a.push(v);
      for (let v = lo; v < hi; v += step) a.push(v);
      for (let v = hi; v < hi + 40; v += 8) a.push(v);
      for (let v = hi + 40; v <= hi + 900; v += 40) a.push(v);
      return a;
    };
    // 1 m steps along the field: coarser ones leave slivers of sky at the join
    const xs = axis(X0, X1, 1), zs = axis(Z0, Z1, 1), nx = xs.length, nz = zs.length;
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), idx = [], c = new THREE.Color();
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = xs[i], z = zs[j], t = THREE.MathUtils.smoothstep(Math.hypot(x - Math.min(X1, Math.max(X0, x)), z - Math.min(Z1, Math.max(Z0, z))), 0, 90);
      const y = groundAt(x, z), k = i + nx * j;
      pos.set([x, y, z], k * 3);
      colourAt(x, z, y, desert && y > 25 ? 1 : 0, 0, c, Math.min(1, t * 5));
      const wx = x + noise(x / 40, z / 40) * 30, wz = z + noise(z / 40, x / 40) * 30, id = Math.floor(wx / 55) * 31 + Math.floor(wz / 45) * 17;
      if (!desert) c.lerp(FIELDS[((id % 6) + 6) % 6], t * 0.75);
      col.set([c.r, c.g, c.b], k * 3);
    }
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      if (xs[i] >= X0 && xs[i + 1] <= X1 && zs[j] >= Z0 && zs[j + 1] <= Z1) continue;
      const a = i + nx * j, b = a + 1, d = a + nx, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const m = new THREE.Mesh(meshOf(pos, col, new Uint32Array(idx)), desert ? mats.sand : mats.grass);
    m.receiveShadow = true;
    return m;
  }

  return {
    groundAt,
    build(w) {
      group.traverse((o) => o.geometry && o.geometry !== tuft && o.geometry.dispose()); group.clear();
      world = w; desert = !!w.L.desert; pal = desert ? SAND : GREEN; noise = noise2(w.level * 13 + 3); H0 = Float32Array.from(w.H);
      const pos = new Float32Array(NX * NZ * 3), idx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
      for (let j = 0, k = 0; j < NZ; j++) for (let i = 0; i < NX; i++, k++) pos.set([X0 + i, H0[k], Z0 + j], k * 3);
      for (let j = 0, n = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++, n += 6) {
        const a = i + NX * j; idx.set([a, a + NX, a + 1, a + 1, a + NX, a + NX + 1], n);
      }
      mesh = new THREE.Mesh(meshOf(pos, new Float32Array(NX * NZ * 3), idx), desert ? mats.sand : mats.grass);
      mesh.receiveShadow = true; mesh.castShadow = true; group.add(mesh);
      paint();
      group.add(farLand());
      // grass thickest round the two tanks, where the camera looks closest
      const R = rng(w.level + 11); spots = [];
      const count = (engine.quality === 'low' ? 7000 : 24000) * (desert ? 0.2 : 1);
      while (spots.length < count) {
        const near = R() < 0.65, s = w.L.start[R() < 0.6 ? 0 : 1];
        const x = near ? s.x + (R() - 0.5) * (R() - 0.2) * 70 : X0 + 2 + R() * (NX - 4), z = near ? (R() - 0.5) * (R() + 0.1) * 60 : Z0 + 2 + R() * (NZ - 4);
        if (x > X0 + 1 && x < X1 - 1 && z > Z0 + 1 && z < Z1 - 1) spots.push({ x, z, a: R() * 6.28, s: 0.6 + R() * R() * 1.2 });
      }
      tufts = new THREE.InstancedMesh(tuft, tuftMat, spots.length); tufts.receiveShadow = true; tufts.frustumCulled = false;
      placeTufts(); group.add(tufts);
      if (w.water !== undefined) {
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(NX + 40, NZ + 60).rotateX(-Math.PI / 2), waterMat);
        plane.position.set((X0 + X1) / 2, w.water, (Z0 + Z1) / 2); plane.receiveShadow = true; group.add(plane);
      }
    },
    crater() { paint(); placeTufts(); },
    update(time) { waterTex.offset.set(time * 0.006, time * 0.011); },
  };
}
