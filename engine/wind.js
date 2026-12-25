// Wind made visible: thin sheets of sand creeping over the ground and grit drifting past the camera.
// Both live in a box that follows the camera, so a world of any size costs the same two draws.
//   const wind = createWind(scene, { height: (x, z) => y });  wind.update(dt, camera);
import { billow } from './blast.js';
import { createParticles } from './particles.js';

export function createWind(scene, { height = () => 0, dir = [1, 0.35], speed = 6, color = 0xc2a988, strength = 1 } = {}) {
  const map = billow(31, 96);
  const sheets = createParticles(scene, { map, capacity: 90, soft: 0.9 });
  const grit = createParticles(scene, { map, capacity: 140 });
  const len = Math.hypot(dir[0], dir[1]), wx = dir[0] / len, wz = dir[1] / len;
  const R = Math.random;
  let owedSheets = 0, owedGrit = 0, primed = false;

  // somewhere in front of the camera, out to "far" metres
  function place(camera, near, far) {
    const e = camera.matrixWorld.elements, fx = -e[8], fz = -e[10], l = Math.hypot(fx, fz) || 1;
    const d = near + R() * (far - near), side = (R() - 0.5) * d * 1.8;
    return [camera.position.x + (fx / l) * d - (fz / l) * side, camera.position.z + (fz / l) * d + (fx / l) * side];
  }
  function sheet(camera, age) {
    const [x, z] = place(camera, 16, 60), v = speed * (0.7 + R() * 0.7);
    sheets.emit(x + wx * v * age, height(x, z) + 0.25, z + wz * v * age,
      { color, life: 3 + R() * 2 - age, s0: 1 + R(), s1: 3 + R() * 2.5, a: 0.24 * strength, vx: wx * v, vz: wz * v, roll: (R() - 0.5) * 0.3 });
  }
  function mote(camera, age) {
    const [x, z] = place(camera, 3, 22), v = speed * (0.9 + R() * 0.6);
    grit.emit(x + wx * v * age, height(x, z) + 0.3 + R() * R() * 4, z + wz * v * age,
      { color, life: 2.5 + R() - age, s0: 0.015 + R() * 0.025, a: 0.55 * strength, vx: wx * v, vy: (R() - 0.5) * 0.5, vz: wz * v });
  }
  return {
    update(dt, camera) {
      if (!primed) { // the air is already full when the first frame is drawn
        primed = true;
        for (let i = 0; i < 60; i++) sheet(camera, R() * 2);
        for (let i = 0; i < 100; i++) mote(camera, R() * 1.5);
      }
      for (owedSheets += dt * 20; owedSheets >= 1; owedSheets--) sheet(camera, 0);
      for (owedGrit += dt * 40; owedGrit >= 1; owedGrit--) mote(camera, 0);
      sheets.update(dt, camera); grit.update(dt, camera);
    },
  };
}
