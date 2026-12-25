// Everything that stands still: ground, grass, maples, torii, camp, ridges, falling leaves.
import * as THREE from 'three/webgpu';
import { rng, noise2 } from '../../engine/rng.js';
import { Forge, forgeMaterial, groundMaterial } from '../../engine/forge.js';
import { scatter } from '../../engine/flora.js';
import { createMeadow } from '../../engine/meadow.js';
import { loadLeaves, leafMaterial, makeTree } from '../../engine/trees.js';
import { loadCharacter } from '../../engine/rig.js';
import { height, pathX, TORII, CAMP, ARENA, MAPLES, ROCKS, FIRE } from './world.js';
import { torii, camp, ring } from './shrine.js';
import { ridges, fallingLeaves, leafShape } from './sky.js';
import boulder from './assets/boulder_01.glb';
import mossRocks from './assets/rock_moss_set_01.glb';
import lantern from './assets/wooden_lantern_01.glb';
import firePit from './assets/stone_fire_pit.glb';
import bucket from './assets/wooden_bucket_01.glb';
import stump from './assets/tree_stump_01.glb';
import barrel from './assets/wine_barrel_01.glb';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const noise = noise2(23);
const offPath = (x, z) => Math.abs(x - pathX(z)) - 1.5 - (noise.fbm(x * 0.4, z * 0.4, 2) - 0.5) * 1.4;
const clearing = (x, z) => Math.min(Math.hypot(x - CAMP.x, z - CAMP.z) - 6.5, Math.hypot(x - ARENA.x, z - ARENA.z) - 7.5);

function ground(scene) {
  const g = new THREE.PlaneGeometry(150, 220, 200, 294);
  g.rotateX(-Math.PI / 2); g.translate(0, 0, 55);
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  const grass = new THREE.Color('#5f5a2a'), dry = new THREE.Color('#9a7432'), path = new THREE.Color('#8a7350'), c = new THREE.Color();
  const moss = new THREE.Color('#5a4a22'), mould = new THREE.Color('#4a3522'), fallen = new THREE.Color('#8a3a18');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, height(x, z));
    c.copy(grass).lerp(dry, noise.fbm(x * 0.09, z * 0.09, 3));
    const bare = Math.max(1 - Math.max(0, offPath(x, z)) / 0.9, 1 - Math.max(0, clearing(x, z)) / 2);
    // the valley sides are forest floor, not sand: moss, leaf mould and drifts of fallen maple
    const rise = Math.min(1, Math.max(0, (height(x, z) - 0.6) / 3));
    if (rise > 0) {
      const a = noise.fbm(x * 0.13 + 31, z * 0.13, 3), b = noise.fbm(x * 0.21, z * 0.21 + 57, 3);
      const floor = moss.clone().lerp(mould, Math.min(1, Math.max(0, (a - 0.42) * 5))).lerp(fallen, Math.min(1, Math.max(0, (b - 0.54) * 7)));
      c.lerp(floor, rise * 0.92);
    }
    c.lerp(path, Math.min(1, Math.max(0, bare)));
    // fallen leaves stain the ring, most where the wind drifts them against the rope
    const ring = Math.hypot(x - ARENA.x, z - ARENA.z) / 13;
    if (ring < 1) c.lerp(fallen, Math.min(1, 4 - ring * 4) * Math.min(0.8, Math.max(0, (noise.fbm(x * 0.35, z * 0.35, 2) - 0.36) * 3.2 + ring * 0.3)));
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, groundMaterial('ground', {
    vertexColors: true, tile: 2.4, bump: 1, macro: 0.4, roughness: 1, triplanar: true,
    drift: { name: 'grass', tile: 1.6, size: 7, cover: 0.62, edge: 0.22 },
  }));
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// Fallen maple leaves: thick under the maples, a thin scatter everywhere the fight goes.
function litter(scene, quality) {
  const R = rng(19), count = quality === 'low' ? 12000 : 46000, o = new THREE.Object3D(), c = new THREE.Color();
  const mesh = new THREE.InstancedMesh(leafShape(0.055), new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.85 }), count);
  for (let i = 0; i < count; i++) {
    const tree = i % 3 ? MAPLES[R.int(MAPLES.length)] : null, a = R() * 6.283, d = R() ** 0.7 * 4.5;
    // every third leaf lies in the duelling ring, swept into drifts: a red carpet for the last fight
    const rink = i % 3 === 0 && i % 4 > 0, rr = Math.sqrt(R()) * 12.5;
    const x = tree ? tree[0] + Math.cos(a) * d : rink ? ARENA.x + Math.cos(a) * rr : R.range(-14, 14), z = tree ? tree[1] + Math.sin(a) * d : rink ? ARENA.z + Math.sin(a) * rr : R.range(-20, 122);
    if (rink && noise.fbm(x * 0.35, z * 0.35, 2) < R.range(0.24, 0.56)) { o.scale.setScalar(0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c); continue; }
    o.position.set(x, height(x, z) + R.range(0.006, 0.03), z);
    o.rotation.set(-1.571 + R.range(-0.35, 0.35), R.range(-0.35, 0.35), R() * 6.283);
    o.scale.setScalar(R.range(0.6, 1.3) * (rink ? 1.35 : 1));
    o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.set(R.pick(['#a82a16', '#c4541c', '#7d2a16', '#c98a28', '#8a2414'])));
  }
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// Silver pampas: tall arching blades with feathery plumes that all lean one way.
/** The field: grass everywhere but the path and the clearings, with a sea of pampas on both sides of the road. */
function field(engine) {
  const ramp = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  return createMeadow(engine, {
    area: [-60, -30, 60, 150], height,
    cover: (x, z) => ramp(-0.1, 0.9, offPath(x, z)) * ramp(-0.5, 1.5, clearing(x, z)) * (0.55 + 0.6 * ramp(0.32, 0.55, noise.fbm(x * 0.17 + 40, z * 0.17 + 3, 3))),
    tall: (x, z) => ramp(1.6, 4.2, offPath(x, z)) * ramp(2, 5, clearing(x, z)) * ramp(0.4, 0.56, noise.fbm(x * 0.06 + 9, z * 0.06, 3)),
    tint: (x, z) => ramp(0.28, 0.62, noise.fbm(x * 0.09 + 70, z * 0.09, 3)),
    colors: { root: '#3b2d14', tip: '#cda14c', green: '#80803a', feather: '#fff0d6' },
    wind: { dir: [0.86, 0.5], speed: 1.6, strength: 1 },
  });
}

