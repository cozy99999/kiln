// Fire, smoke, dust and flying debris. Looks only, so Math.random is fine here.
import * as THREE from 'three';
import { heightAt } from './world.js';
import { chipped, LOOK } from './masonry.js';

const rand = (a, b) => a + Math.random() * (b - a);

// a ragged soft puff: many small blobs inside a disc, so edges are never a clean circle
function puffTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  for (let i = 0; i < 420; i++) {
    const a = rand(0, Math.PI * 2), d = Math.sqrt(Math.random()) * S * 0.33;
    const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, r = rand(8, 34), v = Math.round(rand(170, 255));
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(${v},${v},${v},0.22)`); grd.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// camera-facing quads rebuilt on the CPU, sorted back to front
function cloud(scene, map, capacity, additive) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(capacity * 12), col = new Float32Array(capacity * 16), uv = new Float32Array(capacity * 8), idx = [];
  for (let i = 0; i < capacity; i++) {
    uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
    const v = i * 4; idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  const attr = (a, n) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr(pos, 3)); geo.setAttribute('color', attr(col, 4)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.setDrawRange(0, 0);
  const mat = new THREE.MeshBasicNodeMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = additive ? 11 : 10; scene.add(mesh);
  const list = [], right = new THREE.Vector3(), up = new THREE.Vector3(), eye = new THREE.Vector3();
  return {
    add(p) { if (list.length >= capacity) list.shift(); list.push({ age: 0, spin: rand(0, 6.3), turn: rand(-0.4, 0.4), drag: 1, rise: 0, fadeIn: 0.08, ...p }); },
    clear() { list.length = 0; geo.setDrawRange(0, 0); },
    update(dt, camera, wind) {
      camera.matrixWorld.extractBasis(right, up, eye);
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        if ((p.age += dt) >= p.life) { list.splice(i, 1); continue; }
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy = p.vy * k + p.rise * dt; p.vz *= k;
        p.x += (p.vx + wind * Math.min(1, p.age)) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.spin += p.turn * dt;
        p.d = (p.x - camera.position.x) ** 2 + (p.y - camera.position.y) ** 2 + (p.z - camera.position.z) ** 2;
      }
      list.sort((a, b) => b.d - a.d);
      let n = 0;
      for (const p of list) {
        const t = p.age / p.life, s = p.s0 + (p.s1 - p.s0) * (1 - (1 - t) * (1 - t));
        const alpha = p.alpha * Math.min(1, t / p.fadeIn) * (1 - t) ** 1.3;
        const c = Math.cos(p.spin) * s / 2, q = Math.sin(p.spin) * s / 2;
        for (let v = 0; v < 4; v++) {
          const sx = v === 1 || v === 2 ? 1 : -1, sy = v > 1 ? 1 : -1;
          const a = sx * c - sy * q, b = sx * q + sy * c, o = (n * 4 + v) * 3, oc = (n * 4 + v) * 4;
          pos[o] = p.x + right.x * a + up.x * b; pos[o + 1] = p.y + right.y * a + up.y * b; pos[o + 2] = p.z + right.z * a + up.z * b;
          // smoke is darker underneath
          const shade = additive ? 1 : sy > 0 ? 1.18 : 0.72, m = p.cool ? Math.max(0, 1 - t * p.cool) : 1;
          col[oc] = p.r * shade; col[oc + 1] = p.g * shade * (additive ? m : 1); col[oc + 2] = p.b * shade * (additive ? m * m : 1); col[oc + 3] = alpha;
        }
        n++;
      }
      geo.setDrawRange(0, n * 6);
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
  };
}

// chunks that fly, bounce off the ground and stay as rubble
function chunks(scene, material, capacity) {
  const geo = chipped(0, 0, 0, 0.5, 0.36, 0.42, 0.16, 0.14, 7);
  const n = geo.attributes.position.count;
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  const mesh = new THREE.InstancedMesh(geo, material, capacity);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);
  const list = [], dummy = new THREE.Object3D(), color = new THREE.Color();
  let next = 0;
  // the tint buffer must exist before the first draw, or the material compiles without it and chunks stay white
  mesh.setColorAt(0, color.set('#ffffff'));
  return {
    add(p, hex, size) {
      const i = next++ % capacity;
      list[i] = { ...p, size, rx: rand(0, 6), ry: rand(0, 6), wx: rand(-7, 7), wy: rand(-7, 7), rest: false, dirty: true };
      mesh.setColorAt(i, color.set(hex).multiplyScalar(rand(0.75, 1.15)));
      mesh.instanceColor.needsUpdate = true; mesh.count = Math.min(capacity, next);
    },
    clear() { list.length = 0; next = 0; mesh.count = 0; },
    update(dt, world) {
      let moved = false;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p.rest && !p.dirty) continue;
        if (!p.rest) {
          p.vy -= 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.ry += p.wy * dt;
          const floor = heightAt(world, p.x, p.z) + p.size * 0.22;
          if (p.y < floor) {
            p.y = floor; p.vy *= -0.28; p.vx *= 0.6; p.vz *= 0.6; p.wx *= 0.4; p.wy *= 0.4;
            if (Math.abs(p.vy) < 1.2) p.rest = true;
          }
        }
        p.dirty = false;
        dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.rx, p.ry, 0); dummy.scale.setScalar(p.size); dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix); moved = true;
      }
      if (moved) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
export { cloud, chunks, puffTexture, rand, LOOK };
