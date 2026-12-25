// Inverse kinematics on any bone chain (world space). Run after the animation mixer, before drawing.
import * as THREE from 'three';

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), T = new THREE.Vector3();
const u = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3();
const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), bq = new THREE.Quaternion();
const ID = new THREE.Quaternion();

/** Turn a bone by a rotation given in world space. */
export function rotateWorld(bone, delta) {
  bone.parent.getWorldQuaternion(pq);
  bone.getWorldQuaternion(bq).premultiply(delta);
  bone.quaternion.copy(pq.invert().multiply(bq));
  bone.updateWorldMatrix(false, true);
}

/** Swing `bone` so that the direction from it to `child` becomes `dir` (world). */
export function aim(bone, child, dir, weight = 1) {
  bone.getWorldPosition(u); child.getWorldPosition(v);
  v.sub(u).normalize();
  if (v.lengthSq() < 1e-10) return;
  q.setFromUnitVectors(v, w.copy(dir).normalize());
  if (weight < 1) q.slerp(ID, 1 - weight);
  rotateWorld(bone, q);
}

/**
 * Bend a two-bone limb (a -> b -> c) so c reaches `target`, with the middle joint pushed towards `pole`
 * (both world points). Out-of-reach targets straighten the limb. weight blends from the animated pose.
 */
export function twoBone(a, b, c, target, pole, weight = 1) {
  if (weight <= 0) return;
  a.updateWorldMatrix(true, true);
  a.getWorldPosition(A); b.getWorldPosition(B); c.getWorldPosition(C);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
  T.copy(target).lerp(C, 1 - weight);
  n.subVectors(T, A);
  const d = THREE.MathUtils.clamp(n.length(), Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
  n.normalize();
  const cos = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const side = w.subVectors(pole, A).addScaledVector(n, -w.dot(n)).normalize();
  const mid = v.copy(A).addScaledVector(n, l1 * cos).addScaledVector(side, l1 * Math.sqrt(1 - cos * cos));
  const end = T.copy(A).addScaledVector(n, d);
  const m = mid.clone();
  aim(a, b, m.clone().sub(A));
  b.getWorldPosition(B);
  aim(b, c, end.clone().sub(B));
}
