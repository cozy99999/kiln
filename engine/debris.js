import * as THREE from 'three/webgpu';

// Solid bits that fly, bounce and come to rest: dirt clods, shell casings, gibs, splinters.
// One instanced mesh; the oldest piece is reused when full.
export function debris({ geometry, material, height, capacity = 200, gravity = 20, bounce = 0.3, shadows = false, rest = 0 }) { // rest: the tilt that lays a piece flat
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false; mesh.castShadow = shadows; mesh.receiveShadow = true;
  const list = [], d = new THREE.Object3D(), c = new THREE.Color();
  d.rotation.order = 'YXZ'; // tilt first, then turn, so a resting piece stays flat whichever way it faces
  d.scale.setScalar(0); d.updateMatrix();
  for (let i = 0; i < capacity; i++) { list.push({ life: 0 }); mesh.setMatrixAt(i, d.matrix); mesh.setColorAt(i, c.set(0xffffff)); }
  let next = 0;
  function spawn(x, y, z, vx, vy, vz, size, color = 0xffffff, life = 8) {
    const i = next; next = (next + 1) % capacity;
    Object.assign(list[i], { x, y, z, vx, vy, vz, size, life, age: 0, rx: Math.random() * 6, ry: Math.random() * 6, spin: 4 + Math.random() * 12 });
    mesh.setColorAt(i, c.set(color)); mesh.instanceColor.needsUpdate = true;
  }
  function update(dt, camera) { // with a camera, bits about to cross the lens shrink instead of filling the frame
    let changed = false;
    for (let i = 0; i < capacity; i++) {
      const p = list[i];
      if (p.life <= 0) continue;
      p.age += dt; changed = true;
      const left = p.life - p.age;
      if (p.spin > 0) {
        p.vy -= gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.rx += p.spin * dt; p.ry += p.spin * 0.6 * dt;
        const floor = height(p.x, p.z) + p.size * 0.35;
        if (p.y < floor) {
          p.y = floor;
          if (p.vy < -2) { p.vy *= -bounce; p.vx *= 0.55; p.vz *= 0.55; p.spin *= 0.5; }
          else { p.spin = 0; p.rx = rest + Math.round((p.rx - rest) / Math.PI) * Math.PI; }
        }
      }
      if (left <= 0) { p.life = 0; d.scale.setScalar(0); }
      else {
        const close = camera ? Math.min(1, Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z) / 7) : 1;
        d.scale.setScalar(p.size * Math.min(1, left) * close);
      }
      d.position.set(p.x, p.y, p.z); d.rotation.set(p.rx, p.ry, 0); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
    }
    if (changed) mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, spawn, update };
}
