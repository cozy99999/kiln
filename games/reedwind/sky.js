// Far ridges and drifting maple leaves.
import * as THREE from 'three/webgpu';
import { positionWorld, color as rgb, float, mix, smoothstep, mx_noise_float, mx_fractal_noise_float, vec3 } from 'three/tsl';
import { rng, noise2 } from '../../engine/rng.js';
import { height } from './world.js';

// Wooded ridges. Flat colour reads as cut paper, so each carries crowns, gullies, autumn patches
// and valley mist, all fading into the air with distance.
function woodland(base, shade, gold, air, mist, size, haze) {
  const p = positionWorld, q = p.mul(1 / size);
  // single trees, with a second octave of boughs so they survive a long lens
  const crowns = mx_noise_float(vec3(q.x, q.y.mul(0.75), q.z)).add(mx_noise_float(q.mul(2.7)).mul(0.7));
  const stands = mx_fractal_noise_float(p.mul(1 / (size * 7)), 3);                   // groups of one kind
  const gully = mx_fractal_noise_float(vec3(p.x.div(size * 5), p.y.div(size * 16), p.z.div(size * 5)), 3);
  let c = mix(rgb(shade), rgb(base), smoothstep(-0.35, 0.45, crowns));
  // autumn stands break up crown by crown; one hard edge round each patch reads as camouflage
  c = mix(c, rgb(gold).mul(crowns.mul(0.35).add(0.95)), smoothstep(-0.05, 0.55, stands.add(crowns.mul(0.45))).mul(0.6));
  c = c.mul(mx_noise_float(q.mul(6)).mul(0.45).add(1));                                 // leaf-mass speckle
  c = c.mul(gully.mul(0.55).add(1).clamp(0.7, 1.25));
  c = mix(c, rgb(air), float(haze));
  return mix(c, rgb(mist), smoothstep(16, -4, p.y.add(stands.mul(14))).mul(0.85));
}

export function ridges(scene) {
  const n = noise2(41), R = rng(43);
  const layers = [
    { r: 190, base: 6, amp: 26, tree: 3.2, paint: ['#4c5540', '#232b22', '#9a6a34', '#c79a70', '#e0b283', 2.6, 0.08] },
    { r: 290, base: 12, amp: 46, tree: 1.8, paint: ['#4f5c52', '#303d3b', '#8a7452', '#cfa583', '#e8bd92', 4.5, 0.42] },
    { r: 420, base: 22, amp: 74, tree: 0, paint: ['#5c6b70', '#46565f', '#7c7a70', '#d8b296', '#eec9a4', 8, 0.68] },
  ];
  for (const { r, base, amp, tree, paint } of layers) {
    const pos = [], idx = [], seg = 1600;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r + 55;
      // the skyline is bristling tree tops, not a smooth curve
      const h = base + n.fbm(Math.cos(a) * 3.1 + r, Math.sin(a) * 3.1, 5) ** 1.6 * amp * 1.8 + (n.fbm(a * 60, r, 2) - 0.5) * amp * 0.08
        + (i % 2 ? R() * tree : -R() * tree * 0.3);
      pos.push(x, -12, z, x, h, z);
      if (i < seg) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false });
    m.colorNode = woodland(...paint);
    scene.add(new THREE.Mesh(g, m));
  }
}

// A maple leaf, `r` metres from the stalk to the middle tip: five toothed lobes, not a star.
export function leafShape(r) {
  const half = [[0.05, -0.75], [0.04, -0.3], [0.42, -0.48], [0.36, -0.2], [0.82, -0.02], [0.6, 0.08], [0.9, 0.42], [0.56, 0.38], [0.52, 0.56], [0.2, 0.36], [0.27, 0.74], [0.11, 0.7], [0, 1]];
  const all = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
  return new THREE.ShapeGeometry(new THREE.Shape(all.map(([x, y]) => new THREE.Vector2(x * r, y * r))));
}

export function fallingLeaves(scene, count = 260) {
  const mesh = new THREE.InstancedMesh(leafShape(0.04), new THREE.MeshStandardNodeMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.8 }), count);
  const R = rng(77), c = new THREE.Color(), o = new THREE.Object3D();
  const leaves = Array.from({ length: count }, (_, i) => {
    mesh.setColorAt(i, c.set(R.pick(['#8a2616', '#a8461a', '#6e2012', '#b47c24'])));
    return { x: R.range(-18, 18), y: R.range(0, 7), z: R.range(-18, 18), fall: R.range(0.25, 0.7), spin: R.range(1, 4), p: R() * 6.28 };
  });
  mesh.frustumCulled = false;
  scene.add(mesh);
  // the leaves live in a box that follows the viewer, wrapping at its edges
  const wrap = (v, mid) => mid + ((((v - mid + 18) % 36) + 36) % 36) - 18;
  return (dt, t, mid) => {
    leaves.forEach((l, i) => {
      l.x = wrap(l.x + dt * (0.9 + Math.sin(t * 0.7 + l.p) * 0.6), mid.x);
      l.z = wrap(l.z + dt * Math.sin(t * 0.9 + l.p) * 0.4, mid.z);
      l.y -= dt * l.fall;
      if (l.y < 0) l.y += 7;
      o.position.set(l.x, height(l.x, l.z) + l.y + 0.03, l.z);
      o.rotation.set(l.y < 0.15 ? -1.57 : t * l.spin + l.p, l.p, t * l.spin * 0.6);
      o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
