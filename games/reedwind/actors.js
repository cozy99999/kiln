// The swordfighters: library walk/run/roll clips for the body, hand-keyed IK for the sword arms.
import * as THREE from 'three/webgpu';
import { loadCharacter } from '../../engine/rig.js';
import { twoBone } from '../../engine/ik.js';
import { rimLight } from '../../engine/rim.js';
import { grain } from '../../engine/grain.js';
import { height } from './world.js';
import { MOVES } from './sim.js';
import heroGlb from './assets/hero.glb';
import banditGlb from './assets/bandit.glb';
import bossGlb from './assets/boss.glb';
import katanaGlb from './assets/antique_katana_01.glb';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// sword poses in the fighter's own frame (x = its left, z = forward): [grip position, blade direction, chest turn, lean]
const P = (hand, dir, turn = 0, lean = 0) => ({ hand: V(...hand), dir: V(...dir).normalize(), turn, lean });
const GUARD = P([-0.04, 1.0, 0.36], [0.06, 0.6, 0.8]);
const RUN = P([-0.3, 0.92, 0.06], [-0.2, -0.45, -0.87], -0.1, 0.1);
const HIGH = P([-0.2, 1.72, 0.06], [-0.15, 0.55, -0.82], -0.3, -0.1);
const DOWN = P([0.06, 0.82, 0.45], [0.35, -0.55, 0.76], 0.3, 0.3);
const KEYS = {
  light1: [[0, GUARD], [0.3, P([-0.3, 1.55, 0.14], [-0.45, 0.8, -0.4], -0.45)], [0.44, P([-0.06, 1.25, 0.52], [-0.05, 0.25, 0.97], 0, 0.15)], [0.62, P([0.24, 0.86, 0.3], [0.8, -0.5, 0.3], 0.45, 0.2)], [1, GUARD]],
  light2: [[0, P([0.24, 0.86, 0.3], [0.8, -0.5, 0.3], 0.45, 0.2)], [0.24, P([0.2, 1.15, 0.24], [0.9, 0.1, -0.42], 0.55)], [0.42, P([0, 1.15, 0.54], [0.1, 0.02, 1], 0, 0.1)], [0.62, P([-0.36, 1.14, 0.24], [-0.97, 0, 0.1], -0.5)], [1, GUARD]],
  light3: [[0, GUARD], [0.3, P([-0.02, 1.76, 0.08], [0, 0.45, -0.9], 0, -0.18)], [0.44, P([0, 1.45, 0.46], [0, 0.5, 0.86], 0, 0.1)], [0.6, P([0, 0.8, 0.46], [0, -0.55, 0.83], 0, 0.45)], [0.8, P([0, 0.82, 0.44], [0, -0.55, 0.83], 0, 0.4)], [1, GUARD]],
  heavy: [[0, GUARD], [0.3, P([-0.32, 1.6, -0.08], [-0.25, 0.3, -0.92], -0.7, -0.05)], [0.47, P([-0.34, 1.62, -0.1], [-0.3, 0.25, -0.92], -0.75, -0.08)], [0.56, P([-0.02, 1.25, 0.56], [0.15, 0.05, 1], 0, 0.2)], [0.68, P([0.3, 0.78, 0.28], [0.85, -0.5, 0.05], 0.7, 0.35)], [0.86, P([0.3, 0.78, 0.28], [0.85, -0.5, 0.05], 0.65, 0.3)], [1, GUARD]],
  parry: [[0, GUARD], [0.18, P([-0.18, 1.32, 0.42], [0.88, 0.46, 0.08], 0.2, -0.05)], [0.7, P([-0.18, 1.32, 0.4], [0.88, 0.46, 0.08], 0.2, -0.05)], [1, GUARD]],
  windup: [[0, GUARD], [0.55, HIGH], [1, P([-0.22, 1.76, 0], [-0.2, 0.45, -0.87], -0.4, -0.14)]],
  strike: [[0, P([-0.22, 1.76, 0], [-0.2, 0.45, -0.87], -0.4, -0.14)], [0.1, P([-0.05, 1.3, 0.55], [0, 0.2, 0.98], 0, 0.2)], [0.22, DOWN], [0.6, DOWN], [1, GUARD]],
};

const out = { hand: V(0, 0, 0), dir: V(0, 0, 0), turn: 0, lean: 0 };
function sample(keys, k) {
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < k) i++;
  const [t0, a] = keys[i - 1], [t1, b] = keys[i];
  let f = Math.min(1, Math.max(0, (k - t0) / (t1 - t0)));
  f = f * f * (3 - 2 * f);
  out.hand.lerpVectors(a.hand, b.hand, f); out.dir.lerpVectors(a.dir, b.dir, f).normalize();
  out.turn = a.turn + (b.turn - a.turn) * f; out.lean = a.lean + (b.lean - a.lean) * f;
  return out;
}

