// The island itself: ground, sea, vegetation, lighthouse, boats, clouds, birds.
import * as THREE from 'three';
import { cameraViewMatrix, clamp, float, floor, ivec2, mix, positionWorld, select, sin, smoothstep, step, textureLoad, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { Forge, forgeMaterial } from '../../engine/forge.js';
import { rng, noise2 } from '../../engine/rng.js';
import { N, TILE, LAND_Y, SAND, GRASS, FOREST, HILL, ROCK, worldX, id } from './map.js';

export function buildTerrain(engine, map, mat, trees) {
  const { scene } = engine, R = rng(engine.seed + 3), n = noise2(engine.seed + 71);
  const half = N * TILE / 2;

  // Ground: one flat-shaded mesh with a colour per triangle.
  const surfaces = {}, c = new THREE.Color();
  const vert = (x, z) => [(x - N / 2) * TILE, map.h[z * map.V + x], (z - N / 2) * TILE];
  const paint = (a, b, d) => {
    const y = (a[1] + b[1] + d[1]) / 3, v = n.fbm((a[0] + b[0]) / 40, (a[2] + d[2]) / 40);
    const steep = Math.max(a[1], b[1], d[1]) - Math.min(a[1], b[1], d[1]);
    let mat = 'grass';
    if (y < -0.2) { mat = 'sand'; c.set('#c9b98a').lerp(new THREE.Color('#3f6f78'), Math.min(1, -y / 4)); }
    else if (y < 0.95) { mat = 'sand'; c.set('#ecd9a0'); }
    else if (y > 21) { mat = 'snow'; c.set('#f4f7fb'); }
    else if (y > 14 || steep > 3.2) { mat = 'rock'; c.set('#8f8a83').lerp(new THREE.Color('#6f6a68'), v); }
    else if (y > 7) c.set('#56734a').lerp(new THREE.Color('#77795c'), v);
    else c.set('#7f9657').lerp(new THREE.Color('#5c7c47'), Math.min(1, Math.max(0, (v - 0.35) * 3)));
    c.multiplyScalar(0.94 + R() * 0.1);
    const s = (surfaces[mat] ||= { pos: [], col: [] });
    for (const p of [a, b, d]) { s.pos.push(...p); s.col.push(c.r, c.g, c.b); }
  };
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      const a = vert(x, z), b = vert(x + 1, z), d = vert(x, z + 1), e = vert(x + 1, z + 1);
      paint(a, d, b); paint(b, d, e);
    }
  const land = new Forge();
  for (const [name, s] of Object.entries(surfaces)) {
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
    gg.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3));
    land.add(gg, null, { mat: name, keepColor: true });
  }
  const ground = new THREE.Mesh(land.build(), forgeMaterial({ roughness: 0.95 }));
  ground.receiveShadow = ground.castShadow = true;
  scene.add(ground);

  // Sea: depth comes from a heightmap texture, giving shallows and animated foam at the shore.
  const tex = new THREE.DataTexture(Float32Array.from(map.h), map.V, map.V, THREE.RedFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const time = uniform(0);
  // height of the sea bed under a world point, bilinear between heightmap samples
  const bed = (p) => {
    const g = p.div(float(TILE)).add(N / 2), at = clamp(g, 0, N - 0.001), i = floor(at), f = at.sub(i), k = ivec2(i);
    const h = (x, y) => textureLoad(tex, k.add(ivec2(x, y))).r;
    const outside = g.x.lessThan(0).or(g.y.lessThan(0)).or(g.x.greaterThan(N)).or(g.y.greaterThan(N));
    return select(outside, float(-5), mix(mix(h(0, 0), h(1, 0), f.x), mix(h(0, 1), h(1, 1), f.x), f.y));
  };
  const wave = (p) => sin(p.x.mul(0.21).add(time.mul(1.1))).mul(0.5)
    .add(sin(p.y.mul(0.17).sub(time.mul(0.8)).add(p.x.mul(0.06))).mul(0.5))
    .add(sin(p.x.add(p.y).mul(0.55).add(time.mul(1.9))).mul(0.22))
    .add(sin(p.x.mul(0.8).sub(p.y).mul(0.9).sub(time.mul(2.3))).mul(0.1));
  const sea = new THREE.MeshStandardNodeMaterial({ transparent: true });
  sea.roughness = 0.22; sea.metalness = 0.15;
  const wp = positionWorld.xz, depth = bed(wp).negate();
  const water3 = mix(vec3(0.16, 0.66, 0.62), vec3(0.015, 0.13, 0.27), smoothstep(0.2, 4.6, depth));
  const lap = depth.add(sin(time.mul(1.6).add(wp.x.mul(0.4)).add(wp.y.mul(0.3))).mul(0.16));
  const line = float(1).sub(smoothstep(0, 0.12, depth.sub(1.1).sub(sin(time.mul(0.9)).mul(0.45)).abs()));
  const foam = float(1).sub(smoothstep(0, 0.55, lap))
    .add(line.mul(0.35).mul(step(0, sin(wp.x.mul(0.7)).mul(sin(wp.y.mul(0.6))).add(0.4))));
  sea.colorNode = vec4(mix(water3, vec3(0.85, 0.93, 0.92), clamp(foam, 0, 1)), mix(0.72, 1, smoothstep(0, 1.8, depth)));
  const w0 = wave(wp);
  const wn = vec3(wave(wp.add(vec2(0.6, 0))).sub(w0).mul(-0.28), 1, wave(wp.add(vec2(0, 0.6))).sub(w0).mul(-0.28)).normalize();
  sea.normalNode = cameraViewMatrix.mul(vec4(wn, 0)).xyz.normalize();
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), sea);
  water.receiveShadow = false; // shadows on the sea would show the edge of the shadow map
  scene.add(water);

  // Vegetation and rocks, kept per tile so construction can clear them.
  const rock = new Forge().ball(0.7, '#9b958d', { at: [0, -0.35, 0], detail: 0 }).build();
  const kinds = [...trees, rock].map((g, i) => engine.batch(g, mat, [3000, 3000, 4000, 500][i], { grow: 0 }));
  const onTile = new Map();
  const heightAt = (wx, wz) => {
    const gx = Math.min(N - 0.001, Math.max(0, wx / TILE + N / 2)), gz = Math.min(N - 0.001, Math.max(0, wz / TILE + N / 2));
    const x = gx | 0, z = gz | 0, fx = gx - x, fz = gz - z, h = (i, j) => map.h[j * map.V + i];
    return fx + fz <= 1 ? h(x, z) + (h(x + 1, z) - h(x, z)) * fx + (h(x, z + 1) - h(x, z)) * fz
      : h(x + 1, z + 1) + (h(x, z + 1) - h(x + 1, z + 1)) * (1 - fx) + (h(x + 1, z) - h(x + 1, z + 1)) * (1 - fz);
  };
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      const i = id(x, z), t = map.type[i];
      const count = t === FOREST ? 4 : t === HILL ? (R.chance(0.6) ? 2 : 0) : t === GRASS ? (R.chance(0.09) ? 1 : 0) : t === SAND ? (R.chance(0.03) ? 1 : 0) : t === ROCK ? (R.chance(0.25) ? 1 : 0) : 0;
      for (let k = 0; k < count; k++) {
        const wx = worldX(x) + R.range(-1.7, 1.7), wz = worldX(z) + R.range(-1.7, 1.7), y = heightAt(wx, wz);
        if (y < 0.5 || y > 19) continue;
        const kind = t === SAND || t === ROCK ? 3 : y > 3 || R.chance(0.25) ? 2 : R.int(0, 1);
        const item = kinds[kind].add({ x: wx, y: y - 0.05, z: wz, ry: R() * 6.28, scale: R.range(0.7, 1.25), instant: true });
        if (item) (onTile.get(i) || onTile.set(i, []).get(i)).push([kinds[kind], item]);
      }
    }
  const clear = (i) => { for (const [b, it] of onTile.get(i) || []) b.remove(it); onTile.delete(i); };

  // Lighthouse on the outermost shore tile, with a sweeping beam at night.
  let far = null;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (map.type[id(x, z)] === SAND || map.type[id(x, z)] === GRASS) {
    const d = Math.hypot(x - N / 2, z - N / 2) + (z > N / 2 ? 4 : 0);
    if (!far || d > far.d) far = { x: worldX(x), z: worldX(z), d };
  }
  const lh = new Forge().cyl(2.2, 2.8, 1.6, '#8f8a83', { seg: 9 });
  for (let k = 0; k < 6; k++) lh.cyl(1.25 - k * 0.1, 1.35 - k * 0.1, 1.8, k % 2 ? '#d6453b' : '#f7f2e8', { at: [0, 1.6 + k * 1.8, 0] });
  lh.cyl(1.15, 1.15, 0.25, '#3b4048', { at: [0, 12.4, 0] }).cyl(0.6, 0.6, 1.2, '#ffe9a8', { at: [0, 12.65, 0], glow: 1 }).cone(0.95, 0.9, '#3b4048', { at: [0, 13.85, 0] });
  const lighthouse = new THREE.Mesh(lh.build(), mat); lighthouse.position.set(far.x, Math.max(0, heightAt(far.x, far.z)) - 0.2, far.z);
  lighthouse.castShadow = true; scene.add(lighthouse);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffe7a0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(4, 46, 20, 1, true).translate(0, -23, 0).rotateZ(Math.PI / 2), beamMat);
  beam.position.set(far.x, lighthouse.position.y + 13.2, far.z); scene.add(beam);

  // Sailboats and a ferry circle the island.
  const hull = (sail) => { const f = new Forge().rbox(3.6, 0.8, 1.4, '#f3efe6').box(3.7, 0.15, 1.45, sail, { at: [0, 0.55, 0] }).cyl(0.07, 0.07, 3.6, '#6b4a36', { at: [0.3, 0.7, 0] }); f.add(new THREE.ConeGeometry(1.2, 3, 3), '#fffaf0', { at: [-0.2, 2.5, 0], scale: [1, 1, 0.08] }); return f.build(); };
  const boats = ['#d6453b', '#2f8f83', '#4a6fb5', '#e79a2f', '#8a5fb0'].map((color, k) => {
    const m = new THREE.Mesh(hull(color), mat); m.castShadow = true; scene.add(m);
    return { m, r: half * (0.96 + k * 0.09), a: R.range(0, 6.28), v: R.range(0.014, 0.03) * (k % 2 ? 1 : -1) };
  });

  // Clouds and gulls.
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.9, flatShading: true, emissive: '#8899bb', emissiveIntensity: 0.18 });
  const clouds = Array.from({ length: 11 }, () => {
    const f = new Forge();
    for (let k = 0; k < 6; k++) f.ball(R.range(2.5, 5), '#ffffff', { at: [(k - 2.5) * 3.2, R.range(-2, 0), R.range(-2.5, 2.5)], detail: 1 });
    const m = new THREE.Mesh(f.build(), cloudMat);
    m.scale.y = 0.55; m.position.set(R.range(-220, 220), R.range(95, 125), R.range(-220, 220)); scene.add(m);
    return m;
  });
  const wing = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.25, 1.3, 0.35, 0, 0, 0, 0.25, 0, 0, -0.25, 0, 0, 0.25, -1.3, 0.35, 0], 3));
  wing.computeVertexNormals();
  const birdMat = new THREE.MeshBasicMaterial({ color: '#f4f6f8', side: THREE.DoubleSide });
  const birds = Array.from({ length: 14 }, (_, k) => { const m = new THREE.Mesh(wing, birdMat); scene.add(m); return { m, r: 20 + R() * 25, a: k * 0.5 + R(), h: 20 + R() * 10, p: R() * 6 }; });

  return {
    clear, heightAt, lighthouse: lighthouse.position,
    update(dt, t, night) {
      time.value = t;
      beam.rotation.y = t * 0.7; beamMat.opacity = night * 0.13;
      for (const b of boats) {
        b.a += b.v * dt;
        b.m.position.set(Math.cos(b.a) * b.r, 0.05 + Math.sin(t * 1.7 + b.r) * 0.12, Math.sin(b.a) * b.r);
        b.m.rotation.set(Math.sin(t * 1.3 + b.r) * 0.04, -b.a - Math.PI / 2 * Math.sign(b.v), 0);
      }
      for (const m of clouds) { m.position.x += dt * 1.4; if (m.position.x > 260) m.position.x = -260; }
      cloudMat.opacity = 0.9 - night * 0.55;
      for (const b of birds) {
        b.a += dt * 0.25;
        b.m.position.set(far.x * 0.7 + Math.cos(b.a) * b.r, b.h + Math.sin(t + b.p) * 1.5, far.z * 0.7 + Math.sin(b.a) * b.r);
        b.m.rotation.y = -b.a; b.m.scale.y = Math.sin(t * 7 + b.p) * 1.6;
      }
    },
  };
}
