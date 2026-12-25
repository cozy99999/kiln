// Instanced trees and parked cars at the spots the city hands back.
import * as THREE from 'three';
import { Forge, forgeMaterial } from '../../engine/forge.js';
import { loadLeaves, makeTree, leafMaterial } from '../../engine/trees.js';
import { makeCar } from '../../engine/vehicle.js';
import { rng } from '../../engine/rng.js';

const UP = new THREE.Vector3(0, 1, 0);

function instanced(scene, geo, mat, matrices, shadow = true) {
  const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
}

export async function buildTrees(scene, spots) {
  const leaf = (await loadLeaves()).plane;
  const wood = forgeMaterial({ roughness: 0.95 });
  const tints = ['#c9d6a8', '#aebf8c', '#d8dcb0', '#9fb58a'];
  const mats = tints.map((color) => leafMaterial(leaf, { color }));
  const kinds = [];
  for (const near of [true, false]) for (let k = 0; k < 4; k++) kinds.push({ near, k, t: makeTree({ seed: 11 + k, height: 8 + k * 0.5, spread: 0.3 + k * 0.02, cards: near ? 200 : 60, pads: 0.55 }) });
  const trunk = new Forge().cyl(0.1, 0.22, 4.5, '#5a4a3a', { seg: 5, mat: 'bark' }).build();
  const R = rng(77), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3();
  const cells = new Map();
  for (const p of spots) {
    const k = Math.floor(R() * 4), id = `${k},${p.near},${Math.floor(p.x / 220)},${Math.floor(p.z / 220)}`;
    if (!cells.has(id)) cells.set(id, { kind: kinds[(p.near ? 0 : 4) + k], k, list: [] });
    cells.get(id).list.push(new THREE.Matrix4().compose(v.set(p.x, p.y - 0.1, p.z), q.setFromAxisAngle(UP, R() * 6.28), one.setScalar(p.s)));
  }
  for (const { kind, k, list } of cells.values()) {
    instanced(scene, kind.near ? kind.t.wood : trunk, wood, list, kind.near);
    instanced(scene, kind.t.leaves, mats[k], list, kind.near);
  }
}

export function buildParked(scene, spots) {
  const R = rng(31), list = [...spots].sort((a, b) => a.d - b.d).slice(0, 70);
  const models = [['#d9d9d6', 'sedan'], ['#1d1f22', 'suv'], ['#7b8087', 'hatch'], ['#6e1c1c', 'coupe'], ['#23395c', 'sedan'], ['#a9adb0', 'suv']];
  const uses = models.map(() => []);
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YZX'), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  for (const p of list) {
    e.set(0, p.yaw, p.pitch);
    uses[Math.floor(R() * models.length)].push(new THREE.Matrix4().compose(v.set(p.x, p.y, p.z), q.setFromEuler(e), one));
  }
  models.forEach(([paint, style], i) => {
    if (!uses[i].length) return;
    const car = makeCar({ paint, style, driver: false, detail: 0.5, wheel: style === 'sedan' || style === 'coupe' ? 'dish' : 'multi' });
    car.group.updateMatrixWorld(true);
    car.group.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      instanced(scene, o.geometry, o.material, uses[i].map((m) => m.clone().multiply(o.matrixWorld)), false);
    });
  });
}
