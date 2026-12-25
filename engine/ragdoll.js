// Verlet ragdoll with joint limits for a humanoid rig, plus tumbling debris for blown-off parts.
// Bone names: hips chest neck head, upperArmL/R foreArmL/R handL/R, thighL/R shinL/R footL/R.
import * as THREE from 'three';
import { aim, rotateWorld } from './ik.js';

export const POINTS = {
  hips: 'hips', chest: 'chest', head: 'head', shL: 'upperArmL', shR: 'upperArmR', elL: 'foreArmL', elR: 'foreArmR',
  haL: 'handL', haR: 'handR', hpL: 'thighL', hpR: 'thighR', knL: 'shinL', knR: 'shinR', ftL: 'footL', ftR: 'footR',
};
const RADIUS = { hips: 0.16, chest: 0.19, head: 0.14, shL: 0.1, shR: 0.1, elL: 0.07, elR: 0.07, haL: 0.05, haR: 0.05, hpL: 0.11, hpR: 0.11, knL: 0.08, knR: 0.08, ftL: 0.07, ftR: 0.07 };
const TORSO = ['hips', 'chest', 'shL', 'shR', 'hpL', 'hpR'];

const V = () => new THREE.Vector3();
const d = V(), l = V(), up = V(), fwd = V(), m = V(), ax = V();

/** Pure physics on a dict of starting positions; usable without any model. */
export function createRagdollBody(start, { velocity = V(), ground = () => 0, gravity = 9.81 } = {}) {
  const p = {};
  for (const k in POINTS) p[k] = { x: start[k].clone(), o: start[k].clone().addScaledVector(velocity, -1 / 60), r: RADIUS[k] };
  const links = [];
  const dist = (a, b) => start[a].distanceTo(start[b]);
  const link = (a, b, min, max = min) => links.push({ a: p[a], b: p[b], min, max });
  for (let i = 0; i < TORSO.length; i++) for (let j = i + 1; j < TORSO.length; j++) link(TORSO[i], TORSO[j], dist(TORSO[i], TORSO[j]));
  link('chest', 'head', dist('chest', 'head'));
  for (const s of ['shL', 'shR']) link(s, 'head', dist(s, 'head') * 0.85, dist(s, 'head') * 1.12);
  link('hips', 'head', dist('hips', 'head') * 0.9, dist('hips', 'head') * 1.02); // neck and back bend only so far
  for (const S of ['L', 'R']) for (const [a, b, c] of [['sh', 'el', 'ha'], ['hp', 'kn', 'ft']]) {
    const l1 = dist(a + S, b + S), l2 = dist(b + S, c + S);
    link(a + S, b + S, l1); link(b + S, c + S, l2);
    link(a + S, c + S, (l1 + l2) * 0.4, l1 + l2); // elbows and knees cannot fold flat
  }
  link('knL', 'knR', 0.18, 1.1); link('ftL', 'ftR', 0.16, 1.4);
  link('chest', 'knL', dist('chest', 'knL') * 0.45, 9); link('chest', 'knR', dist('chest', 'knR') * 0.45, 9);

  /** Keep the middle joint on its natural side of the limb (knees forward, elbows back). */
  function hinge(a, b, c, sign, slack) {
    ax.subVectors(c.x, a.x); const len2 = ax.lengthSq() || 1e-6;
    m.subVectors(b.x, a.x); m.addScaledVector(ax, -m.dot(ax) / len2);
    const s = m.dot(fwd) * sign + slack;
    if (s >= 0) return;
    d.copy(fwd).multiplyScalar(-s * sign * 0.5);
    b.x.add(d); a.x.addScaledVector(d, -0.5); c.x.addScaledVector(d, -0.5);
  }

  let calm = 0;
  const body = {
    p, sleeping: false,
    impulse(at, v, radius = 0.6) {
      for (const k in p) {
        const f = 1 - p[k].x.distanceTo(at) / radius;
        if (f > 0) p[k].o.addScaledVector(v, -f / 60);
      }
      body.sleeping = false; calm = 0;
    },
    step(dt) {
      if (body.sleeping) return;
      const h = Math.min(dt, 1 / 30) / 2;
      for (let sub = 0; sub < 2; sub++) {
        for (const k in p) {
          const q = p[k];
          d.subVectors(q.x, q.o).multiplyScalar(0.995);
          q.o.copy(q.x); q.x.add(d); q.x.y -= gravity * h * h;
        }
        for (let it = 0; it < 8; it++) {
          for (const c of links) {
            d.subVectors(c.b.x, c.a.x);
            const n = d.length() || 1e-6, want = Math.min(c.max, Math.max(c.min, n));
            if (want === n) continue;
            d.multiplyScalar((n - want) / n * 0.5);
            c.a.x.add(d); c.b.x.sub(d);
          }
          l.subVectors(p.shL.x, p.shR.x).normalize(); up.subVectors(p.chest.x, p.hips.x).normalize();
          fwd.crossVectors(l, up).normalize();
          hinge(p.hpL, p.knL, p.ftL, 1, 0.01); hinge(p.hpR, p.knR, p.ftR, 1, 0.01);
          hinge(p.shL, p.elL, p.haL, -1, 0.06); hinge(p.shR, p.elR, p.haR, -1, 0.06);
          for (const k in p) {
            const q = p[k], floor = ground(q.x.x, q.x.z) + q.r;
            if (q.x.y >= floor) continue;
            q.x.y = floor;
            q.o.x += (q.x.x - q.o.x) * 0.12; q.o.z += (q.x.z - q.o.z) * 0.12;
          }
        }
      }
      let moving = 0;
      for (const k in p) moving = Math.max(moving, p[k].x.distanceToSquared(p[k].o));
      calm = moving < 4e-6 ? calm + dt : 0;
      if (calm > 0.8) body.sleeping = true;
    },
  };
  return body;
}

