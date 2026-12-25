// Neutral stage shared by both arms of the experiment. Builders edit subjects.js, never this file.
import * as THREE from 'three';
import { orbit } from '../../engine/camera.js';
import { turret, hydrant, stump } from './subjects.js';

export async function createView(engine) {
  const { scene } = engine;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8d8a83', roughness: 0.95 }));
  ground.receiveShadow = true; scene.add(ground);
  for (const [make, x] of [[turret, 0], [hydrant, 40], [stump, 80]]) {
    const o = await make({ engine });
    o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    o.position.x += x; scene.add(o);
  }
  return { shots: [orbit({ center: () => [0, 0.6, 0], radius: 9, height: 3, speed: 0.1 })], update() {}, onEvent() {} };
}