async function maples({ scene, sky, quality }) {
  const leaves = await loadLeaves(), map = leaves.plane;
  // the library only has plane leaves: repaint them as autumn maple
  const c = map.image, g = c.getContext('2d'), img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = (d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1) / 255;
    d[i] = Math.min(235, 40 + l * 255); d[i + 1] = Math.max(0, l * 150 - 14); d[i + 2] = 4 + l * 26;
  }
  g.putImageData(img, 0, 0); map.needsUpdate = true;
  const wood = forgeMaterial();
  const foliage = ['#e0553a', '#f08a34', '#b8322c'].map((color) => leafMaterial(map, { color, sky, glow: 1.5, ambient: 0.6, gloss: 0.15 }));
  const kinds = [1, 2, 3, 4].map((seed) => makeTree({ seed: seed * 17, height: 2.2, spread: 0.7, trunk: 0.085, cards: 1500, card: 0.62, pads: 0.42, bark: '#4c4038' }));
  const R = rng(17);
  MAPLES.forEach(([x, z, s], i) => {
    const tree = new THREE.Group(), leafy = foliage[i % 3];
    const add = (k, dx, dy, dz, scale, ry) => {
      const part = new THREE.Group();
      for (const [geo, mat] of [[k.wood, wood], [k.leaves, leafy]]) {
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = m.receiveShadow = true;
        part.add(m);
      }
      part.position.set(dx, dy, dz); part.scale.set(...scale); part.rotation.y = ry;
      tree.add(part);
      return part;
    };
    // one trunk and two leaning limbs with crowns of their own, so no two maples share an outline
    add(kinds[i % 4], 0, 0, 0, [1, R.range(0.85, 1.15), 1], i * 2.4);
    for (let j = 0; j < 2; j++) {
      const a = i * 2.4 + j * 3 + R.range(-0.5, 0.5), k = R.range(0.5, 0.72);
      // each limb starts inside the trunk and leans out of it: set to one side, its cut end hangs in the air
      const limb = add(kinds[(i + j + 1) % 4], 0, R.range(0.25, 0.5), 0, [k * 1.05, k * R.range(0.9, 1.15), k * 1.05], a);
      limb.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)), R.range(0.4, 0.62)));
    }
    tree.position.set(x, height(x, z) - 0.1, z);
    // the old maple behind the ring stands against the sun, twice the size of the rest
    tree.scale.setScalar(s * R.range(0.68, 0.92) * (z === 120 ? 2 : 1));
    scene.add(tree);
  });

  // woods on the valley sides
  const woods = [101, 102, 103].map((seed) => makeTree({ seed, height: 2.2, spread: 0.5, trunk: 0.055, cards: quality === 'low' ? 150 : 330, card: quality === 'low' ? 0.8 : 0.52, pads: 0.55, bark: '#3a2c24' }));
  const spots = [];
  for (let i = 0; i < 780; i++) {
    // thickest along the foot of the slope, so the woods read as a wall of colour
    const z = R.range(-45, 175), x = pathX(z) + (R.chance(0.5) ? 1 : -1) * (24 + 44 * R() ** 1.4), s = R.range(1.8, 3.8);
    spots.push({ x, y: height(x, z) - 0.3, z, scale: [s, s * R.range(0.8, 1.35), s], rot: [0, R() * 6.28, 0], shade: R.range(0.6, 1) });
  }
  // stands of one colour, not confetti
  const paints = ['#a8641c', '#d0601c', '#ab2a18'].map((color) => leafMaterial(map, { color, sky, glow: 1.25, ambient: 0.4, gloss: 0.1 }));
  const stand = ({ x, z }) => { const v = noise.fbm(x * 0.035 + 5, z * 0.035, 2) + R.range(-0.07, 0.07); return v < 0.45 ? 0 : v < 0.56 ? 1 : 2; };
  const groups = new Map();
  spots.forEach((s, i) => { const k = stand(s) * 3 + (i % 3); groups.set(k, [...(groups.get(k) || []), s]); });
  for (const [k, list] of groups) scatter(scene, [woods[k % 3].leaves], list, paints[Math.floor(k / 3)], { tile: 50, cast: false });
  woods.forEach((w, i) => scatter(scene, [w.wood], spots.filter((_, j) => j % 3 === i), wood, { tile: 50, cast: false }));
}

