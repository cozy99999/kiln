// Looks only: a still scene, lit by a hard afternoon sun under a cloudless sky.
import * as THREE from 'three';
import { Forge, forgeMaterial, groundMaterial } from '../../engine/forge.js';
import { PHOTO } from './kit.js';
import { chapel } from './chapel.js';
import { planting } from './flora.js';
import { terrain, litter, far } from './scenery.js';

export function createView(engine) {
  const { scene, sky } = engine;
  const F = new Forge(), L = new Forge();
  chapel(F);
  planting(F, L);
  litter(F, L);
  far(F, L);
  for (const [forge, material] of [[F, forgeMaterial({ roughness: 0.9, side: THREE.DoubleSide, weather: 0.15 })], [L, forgeMaterial({ roughness: 0.95, side: THREE.DoubleSide })]]) {
    const mesh = new THREE.Mesh(forge.build(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const land = new THREE.Mesh(terrain(), groundMaterial('concrete', { vertexColors: true, tile: 2.2, bump: 1.6 }));
  land.receiveShadow = true;
  scene.add(land);

  const sh = sky.sun.shadow.camera;
  sh.left = -28; sh.right = 28; sh.top = 28; sh.bottom = -28; sh.near = 1; sh.far = 220; sh.updateProjectionMatrix();
  sky.sun.shadow.normalBias = 0.035;
  const sun = new THREE.Vector3(0.55, 0.6, 0.58).normalize();

  return {
    shots: [
      () => PHOTO,
      () => ({ pos: [12.31, -8.42, 39.66], look: [8.89, -8.42, 30.263], fov: 25.6, shift: [0, 0.7009] }),
      () => ({ pos: [-71.72, -3.46, 32.41], look: [-62.71, -3.46, 28.071], fov: 36.01, shift: [0, 0.0442] }),
    ],
    update() {
      sky.sun.position.copy(sun).multiplyScalar(90);
      sky.sun.target.position.set(0, 2, 0);
      sky.sun.target.updateMatrixWorld();
      sky.uniforms.sunDir.value.copy(sun);
      sky.uniforms.top.value.set('#00206b');
      sky.uniforms.horizon.value.set('#5596de');
      sky.sun.color.set('#fff0d6');
      sky.sun.intensity = 3.4;
      sky.hemi.color.set('#b9d0f5');
      sky.hemi.groundColor.set('#c9a878');
      sky.hemi.intensity = 0.9;
      if (sky.fog?.color) { sky.fog.color.set('#9fc0e8'); sky.fog.near = 120; sky.fog.far = 600; }
    },
  };
}
