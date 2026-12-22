// Looks only: reads the sim, never changes it.
import * as THREE from 'three';
import { Forge, forgeMaterial } from '../../engine/forge.js';
import { orbit } from '../../engine/camera.js';

export async function createView(engine, sim) {
  const { scene } = engine, mat = forgeMaterial();
  const crate = (wood) => {
    const f = new Forge({ '#6b4526': 'wood' }).box(0.94, 0.94, 0.94, wood, { at: [0, -0.47, 0], mat: 'planks', tile: 1 });
    for (const y of [-0.5, 0.4]) f.box(1, 0.1, 1, '#6b4526', { at: [0, y, 0] });
    return f.build();
  };
  const crates = ['#d99a4e', '#c9793f', '#e0b267'].map(crate);
  const ball = new THREE.IcosahedronGeometry(0.45, 2);
  const ballMat = new THREE.MeshStandardMaterial({ color: '#3d4a63', roughness: 0.35, metalness: 0.6 });

  // a palette entry per colour textures the whole island
  const island = new Forge({ '#79b65a': 'grass', '#8a6a4d': 'ground', '#7a5236': 'bark', '#4f9a4a': 'grass' }).box(14, 1, 10, '#79b65a', { at: [0, -1, 0] }).box(13.4, 3, 9.4, '#8a6a4d', { at: [0, -4, 0] });
  for (const [x, z] of [[-6, -4], [6, -4], [-6, 3.5], [6, 3]]) island.cyl(0.15, 0.2, 1, '#7a5236', { at: [x, 0, z] }).ball(0.8, '#4f9a4a', { at: [x, 0.8, z] });
  const ground = new THREE.Mesh(island.build(), mat); ground.receiveShadow = ground.castShadow = true; scene.add(ground);

  const meshes = new Map();
  const sync = () => {
    const live = new Set();
    for (const [list, make] of [[sim.crates, (c) => new THREE.Mesh(crates[c.hue], mat)], [sim.balls, () => new THREE.Mesh(ball, ballMat)]])
      for (const o of list) {
        let m = meshes.get(o);
        if (!m) { m = make(o); m.castShadow = m.receiveShadow = true; scene.add(m); meshes.set(o, m); }
        m.position.copy(o.body.translation()); m.quaternion.copy(o.body.rotation()); live.add(o);
      }
    for (const [o, m] of meshes) if (!live.has(o)) { scene.remove(m); meshes.delete(o); }
  };

  return {
    shots: [orbit({ center: () => [0, 1.5, 0], radius: 18, height: 7, speed: 0.08, start: 1.1 })],
    update() { sync(); engine.hud.stats({ Level: sim.level, Toppled: sim.toppled }); },
    onEvent(e) { engine.audio.sfx(e.type === 'level' ? 'good' : 'build'); },
  };
}
