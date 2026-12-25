// node tools/anim-test.mjs — checks the animation modules on a synthetic skeleton.
import * as THREE from 'three';
import { twoBone } from '../engine/ik.js';
import { Character } from '../engine/rig.js';
import { createGait } from '../engine/gait.js';
import { ragdoll, createDebris } from '../engine/ragdoll.js';
import { createCape } from '../engine/cloth.js';

let failed = 0;
const check = (ok, name, info = '') => { if (!ok) failed++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function humanoid() {
  const root = new THREE.Group(), world = {};
  const add = (name, parent, x, y, z) => {
    const b = new THREE.Bone(); b.name = name; world[name] = V(x, y, z);
    b.position.copy(world[name]).sub(world[parent] || V(0, 0, 0));
    (root.getObjectByName(parent) || root).add(b);
  };
  add('hips', '', 0, 1, 0); add('spine', 'hips', 0, 1.15, 0); add('chest', 'spine', 0, 1.35, 0);
  add('neck', 'chest', 0, 1.55, 0); add('head', 'neck', 0, 1.68, 0);
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    add('upperArm' + S, 'chest', 0.2 * s, 1.48, 0); add('foreArm' + S, 'upperArm' + S, 0.25 * s, 1.18, -0.02); add('hand' + S, 'foreArm' + S, 0.28 * s, 0.9, 0.02);
    add('thigh' + S, 'hips', 0.11 * s, 0.95, 0); add('shin' + S, 'thigh' + S, 0.12 * s, 0.52, 0.02); add('foot' + S, 'shin' + S, 0.13 * s, 0.08, 0);
  }
  return root;
}
const UPPER = ['spine', 'chest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR'];

// IK reaches its target and straightens when out of reach
{
  const c = new Character(humanoid());
  const b = c.bones, target = V(0.15, 0.35, 0.3);
  twoBone(b.thighL, b.shinL, b.footL, target, V(0.11, 0.6, 2));
  check(c.world('footL').distanceTo(target) < 1e-3, 'ik reaches target');
  check(c.world('shinL').z > 0.1, 'ik knee goes toward pole');
  twoBone(b.upperArmR, b.foreArmR, b.handR, V(-3, 1.48, 0), V(-1, 1, -2));
  check(c.world('handR').x < -0.7 && Math.abs(c.world('handR').y - 1.48) < 0.03, 'ik out of reach straightens');
}
// code-written clips, character axes, layers
{
  const c = new Character(humanoid(), [], { upper: UPPER });
  c.bake('still', 1, () => ({}));
  c.bake('kick', 1, () => ({ thighL: [-1.2, 0, 0], upperArmR: [-1.2, 0, 0], move: { hips: [0, -0.2, 0] } }));
  c.play('all', 'kick', { fade: 0 }); c.update(0.1);
  check(c.world('footL').z > 0.5, 'negative rx swings the leg forward', 'z=' + c.world('footL').z.toFixed(2));
  check(Math.abs(c.world('hips').y - 0.8) < 1e-3, 'position track moves the hips');
  c.stop('all');
  c.play('lower', 'still', { fade: 0 }); c.play('upper', 'kick', { fade: 0 }); c.update(0.1);
  check(c.world('footL').z < 0.1 && c.world('handR').z > 0.3, 'upper layer leaves legs alone');
  c.nudge('chest', 0, 1, 0); c.update(0); c.update(0);
  const z1 = c.world('handR').z; c.update(0);
  check(Math.abs(c.world('handR').z - z1) < 1e-6, 'procedural changes do not accumulate');
}
// six-legged gait
{
  const legs = [];
  for (let i = 0; i < 6; i++) legs.push({ home: [i % 2 ? 0.9 : -0.9, 0.8 - 0.8 * Math.floor(i / 2)], group: (i + Math.floor(i / 2)) % 2 });
  const g = createGait({ legs });
  const body = { x: 0, z: 0, yaw: 0, vx: 0, vz: 3 };
  let worst = 0, airborne = 0, mixed = 0;
  for (let k = 0; k < 600; k++) {
    body.z += body.vz / 60;
    const feet = g.update(1 / 60, body);
    feet.forEach((f, i) => { worst = Math.max(worst, Math.hypot(f.x - legs[i].home[0], f.z - body.z - legs[i].home[1])); });
    const up = new Set(feet.map((f, i) => (f.swing >= 0 && f.swing < 0.8 ? legs[i].group : null)).filter((x) => x !== null));
    if (up.size > 1) mixed++;
    airborne = Math.max(airborne, feet.filter((f) => f.swing >= 0).length);
  }
  check(worst < 1.3, 'gait keeps feet under the body', 'worst=' + worst.toFixed(2));
  check(airborne >= 2 && airborne <= 4, 'gait lifts legs in groups', 'max airborne=' + airborne);
  check(mixed === 0, 'groups never swing together');
}
// ragdoll falls, settles, keeps bone lengths and joint limits
{
  const c = new Character(humanoid());
  const len = () => c.world('thighL').distanceTo(c.world('shinL'));
  const l0 = len();
  const r = ragdoll(c, { velocity: V(0, 0, -2) });
  r.impulse(V(0, 1.4, 0.2), V(1, 1, -4));
  for (let k = 0; k < 600; k++) r.step(1 / 60);
  const p = r.p, low = Math.min(...Object.values(p).map((q) => q.x.y - q.r));
  check(p.head.x.y < 0.6 && p.hips.x.y < 0.5, 'ragdoll ends on the ground', 'head=' + p.head.x.y.toFixed(2));
  check(low > -0.02, 'ragdoll does not sink', 'low=' + low.toFixed(3));
  for (const [a, b, cc] of [['hpL', 'knL', 'ftL'], ['shR', 'elR', 'haR']]) {
    const full = p[a].x.distanceTo(p[b].x) + p[b].x.distanceTo(p[cc].x);
    check(p[a].x.distanceTo(p[cc].x) > full * 0.36, 'joint limit ' + b);
  }
  check(Math.abs(len() - l0) < 0.02, 'bones keep their length');
  check(c.world('head').distanceTo(p.head.x) < 0.25, 'model follows the particles', c.world('head').distanceTo(p.head.x).toFixed(2));
  check(r.sleeping, 'ragdoll goes to sleep');
}
// debris and cape
{
  const scene = new THREE.Scene(), node = new THREE.Object3D(); node.position.set(0, 2, 0); scene.add(node);
  const deb = createDebris(scene);
  deb.detach(node, V(1, 2, 0));
  for (let k = 0; k < 300; k++) deb.update(1 / 60);
  check(node.position.y >= 0.099 && node.position.y < 0.3 && node.position.x > 0.3, 'debris flies and lands');
  const cape = createCape();
  for (let k = 0; k < 300; k++) cape.update(1 / 60, V(0.25, 1.5, -0.15), V(-0.25, 1.5, -0.15), { back: V(0, 0, -1) });
  const bottom = cape.points[cape.points.length - 5];
  check(bottom.y > 0.4 && bottom.y < 0.65 && Number.isFinite(bottom.z), 'cape hangs at its length', 'y=' + bottom.y.toFixed(2));
}
console.log(failed ? failed + ' FAILED' : 'all passed');
process.exit(failed ? 1 : 0);
