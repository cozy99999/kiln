// The three assets. Each function returns a THREE.Object3D: real metres, standing on y = 0, centred on the origin, front toward +z.
import { stump as buildStump } from './stump.js';
import { THREE } from './lib.js';
import { hydrant as buildHydrant } from './hydrant.js';
import { turret as buildTurret } from './turret.js';

const box = (w, h, d) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), new THREE.MeshStandardMaterial({ color: '#888' }));

export async function turret() { return buildTurret(); }
export async function hydrant() { return buildHydrant(); }
export async function stump() { return buildStump(); }
