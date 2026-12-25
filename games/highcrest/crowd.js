// Seated and standing spectators, instanced: rounded bodies with varied clothes, skin and posture.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const cap = (r, len, x, y, z, rz = 0, rx = 0) => new THREE.CapsuleGeometry(r, len, 2, 6).rotateX(rx).rotateZ(rz).translate(x, y, z);

// facing +x, seat at y = 0
function parts() {
  const torso = cap(0.15, 0.34, -0.02, 0.33, 0).scale(0.8, 1, 1.15);
  const arms = [-1, 1].flatMap((s) => [cap(0.05, 0.22, 0, 0.36, s * 0.22, 0.2, s * -0.12), cap(0.042, 0.2, 0.13, 0.22, s * 0.19, 1.35)]);
  const top = mergeGeometries([torso, ...arms]);
  const legs = mergeGeometries([-1, 1].flatMap((s) => [cap(0.075, 0.3, 0.16, 0.07, s * 0.1, Math.PI / 2), cap(0.058, 0.3, 0.38, -0.14, s * 0.1)]));
  const head = mergeGeometries([new THREE.SphereGeometry(0.11, 8, 6).scale(1, 1.15, 0.95).translate(0, 0.73, 0), cap(0.045, 0.06, 0, 0.6, 0)]);
  const hair = new THREE.SphereGeometry(0.118, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(1, 1.1, 1).rotateZ(0.35).translate(-0.01, 0.755, 0);
  return { top, legs, head, hair };
}

/** people: [{x, y, z, yaw}] */
export function crowd(scene, people, R) {
  const P = parts(), n = people.length;
  const palette = {
    top: ['#7d2b27', '#2c4466', '#b59a52', '#c9c6be', '#35604a', '#5a4d68', '#2b2e35', '#4a4e57', '#8b8883', '#1d2430', '#9db0c4', '#6b5a48'],
    legs: ['#2c3a52', '#1f2126', '#6d6350', '#3b4048', '#55606e'],
    head: ['#c89572', '#a87252', '#e0b498', '#7a4e36', '#d2a184'],
    hair: ['#1c1613', '#3a2a1e', '#6b4a2c', '#b09060', '#77736e', '#8a1f1a'],
  };
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), m = new THREE.Matrix4(), c = new THREE.Color();
  const mats = people.map((p) => {
    e.set((R() - 0.5) * 0.14, p.yaw + (R() - 0.5) * 0.7, (R() - 0.5) * 0.18, 'YXZ');
    const k = 0.9 + R() * 0.18;
    return new THREE.Matrix4().compose(v.set(p.x, p.y, p.z), q.setFromEuler(e), s.set(k, k * (0.94 + R() * 0.14), k));
  });
  for (const [name, geo] of Object.entries(P)) {
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.85, color: '#9aa0b8' }), n);
    const list = palette[name];
    for (let i = 0; i < n; i++) {
      mesh.setMatrixAt(i, m.copy(mats[i]));
      mesh.setColorAt(i, c.set(list[Math.floor(R() * list.length)]));
    }
    mesh.castShadow = name === 'top';
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}
