// Trees: the ones shells can knock down, and hedgerows and woods far behind the field.
import * as THREE from 'three';
import { forgeMaterial } from '../../engine/forge.js';
import { makeTree, loadLeaves, leafMaterial } from '../../engine/trees.js';
import { rng, noise2 } from '../../engine/rng.js';
import { heightAt } from './world.js';

export async function createScenery(engine, groundAt) {
  const { scene } = engine, leaf = await loadLeaves();
  const wood = forgeMaterial({ roughness: 0.95 }), green = leafMaterial(leaf.plane), dry = leafMaterial(leaf.plane, { color: '#c9a86a' });
  const near = [11, 12, 13].map((seed, i) => makeTree({ seed, height: 8, spread: [0.34, 0.42, 0.28][i], cards: 260 }));
  const far = [21, 22].map((seed) => makeTree({ seed, height: 8, spread: 0.46, cards: 90 }));
  let meshes = [], standing = [], falling = [], bushes = null, stones = null, clutter = [];
  const stoneGeo = new THREE.IcosahedronGeometry(0.5, 1), stoneMat = forgeMaterial({ roughness: 1 });
  {
    const R = rng(77), p = stoneGeo.attributes.position, col = [], noise = noise2(3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.6 + noise(x * 3 + z, y * 3 - z) * 0.9, v = 0.16 + R() * 0.05;
      p.setXYZ(i, x * k, y * k * 0.6, z * k); col.push(v, v * 0.96, v * 0.86);
    }
    stoneGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    stoneGeo.computeVertexNormals();
  }

  // bushes and stones: looks only, shells pass through; they vanish where the ground is dug
  function scatter(world, foliage, desert) {
    const R = rng(world.level * 7 + 41), patches = noise2(world.level + 23), shrubs = [], rocks = [];
    for (let n = 0; n < 6000 && (shrubs.length < 260 || rocks.length < 220); n++) {
      const x = R.range(-175, 175), z = R.range(-66, 66), y = heightAt(world, x, z);
      if (world.water !== undefined && y < world.water + 0.5) continue;
      if (Math.abs(z) < 4 || world.L.start.some((s) => Math.hypot(x - s.x, z - s.z) < 8)) continue;
      const bush = R() < 0.55;
      if (bush && (desert || patches(x / 22, z / 22) < 0.55 || shrubs.length >= 260)) continue;
      if (!bush && rocks.length >= 220) continue;
      const s = bush ? R.range(0.18, 0.34) : 0.25 + R() * R() * 1.3;
      (bush ? shrubs : rocks).push({ x, z, y0: y, y: y - (bush ? s * 2.8 : s * 0.1), s, wide: bush ? R.range(1.1, 1.8) : R.range(0.8, 1.4), yaw: R() * 6.3, fallen: 0 });
    }
    clutter = [...shrubs, ...rocks];
    if (shrubs.length) {
      const pair = instanced(far[0], shrubs.length, foliage, true);
      shrubs.forEach((t, i) => { t.pair = pair; t.i = i; place(t); pair[1].setColorAt(i, tint.setScalar(0.7 + R() * 0.4)); });
    }
    if (rocks.length) {
      const m = new THREE.InstancedMesh(stoneGeo, stoneMat, rocks.length);
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); meshes.push(m);
      rocks.forEach((t, i) => { t.pair = [m]; t.i = i; place(t); });
    }
  }
  const d = new THREE.Object3D(), axis = new THREE.Vector3(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), tint = new THREE.Color();

  const instanced = (tree, count, foliage, shadows) => {
    const pair = [new THREE.InstancedMesh(tree.wood, wood, count), new THREE.InstancedMesh(tree.leaves, foliage, count)];
    for (const m of pair) { m.castShadow = shadows; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); meshes.push(m); }
    return pair;
  };

  // fallen: 0 upright, 1 flat on the ground, pushed away from dir
  const place = (t) => {
    d.position.set(t.x, t.y, t.z); d.scale.set(t.s * t.wide, t.s, t.s * t.wide);
    d.quaternion.setFromAxisAngle(UP, t.yaw);
    if (t.fallen) { axis.set(t.dz, 0, -t.dx); d.quaternion.premultiply(q.setFromAxisAngle(axis, t.fallen * t.fallen * 1.45)); d.position.y += t.fallen * 0.3; }
    d.updateMatrix();
    for (const m of t.pair) { m.setMatrixAt(t.i, d.matrix); m.instanceMatrix.needsUpdate = true; }
  };

  function build(world) {
    for (const m of meshes) { scene.remove(m); m.dispose(); }
    meshes = []; falling = [];
    const R = rng(900 + world.trees.length), desert = !!world.L.desert, foliage = desert ? dry : green;
    const per = near.map(() => []);
    standing = world.trees.map((w, i) => {
      const sink = 0.1 + w.h * 0.11; // hide most of the bare trunk, so crowns sit low
      const t = { x: w.x, z: w.z, sink, y: w.y - sink, s: (w.h / 8) * (desert ? 0.6 : 1), wide: 0.8 + R() * 0.4, yaw: R() * 6.3, fallen: w.down ? 1 : 0, dx: 1, dz: 0 };
      per[w.k % near.length].push(t);
      return t;
    });
    per.forEach((list, k) => {
      if (!list.length) return;
      const pair = instanced(near[k], list.length, foliage, true);
      list.forEach((t, i) => { t.pair = pair; t.i = i; place(t); pair[1].setColorAt(i, tint.setScalar(0.8 + R() * 0.45)); });
    });
    scatter(world, foliage, desert);
    if (desert) return;
    // woods and field boundaries beyond the battlefield
    const spots = [[], []], clumps = noise2(5), hedges = noise2(17);
    for (let n = 0; n < 9000 && spots[0].length + spots[1].length < 700; n++) {
      const x = -520 + R() * 1040, z = -460 + R() * 820;
      if (Math.abs(x) < 190 && z > -80 && z < 80) continue;
      const clump = clumps(x * 0.011, z * 0.011), hedge = Math.abs(hedges(x * 0.006, z * 0.02) - 0.5);
      if (clump < 0.62 && hedge > 0.015) continue;
      const y = groundAt(x, z);
      if (y < (world.water ?? -1e9) + 0.5) continue;
      spots[n & 1].push({ x, z, y: y - 0.4, s: 0.6 + R() * 0.8, wide: 0.9 + R() * 0.5, yaw: R() * 6.3, fallen: 0 });
    }
    spots.forEach((list, k) => {
      if (!list.length) return;
      const pair = instanced(far[k], list.length, foliage, false);
      list.forEach((t, i) => { t.pair = pair; t.i = i; place(t); pair[1].setColorAt(i, tint.setScalar(0.6 + R() * 0.5)); });
    });
  }

  return {
    build,
    fell(index, from) {
      const t = standing[index];
      if (!t || t.fallen) return;
      const dx = t.x - from[0], dz = t.z - from[2], l = Math.hypot(dx, dz) || 1;
      t.dx = dx / l; t.dz = dz / l; t.fallen = 0.001; falling.push(t);
    },
    // ground moved under the trees
    settle(world) { 
      world.trees.forEach((w, i) => { const t = standing[i]; if (t) { t.y = heightAt(world, w.x, w.z) - t.sink; place(t); } });
      for (const t of clutter) if (t.s && Math.abs(heightAt(world, t.x, t.z) - t.y0) > 0.3) { t.s = 0; place(t); }
    },
    update(dt) {
      for (const t of falling) { t.fallen = Math.min(1, t.fallen + dt * 0.8); place(t); }
      falling = falling.filter((t) => t.fallen < 1);
    },
  };
}