const ROWS = 40, KEEP = 14; // drawn rows, remembered blade positions
const spline = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

export async function createActors(engine, sim) {
  const scene = engine.scene;
  const sources = {};
  for (const [k, glb] of [['hero', heroGlb], ['bandit', banditGlb], ['boss', bossGlb]]) {
    sources[k] = await loadCharacter(glb);
    grain(sources[k].scene);
    rimLight(sources[k].scene, { strength: 0.42, power: 3, fill: 0.12, sun: [0.3, 0.27, 0.92] });
  }
  const blade = (await loadCharacter(katanaGlb)).scene;
  rimLight(blade, { strength: 0.6, power: 2, sun: [0.3, 0.27, 0.92] });

  function fighter(kind) {
    const c = sources[kind].spawn();
    const root = new THREE.Group();
    root.add(c.object);
    if (kind === 'boss') root.scale.setScalar(1.12);
    scene.add(root);
    const sword = blade.clone();
    scene.add(sword);
    c.play('all', 'Sword_Idle', { fade: 0 });
    // the trail the edge leaves while cutting
    const trail = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicNodeMaterial({ color: '#fff1d8', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, vertexColors: true }));
    const n = ROWS;
    trail.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    trail.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    trail.geometry.setIndex([...Array(n - 1)].flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]));
    trail.frustumCulled = false;
    scene.add(trail);
    return { c, root, sword, trail, history: [], clip: 'Sword_Idle', yaw: null, pose: P([...GUARD.hand.toArray()], [...GUARD.dir.toArray()]), dead: false };
  }

  const hero = fighter('hero');
  const foes = new Map();

  const play = (f, clip, opts) => { if (f.clip !== clip) { f.clip = clip; f.c.play('all', clip, { fade: 0.18, ...opts }); } };
  const world = (f, v) => f.root.localToWorld(v);
  const tmp = V(0, 0, 0), grip = V(0, 0, 0), dir = V(0, 0, 0), pole = V(0, 0, 0), side = V(0, 0, 0), q = new THREE.Quaternion();

  // s: a sim fighter. Which sword pose, and which body clip.
  function animate(f, s, dt, isHero) {
    f.root.position.set(s.x, height(s.x, s.z), s.z);
    if (f.yaw === null) f.yaw = s.yaw;
    f.yaw += Math.atan2(Math.sin(s.yaw - f.yaw), Math.cos(s.yaw - f.yaw)) * Math.min(1, dt * 18);
    f.root.rotation.y = f.yaw;
    f.root.updateMatrixWorld(true);
    const speed = s.moving || 0;
    let want = GUARD, hold = false, arms = true, cutting = false, rate = 16;
    if (s.state === 'dead') { play(f, 'Death01', { once: true, fade: 0.1 }); arms = false; }
    else if (s.state === 'roll') { play(f, 'Roll', { once: true, fade: 0.06, speed: 1.6 }); arms = false; }
    else if (s.state === 'hit' || s.state === 'flinch' || s.state === 'stagger') { play(f, 'Hit_Chest', { once: true, fade: 0.06, speed: s.state === 'stagger' ? 0.6 : 1 }); want = s.state === 'stagger' ? P([-0.4, 1.05, 0.1], [-0.7, -0.4, 0.3], -0.35, -0.3) : GUARD; }
    else {
      if (Math.abs(speed) > 4.8) play(f, 'Sprint_Loop'); else if (Math.abs(speed) > 2) play(f, 'Jog_Fwd_Loop'); else if (Math.abs(speed) > 0.2) play(f, 'Walk_Loop'); else play(f, 'Sword_Idle', { fade: 0.25 });
      if (speed > 2.4) want = RUN;
      const m = isHero && MOVES[s.state === 'light' || s.state === 'heavy' || s.state === 'parry' ? s.move || s.state : ''];
      if (m) { want = sample(KEYS[s.move] || KEYS[s.state], s.t / m.dur); hold = true; cutting = s.state !== 'parry' && s.t > m.hit - 0.1 && s.t < m.hit + 0.12; }
      else if (s.state === 'windup') { want = sample(KEYS.windup, s.t / (s.wind * (s.heavy ? 1.53 : 0.93))); hold = true; rate = 14; }
      else if (s.state === 'recover') { want = sample(KEYS.strike, s.t / 0.9); hold = true; cutting = s.t < 0.22; rate = 40; }
    }
    f.c.update(dt);
    // ease toward the wanted pose so that changes of state never snap
    const k = Math.min(1, dt * (hold ? rate + 14 : 10)), p = f.pose;
    p.hand.lerp(want.hand, k); p.dir.lerp(want.dir, k).normalize();
    p.turn += (want.turn - p.turn) * k; p.lean += (want.lean - p.lean) * k;
    const b = f.c.bones;
    if (arms) {
      f.c.nudge('spine2', p.lean * 0.6, p.turn * 0.6); f.c.nudge('spine', p.lean * 0.4, p.turn * 0.4); f.c.nudge('head', 0, -p.turn * 0.6);
      f.root.updateMatrixWorld(true);
      grip.copy(p.hand); world(f, grip);
      dir.copy(p.dir).applyQuaternion(f.root.quaternion);
      world(f, pole.set(-0.7, 0.8, -0.25));
      twoBone(b.upperArmR, b.foreArmR, b.handR, grip, pole, 1);
      tmp.copy(grip).addScaledVector(dir, -0.17 * f.root.scale.x);
      world(f, pole.set(0.7, 0.8, -0.1));
      if (s.state !== 'stagger') twoBone(b.upperArmL, b.foreArmL, b.handL, tmp, pole, speed > 2.4 ? 0 : 1);
    }
    f.root.updateMatrixWorld(true);
    // the sword sits in the right fist
    b.handR.getWorldPosition(grip);
    (b.fingersR || b.handR).getWorldPosition(tmp);
    grip.lerp(tmp, 0.8);
    if (arms) dir.copy(p.dir).applyQuaternion(f.root.quaternion);
    else { b.foreArmR.getWorldPosition(side); dir.copy(tmp).sub(side).normalize().lerp(UP, s.state === 'dead' ? 0 : 0.3).normalize(); }
    f.sword.position.copy(grip).addScaledVector(dir, 0.07);
    if (s.state === 'dead' && s.t > 0.6) { dir.y = 0; dir.normalize(); f.sword.position.y = height(f.sword.position.x, f.sword.position.z) + 0.04; }
    // turn the flat of the blade so the edge leads away from the body
    f.sword.quaternion.setFromUnitVectors(UP, dir);
    f.sword.scale.setScalar(f.root.scale.x);
    // trail
    // only an edge that is really sweeping leaves a mark: a held or frozen blade draws nothing
    const tip = f.sword.position.clone().addScaledVector(dir, 0.68);
    const H = f.history, base = f.sword.position.clone().addScaledVector(dir, 0.22);
    const quick = f.tip && dt > 0 && tip.distanceTo(f.tip) > 4 * dt;
    f.tip = tip;
    // sampled by game time, so slow motion keeps the ribbon as long as at full speed
    f.since = (f.since || 0) + dt;
    if (cutting && quick) {
      if (!H.length || f.since >= 0.012) { H.unshift([base, tip]); f.since = 0; } else H[0] = [base, tip];
      if (H.length > KEEP) H.length = KEEP;
    } else if (f.since >= 0.012) { H.pop(); H.pop(); f.since = 0; }
    const pos = f.trail.geometry.attributes.position, col = f.trail.geometry.attributes.color;
    if (H.length > 1) for (let i = 0; i < ROWS; i++) {
      const u = i / (ROWS - 1) * (H.length - 1), k = Math.min(H.length - 2, Math.floor(u)), r = u - k;
      const w = [H[Math.max(0, k - 1)], H[k], H[k + 1], H[Math.min(H.length - 1, k + 2)]];
      for (let e = 0; e < 2; e++) pos.setXYZ(i * 2 + e, spline(w[0][e].x, w[1][e].x, w[2][e].x, w[3][e].x, r), spline(w[0][e].y, w[1][e].y, w[2][e].y, w[3][e].y, r), spline(w[0][e].z, w[1][e].z, w[2][e].z, w[3][e].z, r));
      const fade = (1 - i / (ROWS - 1)) ** 1.6;
      col.setXYZ(i * 2, 0, 0, 0); col.setXYZ(i * 2 + 1, fade * 1.6, fade * 1.5, fade * 1.3); // above 1: the edge blooms
    }
    pos.needsUpdate = col.needsUpdate = true;
    f.trail.visible = H.length > 3; // one eased pose step would draw a flat slab
  }

  return {
    hero,
    foes,
    update(dt) {
      const now = sim.state();
      animate(hero, now.player, dt, true);
      for (const s of now.foes) {
        let f = foes.get(s.id);
        if (!f) foes.set(s.id, f = fighter(s.kind === 'boss' ? 'boss' : 'bandit'));
        const far = Math.hypot(s.x - engine.camera.position.x, s.z - engine.camera.position.z) > 75;
        f.root.visible = f.sword.visible = !far;
        if (!far) animate(f, s, dt, false);
      }
    },
  };
}