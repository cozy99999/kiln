// The three assets. All geometry comes from bob (assets/src/*.pipe); this file only loads the GLBs and picks surface settings.
// Each function returns a THREE.Object3D: real metres, standing on y = 0, centred on the origin, front toward +z.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Forge, forgeMaterial } from '../../engine/forge.js';
import { hasMaterial } from '../../engine/materials.js';
import turretGlb from './assets/turret.glb';
import hydrantGlb from './assets/hydrant.glb';
import stumpGlb from './assets/stump.glb';

const DEFAULT = { rough: 0.8, metal: 0.02, weather: 0, tile: undefined };

// One mesh per bob material name, so each finish gets its own roughness and weathering.
async function load(data, finish) {
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  gltf.scene.updateMatrixWorld(true);
  const forges = new Map();
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.material.name.split(/[.:]/)[0], f = { ...DEFAULT, ...finish[name] };
    if (!forges.has(name)) forges.set(name, { forge: new Forge(), f });
    // bob 1.2.1 already writes linear colour factors, so they are used as they are (no sRGB conversion).
    const color = o.material.color.clone();
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    forges.get(name).forge.add(g, color, { mat: hasMaterial(name) ? name : null, tile: f.tile });
  });
  const group = new THREE.Group();
  for (const { forge, f } of forges.values())
    group.add(new THREE.Mesh(forge.build(), forgeMaterial({ roughness: f.rough, metalness: f.metal, weather: f.weather })));
  return group;
}

export async function turret() {
  return load(turretGlb, {
    concrete: { tile: 1.6, weather: 0.55 }, paint: { rough: 0.62, weather: 0.5 }, steel: { rough: 0.55, metal: 0.35, weather: 0.6 },
    black: { rough: 0.95 }, white: { rough: 0.8, weather: 0.45 },
  });
}
export async function hydrant() {
  return load(hydrantGlb, {
    gloss: { rough: 0.34, weather: 0.3 }, red: { rough: 0.4, weather: 0.3 }, chain: { rough: 0.45, metal: 0.65, weather: 0.25 }, chip: { rough: 0.85 },
  });
}
export async function stump() {
  return load(stumpGlb, { concrete: { tile: 1.1, rough: 0.95, weather: 0.35 }, sapwood: { weather: 0.35 }, heartwood: { weather: 0.3 }, corewood: { weather: 0.3 } });
}
