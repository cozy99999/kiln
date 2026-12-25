// The three assets: bob-pipe geometry (assets/src/*.pipe) baked to GLB; only loading happens here.
import * as THREE from 'three';
import { loadModel } from '../../engine/assets.js';
import { forgeMaterial } from '../../engine/forge.js';
import turretGlb from './assets/turret.glb';
import hydrantGlb from './assets/hydrant.glb';
import stumpGlb from './assets/stump.glb';

async function model(data, params) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(await loadModel(data, { srgb: true }), forgeMaterial(params)));
  return group;
}

export async function turret() { return model(turretGlb, { roughness: 0.62, metalness: 0.05, weather: 0.2 }); }
export async function hydrant() { return model(hydrantGlb, { roughness: 0.34, metalness: 0.1 }); }
export async function stump() { return model(stumpGlb, { roughness: 1.0 }); }
