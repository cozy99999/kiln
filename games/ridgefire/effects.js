// What happens when something fires, lands or burns.
import * as THREE from 'three';
import { forgeMaterial } from '../../engine/forge.js';
import { cloud, chunks, puffTexture, rand, LOOK } from './fx.js';
import { heightAt } from './world.js';

const col = (hex) => { const c = new THREE.Color(hex); return { r: c.r, g: c.g, b: c.b }; };

export function createEffects(engine) {
  const { scene } = engine, map = puffTexture();
  const smoke = cloud(scene, map, 900, false), fire = cloud(scene, map, 320, true);
  const rubble = chunks(scene, forgeMaterial({ roughness: 0.92 }), 700);
  const light = new THREE.PointLight('#ffb060', 0, 60, 1.6); scene.add(light);
  let glow = 0, shake = 0, burners = [];

  const puff = (sys, x, y, z, hex, o) => sys.add({ x, y, z, vx: 0, vy: 0, vz: 0, s0: 1, s1: 3, life: 2, alpha: 0.8, ...col(hex), ...o });
  const flame = (x, y, z, o, boost = 3) => {
    const c = col('#ff9a3c');
    fire.add({ x, y, z, vx: 0, vy: 0, vz: 0, s0: 0.6, s1: 2, life: 0.4, alpha: 0.9, r: c.r * boost, g: c.g * boost, b: c.b * boost, cool: 0.8, ...o });
  };
  const flash = (p, power) => { light.position.set(p[0], p[1] + 1.5, p[2]); glow = Math.max(glow, power); };

  function muzzle(p, d) {
    for (let i = 0; i < 14; i++) {
      const s = rand(2, 22);
      flame(p[0] + d[0] * s * 0.08, p[1] + d[1] * s * 0.08, p[2] + d[2] * s * 0.08, { vx: d[0] * s, vy: d[1] * s, vz: d[2] * s, drag: 9, s0: rand(0.5, 1.1), s1: rand(1.2, 2.4), life: rand(0.07, 0.2) }, 4);
    }
    for (let i = 0; i < 24; i++) {
      const s = rand(1, 14);
      puff(smoke, p[0], p[1], p[2], '#b6ada0', { vx: d[0] * s + rand(-2, 2), vy: d[1] * s + rand(-1, 1.5), vz: d[2] * s + rand(-2, 2), drag: 2.4, rise: 0.3, s0: 0.4, s1: rand(2, 4), life: rand(1.2, 3.2), alpha: 0.42 });
    }
    // blast wave kicks dust off the ground under the barrel
    for (let i = 0; i < 16; i++) {
      const a = rand(0, 6.3);
      puff(smoke, p[0] - d[0] * 2, p[1] - 1.9, p[2] - d[2] * 2, '#9b8a6b', { vx: Math.cos(a) * rand(3, 8), vy: rand(0, 1), vz: Math.sin(a) * rand(3, 8), drag: 2.6, s0: 0.8, s1: rand(2, 3.6), life: rand(1, 2.2), alpha: 0.34 });
    }
    flash(p, 140); shake = Math.max(shake, 0.25);
  }

  function explosion(p, size = 1, dirt = '#6d5a41', splash = false) {
    const [x, y, z] = p;
    if (splash) {
      for (let i = 0; i < 70; i++) puff(smoke, x + rand(-1, 1), y, z + rand(-1, 1), '#e6eef2', { vx: rand(-3, 3), vy: rand(4, 17), vz: rand(-3, 3), rise: -9, drag: 0.5, s0: 0.5, s1: rand(1.5, 3), life: rand(1, 2.4), alpha: 0.75 });
      return;
    }
    for (let i = 0; i < 34 * size; i++) flame(x + rand(-1, 1), y + rand(0, 1.5), z + rand(-1, 1), { vx: rand(-7, 7) * size, vy: rand(0, 11) * size, vz: rand(-7, 7) * size, drag: 4.5, s0: rand(1, 2) * size, s1: rand(2.6, 5) * size, life: rand(0.2, 0.7) }, rand(2, 4.5));
    // tall column of earth
    for (let i = 0; i < 40 * size; i++) puff(smoke, x + rand(-1, 1), y, z + rand(-1, 1), dirt, { vx: rand(-2, 2), vy: rand(3, 19) * size, vz: rand(-2, 2), drag: 1.9, rise: -0.6, s0: rand(0.8, 1.6), s1: rand(3, 5.5) * size, life: rand(1.4, 3.6), alpha: 0.85 });
    // drifting dark smoke
    for (let i = 0; i < 22 * size; i++) puff(smoke, x + rand(-2, 2), y + rand(0, 2), z + rand(-2, 2), '#4a443d', { vx: rand(-3, 3), vy: rand(1, 6), vz: rand(-3, 3), drag: 1, rise: 0.5, s0: 2, s1: rand(5, 9) * size, life: rand(3, 6), alpha: 0.5 });
    // low ring of dust
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283;
      puff(smoke, x, y + 0.4, z, '#a5927a', { vx: Math.cos(a) * rand(8, 14) * size, vy: rand(0, 1.5), vz: Math.sin(a) * rand(8, 14) * size, drag: 2.8, s0: 1.2, s1: rand(3, 5) * size, life: rand(1, 2.4), alpha: 0.4 });
    }
    for (let i = 0; i < 26 * size; i++) rubble.add({ x, y: y + 0.4, z, vx: rand(-9, 9), vy: rand(5, 17), vz: rand(-9, 9) }, dirt, rand(0.12, 0.5));
    flash(p, 420 * size); shake = Math.max(shake, 0.9 * size);
  }

  // masonry that lost its hit points: fallen is [{pos, mat}]
  function collapse(fallen, from) {
    const step = Math.max(1, Math.ceil(fallen.length / 110));
    for (let i = 0; i < fallen.length; i += step) {
      const f = fallen[i], [x, y, z] = f.pos, L = LOOK[f.mat] || LOOK.stone;
      const dx = x - from[0], dy = y - from[1], dz = z - from[2], l = Math.hypot(dx, dy, dz) || 1, v = rand(3, 11) / (1 + l * 0.15);
      for (let k = 0; k < 2; k++) rubble.add({ x: x + rand(-0.4, 0.4), y, z: z + rand(-0.4, 0.4), vx: (dx / l) * v + rand(-2, 2), vy: (dy / l) * v + rand(0, 5), vz: (dz / l) * v + rand(-2, 2) }, L.color, rand(0.3, 0.85));
      if (i % (step * 3) === 0) puff(smoke, x, y, z, '#b9ad99', { vx: rand(-2, 2), vy: rand(0, 2), vz: rand(-2, 2), drag: 1.5, rise: -0.3, s0: 1.5, s1: rand(4, 7), life: rand(2, 4.5), alpha: 0.5 });
    }
  }

  function leaves(p) {
    for (let i = 0; i < 30; i++) rubble.add({ x: p[0] + rand(-2, 2), y: p[1] + rand(2, 5), z: p[2] + rand(-2, 2), vx: rand(-4, 4), vy: rand(1, 7), vz: rand(-4, 4) }, i % 3 ? '#4d6b2a' : '#5b3f28', rand(0.1, 0.35));
  }

  // smoke that keeps pouring from a point returned by at()
  const burn = (at, rate, fierce) => burners.push({ at, rate, fierce, acc: 0 });

  return {
    muzzle, explosion, collapse, leaves, burn,
    hit(p) {
      for (let i = 0; i < 34; i++) flame(p[0], p[1], p[2], { vx: rand(-14, 14), vy: rand(-3, 14), vz: rand(-14, 14), drag: 2, rise: -8, s0: 0.22, s1: 0.1, life: rand(0.2, 0.8), spin: 0 }, 6);
      flash(p, 220);
    },
    trail(p, dt) { puff(smoke, p[0], p[1], p[2], '#cfc8bc', { s0: 0.25, s1: 1.1, life: 1.1, alpha: 0.22 }); },
    get shake() { return shake; },
    reset() { smoke.clear(); fire.clear(); rubble.clear(); burners = []; glow = 0; light.intensity = 0; },
    update(dt, world) {
      for (const b of burners) {
        b.acc += dt * b.rate;
        while (b.acc >= 1) {
          b.acc -= 1;
          const p = b.at();
          if (!p) continue;
          puff(smoke, p[0] + rand(-0.5, 0.5), p[1], p[2] + rand(-0.5, 0.5), b.fierce ? '#26221f' : '#6c665f', { vx: rand(-0.3, 0.3), vy: rand(1.5, 3), vz: rand(-0.3, 0.3), drag: 0.3, rise: 0.35, s0: 0.8, s1: rand(4, b.fierce ? 9 : 4), life: rand(3, b.fierce ? 7 : 3.5), alpha: b.fierce ? 0.72 : 0.4 });
          if (b.fierce && Math.random() < 0.7) flame(p[0] + rand(-1, 1), p[1] - 0.3, p[2] + rand(-0.8, 0.8), { vy: rand(1, 3), s0: rand(0.5, 1.2), s1: 0.3, life: rand(0.25, 0.6) }, 3);
        }
      }
      glow *= Math.exp(-dt * 14); shake *= Math.exp(-dt * 5);
      light.intensity = glow;
      const wind = world.wind * 0.35 + 0.5;
      smoke.update(dt, engine.camera, wind); fire.update(dt, engine.camera, wind); rubble.update(dt, world);
    },
  };
}
