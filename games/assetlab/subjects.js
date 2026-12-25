// The three assets. Each function returns a THREE.Object3D: real metres, standing on y = 0, centred on the origin, front toward +z.
import * as THREE from 'three';

const box = (w, h, d) => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: '#777' })); m.position.y = h / 2; g.add(m); return g; };

export async function turret() { return box(2.1, 1, 2.6); }
export async function hydrant() { return box(0.35, 0.8, 0.35); }
export async function stump() { return box(1.2, 0.6, 1.2); }
