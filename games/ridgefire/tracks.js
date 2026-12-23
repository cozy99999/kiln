// Caterpillar track: separate links that travel round the sprocket, road wheels and idler.
import * as THREE from 'three';
import { Forge } from '../../engine/forge.js';

export const ROAD_X = [-2.25, -1.5, -0.75, 0, 0.75, 1.5, 2.25];
export const WHEELS = [...ROAD_X.map((x) => ({ x, y: 0.47, r: 0.36 })), { x: -3.02, y: 0.76, r: 0.36, teeth: true }, { x: 3.02, y: 0.74, r: 0.33 }];

// Closed path round the wheels in (x, y): along the ground forward, up over the idler, back along the top.
const PATH = [[-2.4, 0.06], [2.4, 0.06], [2.75, 0.2], [3.2, 0.48], [3.39, 0.75], [3.24, 1.02], [2.95, 1.11], [1.5, 1.02], [0, 1.08], [-1.5, 1.02], [-2.95, 1.16], [-3.28, 1.04], [-3.42, 0.76], [-3.22, 0.47], [-2.75, 0.2]];
const SEG = PATH.map((a, i) => { const b = PATH[(i + 1) % PATH.length]; return { a, dx: b[0] - a[0], dy: b[1] - a[1], len: Math.hypot(b[0] - a[0], b[1] - a[1]) }; });
const LENGTH = SEG.reduce((s, g) => s + g.len, 0);
const COUNT = Math.round(LENGTH / 0.165);

export function linkGeometry() {
  const f = new Forge();
  f.box(0.13, 0.055, 0.56, '#2e2a26', { at: [0, -0.028, 0], mat: 'rust', tile: 0.7 });
  f.box(0.05, 0.04, 0.5, '#46403a', { at: [0.02, -0.062, 0], mat: 'metal', tile: 0.6 });
  f.box(0.07, 0.09, 0.07, '#2a2724', { at: [-0.01, 0.015, 0] });
  return f.build();
}

export function wheelGeometry(r, teeth, hub) {
  const f = new Forge(), flat = [Math.PI / 2, 0, 0];
  const disc = (rad, w, z, color, seg = 20) => f.add(new THREE.CylinderGeometry(rad, rad, w, seg), color, { rot: flat, at: [0, 0, z] });
  disc(r, 0.22, 0, teeth ? hub : '#1e1d1b');
  disc(r * 0.8, 0.04, 0.12, hub); disc(r * 0.62, 0.02, 0.145, '#3c3f2c'); disc(r * 0.3, 0.09, 0.17, hub, 10);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; disc(0.035, 0.04, 0.165, '#262620', 6); f.parts.at(-1).translate(Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46, 0); }
  if (teeth) for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    f.add(new THREE.BoxGeometry(0.09, 0.09, 0.07), '#34302a', { at: [Math.cos(a) * r, Math.sin(a) * r, 0.09], rot: [0, 0, a] });
  }
  return f.build();
}

export function createTrack(link, material) {
  const mesh = new THREE.InstancedMesh(link, material, COUNT);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  const d = new THREE.Object3D();
  return {
    mesh,
    // travel: distance driven; loose: the track has been shot off and lies on the ground.
    set(travel, loose) {
      for (let i = 0; i < COUNT; i++) {
        let s = (((i * LENGTH) / COUNT - travel) % LENGTH + LENGTH) % LENGTH, k = 0;
        while (s > SEG[k].len) s -= SEG[k++].len;
        const g = SEG[k], u = s / g.len;
        d.position.set(g.a[0] + g.dx * u, g.a[1] + g.dy * u, 0);
        d.rotation.set(0, 0, Math.atan2(g.dy, g.dx));
        if (loose && d.position.y > 0.5) {
          d.position.set(-3.4 - (i % 40) * 0.17, 0.05, Math.sin(i * 0.3) * 0.25 + 0.3);
          d.rotation.set(0, Math.sin(i * 0.5) * 0.3, 0);
        }
        d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
