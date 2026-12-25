// A ground explosion: flash, fireball, jets of thrown earth, a dust ring running along the ground,
// streaking sparks, then a dark column that rises late and hangs. Also the soft-puff textures it uses.
//   const blast = createBlasts(scene);  blast.explode(x, y, z, radius);  blast.update(dt, camera);
import * as THREE from 'three';
import { normalView, positionViewDirection, uniform, vec3 } from 'three/tsl';
import { noise2 } from './rng.js';
import { createParticles } from './particles.js';
import { createSparks } from './trails.js';

const canvas = (size) => Object.assign(document.createElement('canvas'), { width: size, height: size });
const asMap = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

/** A cauliflower puff: ragged noise-broken edge, folds lit from above, so smoke and dust have volume. */
export function billow(seed, size = 192) {
  const c = canvas(size), g = c.getContext('2d'), img = g.createImageData(size, size), n = noise2(seed);
  // each octave is turned off the axes, or the noise lattice shows as a grid of dots once sprites stack
  const oct = (x, y, k, a) => { const C = Math.cos(a), S = Math.sin(a); return n((x * C - y * S) * k + 40, (x * S + y * C) * k + 40); };
  const fbm = (x, y) => oct(x, y, 3.1, 0.6) * 0.52 + oct(x, y, 6.7, 2.1) * 0.28 + oct(x, y, 13.5, 3.9) * 0.13 + oct(x, y, 27, 5.1) * 0.07;
  const lumps = (x, y) => 1 - Math.abs(oct(x, y, 5.2, 1.3) * 2 - 1);   // ridged: the round heads of a cauliflower
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = i / size, y = j / size, q = lumps(x, y), f = fbm(x, y) * 0.72 + q * 0.28;
    // the edge itself is pushed in and out by the noise, so a puff never reads as a disc
    const d = Math.hypot(x - 0.5, y - 0.5) * 2 + (oct(x, y, 4.3, 4.4) - 0.5) * 0.75 + (oct(x, y, 10, 0.9) - 0.5) * 0.3;
    const edge = Math.min(1, Math.max(0, (1 - Math.hypot(x - 0.5, y - 0.5) * 2) * 5));
    const a = Math.min(1, Math.max(0, (0.86 - d) * 1.9)) * edge;
    const up = fbm(x, y - 0.045) * 0.72 + lumps(x, y - 0.045) * 0.28;
    const lit = Math.min(1, Math.max(0, 0.7 + (f - up) * 2.1 + (f - 0.5) * 0.35 + (0.5 - y) * 0.4));
    const k = (j * size + i) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = 255 * lit; img.data[k + 3] = 255 * a * 0.85;
  }
  g.putImageData(img, 0, 0);
  return asMap(c);
}

/** Loose earth in the air: hundreds of grains, thick in the middle, trailing off toward the bottom. */
function spray(seed, size = 128) {
  const c = canvas(size), g = c.getContext('2d');
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1300; i++) { // crumbs, not beads: small, angular, a few larger
    const t = R(), x = size * (0.5 + (R() - 0.5) * (R() * 0.75) * (0.35 + t)), y = size * (0.04 + t * 0.92);
    const r = (1 - t) * R() ** 3 * 4.2 + 0.55, lit = 120 + R() * 120 | 0, turn = R() * 6.283;
    g.fillStyle = 'rgba(' + lit + ',' + lit + ',' + lit + ',' + (1 - t * 0.7) + ')';
    g.beginPath();
    for (let k = 0; k < 5; k++) { const a = turn + k * 1.2566, d = r * (0.45 + R() * 0.9); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    g.fill();
  }
  return asMap(c);
}

function dot(size = 64) {
  const c = canvas(size), g = c.getContext('2d'), h = size / 2, gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return asMap(c);
}

/** The first instant: a white core with long uneven rays, as a lens sees it. */
export function starburst(size = 256) {
  const c = canvas(size), g = c.getContext('2d'), h = size / 2;
  const core = g.createRadialGradient(h, h, 0, h, h, h);
  core.addColorStop(0, '#fff'); core.addColorStop(0.16, 'rgba(255,255,255,0.75)'); core.addColorStop(0.45, 'rgba(255,255,255,0.12)'); core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core; g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const a = i * 0.2417 * 6.283, l = h * (0.45 + ((i * 7919) % 100) / 185), w = 0.018 + ((i * 104729) % 100) / 3400;
    const ray = g.createRadialGradient(h, h, 0, h, h, l);
    ray.addColorStop(0, 'rgba(255,255,255,0.6)'); ray.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = ray; g.beginPath(); g.moveTo(h, h);
    g.lineTo(h + Math.cos(a - w) * l, h + Math.sin(a - w) * l); g.lineTo(h + Math.cos(a + w) * l, h + Math.sin(a + w) * l); g.fill();
  }
  return asMap(c);
}

