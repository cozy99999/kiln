// Looks: materials, photo-matched camera, soft daylight and clouds.
import * as THREE from 'three';
import { Forge, forgeMaterial } from '../../engine/forge.js';
import { rng } from '../../engine/rng.js';
import { PHOTO } from './kit.js';
import { hall } from './hall.js';
import { court } from './court.js';

export function createView(engine) {
  const { scene, camera, sky } = engine;
  const R = rng(1);
  const M3 = { F: new Forge(), T: new Forge(), G: new Forge() };
  hall(M3, scene, R);
  court(M3, R);
  const materials = {
    F: forgeMaterial({ roughness: 0.7, weather: 0.22, ground: -1.25 }),
    T: forgeMaterial({ roughness: 0.82, side: THREE.DoubleSide }),
    G: forgeMaterial({ roughness: 0.34, metalness: 0.72 }),
  };
  for (const k of ['F', 'T', 'G']) {
    const mesh = new THREE.Mesh(M3[k].build(), materials[k]);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }

  sky.clouds();

  const sh = sky.sun.shadow.camera;
  sh.left = -34; sh.right = 34; sh.top = 30; sh.bottom = -30; sh.near = 1; sh.far = 220; sh.updateProjectionMatrix();
  sky.sun.shadow.normalBias = 0.04;

  return {
    shots: [() => PHOTO],
    update() {
      sky.sun.position.set(-32, 62, 55);
      sky.sun.target.position.set(0, 0, 4);
      sky.sun.target.updateMatrixWorld();
    },
  };
}
