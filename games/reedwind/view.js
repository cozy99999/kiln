// Looks and sound: reads the sim, never changes it.
import * as THREE from 'three';
import { createParticles } from '../../engine/particles.js';
import { createSfx } from '../../engine/sfx.js';
import { occluders } from './shrine.js';
import { sightline } from '../../engine/camera.js';
import { buildScenery } from './scenery.js';
import { createActors } from './actors.js';
import { createHud } from './hud.js';
import { createFeel } from '../../engine/feel.js';
import { createSparks } from '../../engine/trails.js';
import { starburst } from '../../engine/blast.js';
import { createControls } from './controls.js';
import { height, FIRE } from './world.js';

const SOUNDS = {
  cue: { layers: [{ n: 'sine', f0: 2100, f1: 2500, dur: 0.22, vol: 0.32 }, { n: 'sine', f0: 3300, f1: 3500, dur: 0.12, vol: 0.14 }], ref: 14 },
  warn: { layers: [{ n: 'sine', f0: 150, f1: 90, dur: 0.6, vol: 0.6 }, { n: 'triangle', f0: 620, f1: 420, dur: 0.4, vol: 0.2 }], ref: 14 },
  dodge: { layers: [{ n: 'noise', f0: 1800, f1: 260, dur: 0.45, vol: 0.4 }], ref: 14 },
  drum: { layers: [{ n: 'sine', f0: 92, f1: 40, dur: 0.9, vol: 1 }, { n: 'noise', f0: 420, f1: 80, dur: 0.16, vol: 0.35 }], ref: 30, echo: 0.4 },
  swing: { layers: [{ n: 'noise', f0: 700, f1: 3200, dur: 0.2, vol: 0.5, attack: 0.07, filter: 'bandpass', q: 2.5 }], ref: 14 },
  heavy: { layers: [{ n: 'noise', f0: 300, f1: 2000, dur: 0.36, vol: 0.7, attack: 0.12, filter: 'bandpass', q: 2 }], ref: 14 },
  clash: { layers: [{ n: 'square', f0: 2350, f1: 2300, dur: 0.16, vol: 0.14, filter: 'highpass' }, { n: 'sine', f0: 3720, f1: 3660, dur: 0.5, vol: 0.16 }, { n: 'noise', f0: 6000, f1: 2500, dur: 0.07, vol: 0.5 }], ref: 18, echo: 0.3 },
  parry: { layers: [{ n: 'sine', f0: 2900, f1: 2860, dur: 1.1, vol: 0.24 }, { n: 'sine', f0: 4350, f1: 4300, dur: 0.8, vol: 0.12 }, { n: 'noise', f0: 7000, f1: 3000, dur: 0.09, vol: 0.6 }], ref: 20, echo: 0.45 },
  hit: { layers: [{ n: 'noise', f0: 2400, f1: 260, dur: 0.17, vol: 0.8 }, { n: 'sine', f0: 150, f1: 55, dur: 0.16, vol: 0.6 }], ref: 14 },
  hurt: { layers: [{ n: 'noise', f0: 900, f1: 150, dur: 0.22, vol: 0.8 }, { n: 'sawtooth', f0: 140, f1: 90, dur: 0.22, vol: 0.2, filter: 'lowpass' }], ref: 14 },
  step: { layers: [{ n: 'noise', f0: 1300, f1: 260, dur: 0.075, vol: 0.34, filter: 'lowpass' }, { n: 'noise', f0: 3400, f1: 2400, dur: 0.11, vol: 0.09, at: 0.015, filter: 'bandpass', q: 1.4 }, { n: 'sine', f0: 105, f1: 55, dur: 0.08, vol: 0.3 }], ref: 8, gap: 0.05, max: 6, echo: 0.04 },
  cricket: { layers: [0, 0.07, 0.14].map((at) => ({ n: 'sine', f0: 4550, dur: 0.045, vol: 0.05, at, attack: 0.012 })), ref: 40, echo: 0.25 },
  fall: { layers: [{ n: 'noise', f0: 500, f1: 90, dur: 0.3, vol: 0.7, at: 0.55 }], ref: 14 },
};