/** Pressure waves: a bubble of bright air, seen only at its rim, that outruns the fire and is gone. */
export function createShocks(scene, count = 6) {
  const geometry = new THREE.IcosahedronGeometry(1, 5);
  const list = Array.from({ length: count }, () => {
    const power = uniform(0), material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const rim = normalView.dot(positionViewDirection).abs().oneMinus();
    material.colorNode = vec3(1, 0.8, 0.58).mul(rim.pow(5).mul(power));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh);
    return { mesh, power, t: 9, r: 1 };
  });
  let next = 0;
  return {
    add(x, y, z, r = 6) { const s = list[next++ % count]; s.t = 0; s.r = r; s.mesh.position.set(x, y, z); s.mesh.visible = true; },
    update(dt) {
      for (const s of list) {
        if (!s.mesh.visible) continue;
        s.t += dt; const u = s.t / 0.42;
        s.mesh.visible = u < 1;
        s.mesh.scale.setScalar(s.r * (0.4 + 3.4 * (1 - (1 - Math.min(1, u)) ** 2)));
        s.power.value = 0.35 * Math.max(0, 1 - u) ** 1.6;
      }
    },
  };
}

export function createBlasts(scene, { dust = 0xb09a7c, earth = 0x5a4634, soft = 1.4, burn = 4 } = {}) {
  const puffs = billow(5), round = dot();
  const pool = (map, capacity, additive, fade, look) => createParticles(scene, { map, capacity, additive, soft: fade, ...look });
  const cloud = { erode: 0.6, shade: 0.7 };
  const ring = pool(puffs, 200, false, soft, cloud), smoke = pool(puffs, 700, false, soft, cloud), dirt = pool(spray(9), 300, false, 0.3);
  const fire = pool(puffs, 420, false, soft, { erode: 0.6, fire: true }), glow = pool(round, 60, true, soft), flare = pool(starburst(), 12, true, 0);
  const pools = [ring, smoke, dirt, fire, glow, flare];
  const embers = createSparks(scene, { capacity: 420, color: '#ff9a3c', gain: 9, life: 1.25, width: 0.035 });
  const shocks = createShocks(scene), burning = [], at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const R = Math.random, rnd = (k) => (R() - 0.5) * 2 * k;

  /** One rolling ball of fire; big blasts are several of these, each a moment after the last. */
  function ball(x, y, z, k, delay, count) {
    for (let i = 0; i < count; i++) {
      const h = R(), a = R() * 6.283, out = (1 - h * 0.6) * (1.2 + R() * 3.4) * k;
      fire.emit(x + rnd(0.5 * k), y + (0.3 + h * 1.2) * k, z + rnd(0.5 * k), {
        color: 0x1a1310, delay: delay + R() * 0.05, life: 0.5 + h * 0.6 + R() * 0.35, s0: (0.7 + R() * 0.7) * k, s1: (1.9 + h * 1.9) * k, a: 1,
        vx: Math.cos(a) * out, vy: (1.5 + h * 7.5) * k, vz: Math.sin(a) * out, drag: 0.12, g: 1.5, roll: rnd(1.5),
      });
    }
  }

  function explode(x, y, z, r = 6) {
    const k = r / 6, n = (v) => Math.round(v * Math.min(1.4, k) + 2);
    flare.emit(x, y + 1.2 * k, z, { color: 0xffe0b0, boost: 3, life: 0.13, s0: r * 1.7, s1: r * 2.4, a: 1, roll: 0 });
    glow.emit(x, y + 1.4 * k, z, { color: 0xff7a2a, boost: 1.2, life: 0.85, s0: r * 2, s1: r * 2.6, a: 0.42 });
    shocks.add(x, y + 0.6 * k, z, r);
    ball(x, y, z, k, 0, n(26));
    for (let i = 0; i < 3; i++) { const a = R() * 6.283, d = (1 + R() * 1.4) * k; ball(x + Math.cos(a) * d, y + (0.4 + R() * 1.6) * k, z + Math.sin(a) * d, k * (0.4 + R() * 0.25), 0.09 + i * 0.1 + R() * 0.05, n(7)); }

    // embers: a hard fast spray first, then a slower fountain that bounces and lies glowing
    at.set(x, y + 0.7, z);
    embers.burst(at, { dir: up, count: n(38), speed: 21 * Math.sqrt(k), spread: 1.25, floor: y + 0.32 });
    embers.burst(at, { dir: up, count: n(16), speed: 11, spread: 0.7, floor: y + 0.32 });

    for (let i = 0; i < n(20); i++) { // the soil column, lit orange from below while the fire lives
      const h = R();
      smoke.emit(x + rnd(0.9 * k), y + h * 1.5, z + rnd(0.9 * k), {
        color: h < 0.55 ? 0x8a4a22 : 0x3a2c22, to: 0x5d5046, delay: 0.1 + R() * 0.16, life: 2.2 + R() * 2.4, s0: (0.9 + R()) * k, s1: (3 + R() * 2.4) * k, a: 0.85,
        vx: rnd(1.9) * k, vy: (3 + h * 9) * k, vz: rnd(1.9) * k, drag: 0.16, g: -0.3, wx: 0.8, wz: 0.3, roll: rnd(0.5),
      });
    }
    for (let i = 0; i < n(34); i++) { // clods and grit
      const a = R() * 6.283, s = (2 + R() * 7) * k;
      dirt.emit(x + rnd(0.6 * k), y + 0.4, z + rnd(0.6 * k), {
        color: earth, life: 0.7 + R() * 0.9, s0: (0.8 + R() * 0.8) * k, s1: (1.9 + R() * 1.8) * k, a: 0.95,
        vx: Math.cos(a) * s, vy: (6 + R() * 11) * Math.sqrt(k), vz: Math.sin(a) * s, g: 13, drag: 0.55, stretch: 2.6,
      });
    }
    for (let i = 0; i < n(30); i++) { // dust driven out along the ground
      const a = i / n(30) * 6.283 + rnd(0.12), s = (13 + R() * 8) * k;
      ring.emit(x + Math.cos(a) * k, y + 0.35, z + Math.sin(a) * k, {
        color: dust, life: 0.9 + R() * 1.5, s0: 0.7 * k, s1: (2.4 + R() * 2.2) * k, a: 0.6,
        vx: Math.cos(a) * s, vy: 0.5 + R() * 1.1, vz: Math.sin(a) * s, drag: 0.018, roll: rnd(0.8),
      });
    }
    for (let j = 0; j < 6; j++) { // burning fingers thrown clear, each dragging smoke
      const a = R() * 6.283, e = 0.5 + R() * 0.7, s = (11 + R() * 9) * Math.sqrt(k), vx = Math.cos(a) * Math.cos(e) * s, vy = Math.sin(e) * s, vz = Math.sin(a) * Math.cos(e) * s;
      for (let i = 0; i < 8; i++) {
        const u = 0.35 + i / 8 * 0.65, o = { life: 0.35 + u * 0.35, s0: (0.55 - u * 0.25) * k, s1: (1.1 - u * 0.4) * k, a: 1, vx: vx * u, vy: vy * u, vz: vz * u, g: 9, drag: 0.35 };
        fire.emit(x, y + 0.5, z, { color: 0x1c1410, ...o });
        smoke.emit(x, y + 0.5, z, { ...o, color: 0x5c3a22, to: 0x6d6055, delay: 0.05, life: 1.1 + u * 0.9, s1: (1.7 - u * 0.5) * k, a: 0.6 });
      }
    }
    for (let i = 0; i < n(14); i++) { // what is left hanging, thinning downwind
      smoke.emit(x + rnd(1.8 * k), y + (1 + R() * 3.5) * k, z + rnd(1.8 * k), {
        color: 0x4b3f36, to: 0x9a8a78, delay: 0.5 + R() * 0.6, life: 4 + R() * 4, s0: 2 * k, s1: (5 + R() * 2.5) * k, a: 0.34,
        vx: rnd(0.8), vy: 1 + R() * 1.6, vz: rnd(0.8), drag: 0.5, wx: 1.1, wz: 0.4, roll: rnd(0.25),
      });
    }
    if (burn > 0) for (let i = 0; i < 4 && burning.length < 40; i++) { const a = R() * 6.283, d = R() * r * 0.55; burning.push({ x: x + Math.cos(a) * d, y, z: z + Math.sin(a) * d, left: burn * (0.45 + R() * 0.75), size: (0.35 + R() * 0.4) * Math.min(1.3, k), next: 0.35 }); }
  }

  /** Small fires that go on burning where a blast threw fuel or wreckage. */
  function smoulder(dt) {
    for (let i = burning.length - 1; i >= 0; i--) {
      const b = burning[i];
      b.left -= dt; b.next -= dt;
      if (b.left <= 0) { burning.splice(i, 1); continue; }
      if (b.next > 0) continue;
      b.next = 0.07 + R() * 0.05;
      const s = b.size * Math.min(1, b.left);
      fire.emit(b.x + rnd(0.25 * s), b.y + 0.15, b.z + rnd(0.25 * s), { color: 0x1a1310, life: 0.45 + R() * 0.35, s0: s * 0.9, s1: s * 0.5, a: 1, vx: rnd(0.2), vy: 1.7 + R() * 1.4, vz: rnd(0.2), wx: 0.5, roll: rnd(1.2) });
      if (R() < 0.22) smoke.emit(b.x, b.y + s * 1.6, b.z, { color: 0x3a2e27, to: 0x6b5f56, life: 2.2 + R() * 1.6, s0: s * 0.8, s1: s * 3.4, a: 0.32, vy: 1.7, wx: 1, wz: 0.3, roll: rnd(0.4) });
    }
  }

  /** Something heavy lands: dust and earth, no fire. */
  function slam(x, y, z, r = 6) {
    const k = r / 6;
    flare.emit(x, y + 0.8, z, { color: 0xffc890, boost: 1.6, life: 0.12, s0: r * 0.9, s1: r * 1.5, a: 0.8, roll: 0 });
    shocks.add(x, y + 0.3, z, r * 0.8);
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * 6.283 + rnd(0.1), s = (12 + R() * 9) * k;
      ring.emit(x + Math.cos(a), y + 0.4, z + Math.sin(a), { color: dust, life: 1.3 + R() * 1.6, s0: 0.9 * k, s1: (3 + R() * 2.6) * k, a: 0.66, vx: Math.cos(a) * s, vy: 0.7 + R() * 2, vz: Math.sin(a) * s, drag: 0.03, roll: rnd(0.7) });
    }
    for (let i = 0; i < 46; i++) { const a = R() * 6.283, s = (2 + R() * 7) * k; dirt.emit(x, y + 0.4, z, { color: earth, life: 0.8 + R() * 0.9, s0: 0.9 * k, s1: (2 + R() * 2) * k, a: 0.95, vx: Math.cos(a) * s, vy: 5 + R() * 10, vz: Math.sin(a) * s, g: 13, drag: 0.55, stretch: 2.4 }); }
    for (let i = 0; i < 18; i++) smoke.emit(x + rnd(1.6), y + R() * 2, z + rnd(1.6), { color: 0x6b5847, to: 0xa08d78, life: 3 + R() * 3, s0: 1.6 * k, s1: (4 + R() * 2.4) * k, a: 0.5, vx: rnd(1.6), vy: 1 + R() * 3.4, vz: rnd(1.6), drag: 0.3, wx: 0.9, wz: 0.3, roll: rnd(0.4) });
    at.set(x, y + 0.5, z); embers.burst(at, { dir: up, count: 30, speed: 13, spread: 1.4, floor: y + 0.32 });
  }

  return {
    explode, slam, embers, shocks, fire,
    update(dt, camera) { smoulder(dt); shocks.update(dt); embers.update(dt, camera); for (const p of pools) p.update(dt, camera); },
  };
}

/** Camera shake that dies away. Call apply() after the camera has been placed for the frame. */
export function createShake() {
  let power = 0, t = 0;
  return {
    add(strength, distance = 0) { power = Math.min(1, power + strength / (1 + (distance / 18) ** 2)); },
    apply(camera, dt) {
      if (power < 0.004) return;
      t += dt;
      const p = power * power;
      camera.position.x += Math.sin(t * 47) * p * 0.22; camera.position.y += Math.sin(t * 61 + 1) * p * 0.26;
      camera.rotateZ(Math.sin(t * 39 + 2) * p * 0.035);
      power *= Math.pow(0.05, dt);
    },
  };
}