function frame(p, out) {
  const x = V().subVectors(p.shL, p.shR).add(V().subVectors(p.hpL, p.hpR)).normalize();
  const y = V().subVectors(p.chest, p.hips); y.addScaledVector(x, -x.dot(y)).normalize();
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y)));
}

/** Take over a posed Character (stop calling its update()); call step(dt) each frame. */
export function ragdoll(character, opts) {
  const b = character.bones;
  character.object.updateMatrixWorld(true);
  const start = {};
  for (const k in POINTS) start[k] = b[POINTS[k]].getWorldPosition(V());
  const body = createRagdollBody(start, opts);
  const q0 = frame(start, new THREE.Quaternion()).invert();
  const hq0 = b.hips.getWorldQuaternion(new THREE.Quaternion());
  const now = {}, q = new THREE.Quaternion(), hq = new THREE.Quaternion(), t = V();
  for (const k in POINTS) now[k] = body.p[k].x;
  const step = body.step;
  body.step = (dt) => {
    if (body.sleeping) return;
    step(dt);
    frame(now, q).multiply(q0); // rotation of the torso since death
    const parent = b.hips.parent;
    parent.updateWorldMatrix(true, false);
    b.hips.position.copy(parent.worldToLocal(t.copy(now.hips)));
    rotateWorld(b.hips, q.clone().multiply(hq0).multiply(b.hips.getWorldQuaternion(hq).invert()));
    const to = (bone, child, from, target) => aim(bone, child, V().subVectors(target, from));
    to(b.neck || b.chest, b.head, now.chest, now.head);
    for (const S of ['L', 'R']) {
      to(b['upperArm' + S], b['foreArm' + S], now['sh' + S], now['el' + S]);
      to(b['foreArm' + S], b['hand' + S], now['el' + S], now['ha' + S]);
      to(b['thigh' + S], b['shin' + S], now['hp' + S], now['kn' + S]);
      to(b['shin' + S], b['foot' + S], now['kn' + S], now['ft' + S]);
    }
  };
  return body;
}

/** Blown-off pieces: detach nodes into the scene and let them tumble. */
export function createDebris(scene, { ground = () => 0, max = 60, life = 14 } = {}) {
  const items = [];
  return {
    items,
    detach(node, velocity, spin = V().set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(18), radius = 0.1) {
      node.updateWorldMatrix(true, true);
      scene.attach(node);
      items.push({ node, v: velocity.clone(), w: spin, radius, age: 0 });
      if (items.length > max) scene.remove(items.shift().node);
    },
    update(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i], n = it.node;
        it.age += dt;
        if (it.age > life) { scene.remove(n); items.splice(i, 1); continue; }
        it.v.y -= 9.81 * dt;
        n.position.addScaledVector(it.v, dt);
        const speed = it.w.length();
        if (speed > 1e-3) n.rotateOnWorldAxis(ax.copy(it.w).divideScalar(speed), speed * dt);
        const floor = ground(n.position.x, n.position.z) + it.radius;
        if (n.position.y < floor) {
          n.position.y = floor;
          it.v.y = Math.abs(it.v.y) * 0.3; it.v.x *= 0.7; it.v.z *= 0.7; it.w.multiplyScalar(0.6);
        }
      }
    },
  };
}
