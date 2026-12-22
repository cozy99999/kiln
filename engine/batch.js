// Instanced batches: one draw call per asset variant, however many copies. New items pop in.
import * as THREE from 'three';

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color(1, 1, 1);

export class Batch {
  constructor(scene, geometry, material, capacity = 512, { shadows = true, grow = 0.6 } = {}) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.count = 0;
    this.mesh.castShadow = this.mesh.receiveShadow = shadows;
    this.mesh.frustumCulled = false;
    this.items = []; this.young = new Set(); this.grow = grow; this.time = 0;
    scene.add(this.mesh);
  }
  add({ x = 0, y = 0, z = 0, ry = 0, scale = 1, color, instant = false }) {
    if (this.items.length >= this.mesh.instanceMatrix.count) return null;
    const it = { i: this.items.length, x, y, z, ry, scale, born: instant || !this.grow ? -1e9 : this.time };
    this.items.push(it);
    this.mesh.count = this.items.length;
    this.mesh.setColorAt(it.i, color ? new THREE.Color(color) : WHITE);
    this.mesh.instanceColor.needsUpdate = true;
    if (!instant && this.grow) this.young.add(it);
    this.write(it);
    return it;
  }
  remove(it) {
    if (!it || this.items[it.i] !== it) return;
    const last = this.items.pop();
    if (last !== it) {
      const c = new THREE.Color();
      this.mesh.getColorAt(last.i, c);
      last.i = it.i; this.items[it.i] = last;
      this.mesh.setColorAt(it.i, c);
      this.mesh.instanceColor.needsUpdate = true;
      this.write(last);
    }
    this.young.delete(it);
    this.mesh.count = this.items.length;
  }
  write(it) {
    const t = Math.min(1, Math.max(0, (this.time - it.born) / this.grow || (it.born < 0 ? 1 : 0)));
    const e = t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; // back-out
    p.set(it.x, it.y, it.z); q.setFromAxisAngle(UP, it.ry); s.setScalar(it.scale);
    s.y *= Math.max(0.02, e);
    this.mesh.setMatrixAt(it.i, m.compose(p, q, s));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  update(time) {
    this.time = time;
    for (const it of this.young) { this.write(it); if (time - it.born >= this.grow) this.young.delete(it); }
  }
}