function dot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  r.addColorStop(0, '#fff'); r.addColorStop(0.55, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function createView(engine, sim) {
  const { scene, hud, sky, grade } = engine;
  // The road runs into a low autumn sun: everything that stands in the grass is lit from behind.
  sky.sunTo(0.3, 0.95);
  sky.fix({
    night: 0.1, background: 0.85, environment: 0.75, sun: ['#ffc07a', 5.2], dir: [0.3, 0.27, 0.92],
    hemi: ['#c9b6b8', '#7a5428', 0.5], fog: '#d9a873', tint: ['#ffd9b0', '#b7bfe6'], haze: { away: '#c9a7b4', depth: 0.12 },
  });
  sky.fog.near = 45; sky.fog.far = 520;
  sky.heightFog({ base: 0, height: 7, density: 0.42, reach: 85, glow: 0.7 });
  grade.saturation.value = 1.12; grade.contrast.value = 1.08; grade.vignette.value = 0.32;
  grade.shadows.value.set(0.96, 0.98, 1.06); grade.highlights.value.set(1.05, 1.0, 0.93);
  const scenery = await buildScenery(engine);
  const actors = await createActors(engine, sim);
  const controls = createControls(engine, sim);
  const sfx = createSfx(engine, SOUNDS);
  const map = dot();
  const sparks = createParticles(scene, { map, capacity: 160, additive: true, near: 0.4 });
  const blood = createParticles(scene, { map, capacity: 220, soft: 0.3, shade: 0.4, near: 0.4 });
  const smoke = createParticles(scene, { map, capacity: 90, soft: 0.6, shade: 0.6 });
  const R = Math.random;
  const ink = createHud(engine), steel = createSparks(scene, { capacity: 360, gain: 9, life: 0.6 });
  const feel = createFeel(engine.camera, { gap: 6, marks: [[2, '二|Two down'], [3, '三|Three down'], [4, '四|Four down'], [6, '鬼神|Unstoppable']], onStreak: (w) => { if (controls.on) ink.call(...w.split('|'), '#ffd98a'); } });
  // a star of light on the enemy's blade: gold = parry now, red = heavy, get out of the way
  const star = starburst(), glints = [...Array(6)].map(() => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: star, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    s.visible = false; s.t = 9; scene.add(s); return s;
  });
  const warned = new Map();
  function glint(f, red) {
    const s = glints.find((q) => q.t > q.life || !q.visible) || glints[0];
    s.f = f; s.red = red; s.t = 0; s.life = red ? 0.5 : 0.34; s.visible = true;
    s.material.color.set(red ? '#ff2a14' : '#ffc457').multiplyScalar(red ? 5 : 6);
    sfx.play(red ? 'warn' : 'cue', f);
  }
  function cues(dt) {
    for (const f of sim.state().foes) {
      if (f.state !== 'windup') { warned.delete(f.id); continue; }
      if (warned.has(f.id) || !(f.heavy || f.wind - f.t < 0.32)) continue;
      warned.set(f.id, 1); glint(f, f.heavy);
    }
    for (const s of glints) if (s.visible) {
      s.t += dt; const u = s.t / s.life, a = actors.foes.get(s.f.id);
      if (u >= 1 || !a?.tip) { s.visible = false; continue; }
      s.position.copy(a.tip); s.scale.setScalar((s.red ? 1.7 : 1.25) * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.2))); s.material.rotation = u * 0.7;
    }
  }
  // sparks fly off the steel, away from the one who struck
  function strike(e, count, speed) {
    const p = P(), f = sim.state().foes[e.id] || e, l = Math.hypot(f.x - p.x, f.z - p.z) || 1;
    const x = (p.x + f.x) / 2, z = (p.z + f.z) / 2;
    steel.burst(at(x, z, 1.25), { dir: new THREE.Vector3((p.x - f.x) / l * 0.4, 0.75, (p.z - f.z) / l * 0.4), count, speed, spread: 1, floor: height(x, z) + 0.02 });
  }
  let zoom = 0;
  let shake = 0, smokeClock = 0, kills = 0, now = 0, chirp = 2;
  // footfalls follow the distance each fighter has covered
  const strides = new Map();
  function footsteps() {
    const s = sim.state();
    for (const f of [s.player, ...s.foes]) {
      if (f.state === 'dead') continue;
      const w = strides.get(f) || { x: f.x, z: f.z, run: 0, v: 0 };
      strides.set(f, w);
      const d = Math.hypot(f.x - w.x, f.z - w.z);
      w.x = f.x; w.z = f.z;
      if (d > 1) { w.run = 0; continue; } // placed, not walked
      w.run += d;
      const stride = d > 0.06 ? 1.25 : 0.75;
      if (w.run < stride) continue;
      w.run = 0;
      sfx.play('step', { x: f.x, y: height(f.x, f.z), z: f.z, gain: d > 0.06 ? 1 : 0.65 });
    }
  }

  const P = () => sim.state().player;
  const at = (x, z, y = 0) => new THREE.Vector3(x, height(x, z) + y, z);
  const nearest = () => {
    const p = P(); let best = null, d = 1e9;
    for (const f of sim.state().foes) if (f.state !== 'dead') { const q = Math.hypot(f.x - p.x, f.z - p.z); if (q < d) { d = q; best = f; } }
    return { f: best, d };
  };

  const eye = new THREE.Vector3(), aim = new THREE.Vector3();
  let started = false, duel = 0, off = 0.55, side = 1;
  const clear = (ax, az, bx, bz) => sightline(occluders, ax, az, bx, bz);
  function follow() {
    const p = P(), s = Math.sin(controls.yaw), c = Math.cos(controls.yaw), pitch = controls.pitch;
    // in a fight, step out over the shoulder: the enemy's blade (and its cue) must not hide behind the hero
    duel += ((nearest().d < 5.5 ? 1 : 0) - duel) * 0.05;
    const dist = 4.1, wide = 0.55 + duel * 0.6;
    const want = at(p.x, p.z, 1.45);
    if (!started || aim.distanceTo(want) > 6) { aim.copy(want); started = true; }
    else aim.lerp(want, 0.3);
    // something in the way? try the other shoulder before pulling in
    const seen = (q) => clear(aim.x, aim.z, aim.x - s * dist - c * q, aim.z - c * dist + s * q);
    const goal = seen(wide * side) >= 1 ? wide * side : [-wide * side, 0, wide * side].reduce((a, b) => (seen(b) > seen(a) ? b : a));
    if (goal) side = Math.sign(goal);
    off += (goal - off) * 0.07;
    eye.set(aim.x - s * dist * Math.cos(pitch) - c * off, aim.y + 0.15 + duel * 0.25 + dist * Math.sin(pitch), aim.z - c * dist * Math.cos(pitch) + s * off);
    const k = clear(aim.x, aim.z, eye.x, eye.z);
    if (k < 1) eye.lerpVectors(aim, eye, Math.max(0.35, k));
    eye.y = Math.max(eye.y, height(eye.x, eye.z) + 0.45);
    if (shake > 0.001) eye.add(new THREE.Vector3((R() - 0.5) * shake, (R() - 0.5) * shake, (R() - 0.5) * shake));
    return { pos: eye, look: new THREE.Vector3(aim.x - c * off * 0.8 + s * 1.5, aim.y - 0.1, aim.z + s * off * 0.8 + c * 1.5), fov: 50, snap: true };
  }
  // side-on view of whoever the hero is fighting
  function fight(t) {
    const p = P(), { f, d } = nearest(), e = f && d < 9 ? f : { x: p.x + Math.sin(p.yaw) * 2, z: p.z + Math.cos(p.yaw) * 2 };
    const mx = (p.x + e.x) / 2, mz = (p.z + e.z) / 2, a = Math.atan2(e.x - p.x, e.z - p.z) + Math.PI / 2 + Math.sin(t * 0.12) * 0.35;
    const r = 3.6 + Math.min(d, 6) * 0.45;
    // film from whichever side of the duel is not screened off
    // and turned a little toward the low sun: lit edges and shining blades
    const lit = (q) => q + Math.max(-0.55, Math.min(0.55, Math.atan2(Math.sin(Math.PI + 0.3 - q), Math.cos(Math.PI + 0.3 - q))));
    const side = (q) => clear(mx, mz, mx + Math.sin(q) * r, mz + Math.cos(q) * r);
    const a0 = lit(a), a1 = lit(a + Math.PI), b = side(a0) >= side(a1) ? a0 : a1, k = Math.max(0.45, side(b));
    return { pos: at(mx + Math.sin(b) * r * k, mz + Math.cos(b) * r * k, 2.0), look: at(mx, mz, 0.95), fov: 42 };
  }
  function field(t) {
    const p = P();
    return { pos: at(p.x + 3.5 - t * 0.12, p.z - 9, 2.6), look: at(p.x - 0.5, p.z + 8, 1.4), fov: 46 };
  }
  function portrait(t) {
    const p = P(), a = p.yaw + 0.5 + Math.sin(t * 0.3) * 0.25;
    return { pos: at(p.x + Math.sin(a) * 2.3, p.z + Math.cos(a) * 2.3, 1.45), look: at(p.x, p.z, 1.05), fov: 40, snap: true };
  }
  // inspection: the nth living foe, or the warlord
  const inspect = (pick) => () => {
    const f = pick(sim.state().foes), a = f.yaw + 1.0;
    return { pos: at(f.x + Math.sin(a) * 2.6, f.z + Math.cos(a) * 2.6, 1.45), look: at(f.x, f.z, 1.05), fov: 40, snap: true };
  };
  const place = (pos, look, fov = 50) => () => ({ pos: at(pos[0], pos[1], pos[2]), look: at(look[0], look[1], look[2]), fov, snap: true });
  const shots = [follow, fight, field, portrait,
    inspect((f) => f.find((q) => q.kind === 'bandit' && q.state !== 'dead') || f[0]),
    inspect((f) => f.find((q) => q.kind === 'boss')),
    place([1.5, 15, 1.7], [0, 27, 2.6]), place([-2.5, 64, 3.1], [1, 78, 1]), place([13, 90, 4], [0, 106, 1.5]), place([-30, -8, 16], [0, 50, 0], 55),
    () => {
      let bone = null; actors.hero.root.traverse((o) => { if (!bone && /head$/i.test(o.name)) bone = o; });
      const h = bone.getWorldPosition(new THREE.Vector3()), a = P().yaw + 1.25;
      h.y += 0.06;
      return { pos: new THREE.Vector3(h.x + Math.sin(a) * 2.4, h.y + 0.25, h.z + Math.cos(a) * 2.4), look: h, fov: 12, snap: true };
    }];

  function clash(e, big) {
    for (let i = 0; i < (big ? 34 : 14); i++) {
      const a = R() * 6.28, v = 1.5 + R() * (big ? 5 : 3);
      sparks.emit(e.x, height(e.x, e.z) + 1.25, e.z, { life: 0.18 + R() * 0.3, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: R() * 3 - 0.5, g: -9, s0: 0.035, s1: 0.008, color: '#fff2c0', to: '#ff7a20', boost: 5, stretch: 4 });
    }
    sparks.emit(e.x, height(e.x, e.z) + 1.25, e.z, { life: 0.09, s0: big ? 0.9 : 0.45, s1: 0.1, color: '#ffe9c0', boost: 3, a: 0.8 });
  }
  function wound(x, z, n) {
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, v = 0.4 + R() * 1.6;
      blood.emit(x, height(x, z) + 1.0 + R() * 0.35, z, { life: 0.3 + R() * 0.35, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: R() * 2, g: -9, s0: 0.03 + R() * 0.05, s1: 0.09, color: '#4a0705', to: '#240302', a: 0.9 });
    }
  }
  function onEvent(e) {
    const p = P(), here = { x: p.x, z: p.z };
    if (e.type === 'swing') sfx.play(e.heavy ? 'heavy' : 'swing', here);
    else if (e.type === 'slash') { const f = sim.state().foes.find((q) => q.id === e.id); if (f) sfx.play(e.heavy ? 'heavy' : 'swing', f); }
    else if (e.type === 'clash') { clash(e, false); strike(e, 22, 7); engine.slow(0.1, 0.05); sfx.play('clash', e); shake = Math.max(shake, 0.04); }
    else if (e.type === 'parry') { clash(e, true); strike(e, 70, 10); engine.slow(0.14, 0.34); if (controls.on) ink.call('見切り', 'Parry', '#ffe2a0'); sfx.play('parry', e); shake = 0.07; }
    else if (e.type === 'dodge') { engine.slow(0.28, 0.42); sfx.play('dodge', e); if (controls.on) ink.call('かわし', 'Dodge', '#cfe6ff'); }
    else if (e.type === 'hit') { engine.slow(0.06, e.heavy ? 0.1 : 0.05); if (controls.on) feel.kick(e.heavy ? 0.012 : 0.005); wound(e.x, e.z, e.heavy ? 26 : 14); sfx.play('hit', e); shake = Math.max(shake, e.heavy ? 0.08 : 0.03); }
    else if (e.type === 'kill') { const chief = sim.state().foes[e.id]?.kind === 'boss'; engine.slow(chief ? 0.14 : 0.22, chief ? 2.2 : 0.42); feel.kill(); wound(e.x, e.z, 22); sfx.play('fall', e); kills++; }
    else if (e.type === 'hurt') { engine.slow(0.1, 0.06); feel.hurt(e.dmg / 100, { x: e.fx, z: e.fz }); wound(e.x, e.z, 10); sfx.play('hurt', e); shake = 0.1; }
    else if (e.type === 'death') { engine.slow(0.25, 1); ink.show('死', 'You have fallen', 'The wind carries you back to the road', { dead: true, secs: 4 }); }
    else if (e.type === 'phase') {
      if (e.phase === 'duel') { ink.show('黒鉄', 'Kurogane', 'The warlord steps into the ring', { secs: 3.4, bars: true }); sfx.play('drum', here); setTimeout(() => sfx.play('drum', here), 420); }
      else if (e.phase === 'won') {
        // let the last cut play out before the words
        setTimeout(() => { if (sim.state().phase === 'won') ink.show('風', 'The road is quiet again', 'The reeds forget. The wind does not.', { secs: 6, bars: true }); }, 2600);
        engine.audio.sfx('good');
      }
      else if (e.phase === 'camp' && controls.on) { ink.call('野営', 'The bandit camp'); sfx.play('drum', here); }
    }
    else if (e.type === 'reset') { ink.clear(); kills = 0; started = false; controls.yaw = 0; }
  }

  function update(dt) {
    now += dt;
    controls.update(dt);
    const p = P();
    if (!controls.on) {
      // watching the bot: keep the camera behind the hero, turned toward the next opponent
      const { f, d } = nearest();
      const want = f && d < 14 ? Math.atan2(f.x - p.x, f.z - p.z) : 0;
      controls.yaw += Math.atan2(Math.sin(want - controls.yaw), Math.cos(want - controls.yaw)) * Math.min(1, dt * 1.2);
    }
    actors.update(dt);
    scenery(dt, now, p, [p, ...sim.state().foes.filter((f) => f.state !== 'dead' && Math.hypot(f.x - p.x, f.z - p.z) < 30)]);
    for (smokeClock += dt; smokeClock > 0.11; smokeClock -= 0.11) {
      const F = { x: FIRE[0], z: FIRE[1] };
      smoke.emit(F.x + (R() - 0.5) * 0.3, height(F.x, F.z) + 0.8, F.z + (R() - 0.5) * 0.3, { life: 5 + R() * 2, vx: 0.35, vy: 0.9 + R() * 0.3, drag: 0.85, wx: 0.6, s0: 0.3, s1: 2.2, color: '#6d6660', to: '#b3aca6', a: 0.28 });
      sparks.emit(F.x + (R() - 0.5) * 0.4, height(F.x, F.z) + 0.3 + R() * 0.3, F.z + (R() - 0.5) * 0.4, { life: 0.35 + R() * 0.3, vy: 0.8 + R(), s0: 0.22, s1: 0.04, color: '#ffb347', to: '#d63a08', boost: 3, a: 0.8 });
      for (let i = 0; i < 3; i++) sparks.emit(F.x + (R() - 0.5) * 0.5, height(F.x, F.z) + 0.15 + R() * 0.2, F.z + (R() - 0.5) * 0.5, { life: 0.4 + R() * 0.35, vy: 1.1 + R() * 1.2, s0: 0.34, s1: 0.05, color: '#ff9a3a', to: '#c22a04', boost: 2.2, a: 0.6 });
    }
    sparks.update(dt, engine.camera); blood.update(dt, engine.camera); smoke.update(dt, engine.camera);
    shake *= Math.exp(-(engine.realDt || dt) * 9);
    sfx.wind({ vol: 0.11, every: 6 });
    if (now > chirp) { chirp = now + 1.8 + R() * 4; sfx.play('cricket', { x: p.x + (R() - 0.5) * 24, y: height(p.x, p.z), z: p.z + (R() - 0.5) * 24 }); }
    footsteps();
    cues(dt); steel.update(dt, engine.camera);
    const s = sim.state(), real = engine.realDt || dt;
    zoom += ((engine.pace < 0.6 ? 1 : 0) - zoom) * (1 - Math.exp(-real * (engine.pace < 0.6 ? 16 : 5)));
    ink.update(real, { live: controls.on, hp: p.hp / 100, me: p, foes: s.foes, phase: s.phase, height });
    feel.update(real, { fov: controls.on ? 52 - zoom * 7 : 0, health: Math.max(0, p.hp / 100), live: controls.on });
  }

  return { shots, cameras: 3, update, onEvent };
}