async function props(scene) {
  const load = async (data) => (await loadCharacter(data)).scene;
  const [rock, moss, lamp, pit, pail, log, cask] = await Promise.all([boulder, mossRocks, lantern, firePit, bucket, stump, barrel].map(load));
  const put = (model, x, z, { s = 1, ry = 0, y = 0 } = {}) => {
    const o = model.clone();
    o.position.set(x, height(x, z) + y, z); o.rotation.y = ry; o.scale.multiplyScalar(s);
    scene.add(o);
    return o;
  };
  const mossy = [];
  moss.traverse((o) => { if (o.isMesh) mossy.push(o); });
  const single = (i) => {
    const m = mossy[i % mossy.length].clone(), box = new THREE.Box3().setFromObject(m), c = box.getCenter(V(0, 0, 0));
    const holder = new THREE.Group();
    m.position.x -= c.x; m.position.y -= box.min.y + 0.12; m.position.z -= c.z;
    holder.add(m);
    return holder;
  };
  ROCKS.forEach(([x, z, r], i) => put(i % 2 ? rock : single(i), x, z, { s: r * (i % 2 ? 1.1 : 0.9), ry: i * 1.9, y: -0.15 }));
  const R = rng(31);
  for (let i = 0; i < 46; i++) {
    const z = R.range(-8, 120), x = pathX(z) + (R.chance(0.5) ? 1 : -1) * R.range(1.7, 3.5);
    if (clearing(x, z) > 0) put(single(i), x, z, { s: R.range(0.18, 0.4), ry: R() * 6.28, y: -0.05 });
  }
  put(pit, FIRE[0], FIRE[1]);
  for (const [dx, dz] of [[-2.4, -5], [2.4, -5], [-5, 3], [5, 2]]) put(lamp, CAMP.x + dx, CAMP.z + dz, { s: 1.5, ry: dx });
  put(cask, CAMP.x - 5, CAMP.z - 1); put(cask, CAMP.x - 5.3, CAMP.z + 0.2, { ry: 2 });
  put(pail, CAMP.x + 1.6, CAMP.z + 0.9);
  for (const [dx, dz] of [[-1.9, 0.6], [0.4, 2.1], [2, -0.7]]) put(log, CAMP.x + dx, CAMP.z + dz, { s: 0.6, ry: dx * 2 });
}

export async function buildScenery(engine) {
  const scene = engine.scene;
  ground(scene);
  litter(scene, engine.quality);
  const meadow = field(engine);
  await maples(engine);
  await props(scene);
  ridges(scene);
  const gate = torii(scene), flags = camp(scene), duel = ring(scene), leaves = fallingLeaves(scene);
  return (dt, t, mid, walkers) => {
    gate(t); flags(t); duel(t); leaves(dt, t, mid);
    meadow.update(dt, engine.camera, walkers);
  };
}