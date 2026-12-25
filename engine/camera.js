// Director camera: cinematic shots by itself; drag/scroll hands control to the viewer.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const goal = new THREE.Vector3(), look = new THREE.Vector3();

export class Director {
  /**
   * shots: array of (t, ctx) => ({pos:[x,y,z], look:[x,y,z], fov?, shift?}); each runs for `hold` seconds.
   * cycle: only the first `cycle` shots take turns by themselves; the rest (close-ups for screenshots) show only when cut to.
   * shift [x, y] slides the picture (fractions of screen height) so the horizon can sit off-centre.
   */
  constructor(camera, dom, shots, { hold = 16, cycle = shots.length } = {}) {
    this.camera = camera; this.shots = shots; this.hold = hold; this.cycle = cycle;
    this.rigid = false; // screenshots: follow the shot exactly, no easing
    this.i = 0; this.t = 0; this.auto = true;
    this.look = new THREE.Vector3();
    this.controls = new OrbitControls(camera, dom);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = 1.45;
    this.controls.maxDistance = 450;
    this.controls.addEventListener('start', () => this.setAuto(false));
    this.first = true;
    this.pinned = null;
    this.held = false; // play(): one shot follows the player
  }
  setAuto(on) { this.auto = on; this.controls.enabled = true; this.onchange?.(on); }
  cut(i, t = 0) { this.i = i % this.shots.length; this.t = t; this.first = true; this.pinned = null; this.rigid = false; this.held = false; }
  /** Hand the camera to the player: stay on this shot for good, and stop the mouse from orbiting. Call it when control is taken. */
  play(i = 0) { this.setAuto(true); this.cut(i); this.held = true; this.controls.enabled = false; }
  /** `cycle` may be a count (the first n shots) or a list of shot indexes in the order they should play. */
  next() {
    if (!Array.isArray(this.cycle)) return (this.i + 1) % this.cycle;
    return this.cycle[(this.cycle.indexOf(this.i) + 1) % this.cycle.length];
  }
  /** Hold one exact viewpoint until the next cut (used for screenshots). */
  pin(view) { this.pinned = view; this.first = true; }
  update(dt, ctx) {
    if (!this.auto) { if (this.camera.view?.enabled) this.camera.clearViewOffset(); this.controls.update(); return; }
    this.t += dt;
    if (!this.pinned && !this.held && this.t > this.hold) { this.t = 0; this.i = this.next(); }
    const s = this.pinned || this.shots[this.i](this.t, ctx);
    // a shot may return snap: true to follow rigidly (chase and cockpit cameras)
    const k = this.first || this.rigid || s.snap ? 1 : 1 - Math.exp(-dt * 1.6);
    this.camera.position.lerp(goal.set(...s.pos), k);
    this.look.lerp(look.set(...s.look), k);
    this.camera.lookAt(this.look);
    this.controls.target.copy(this.look);
    const fov = s.fov || 45;
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov += (fov - this.camera.fov) * k; this.camera.updateProjectionMatrix(); }
    if (s.shift) {
      const w = innerWidth, h = innerHeight;
      this.camera.setViewOffset(w, h, -s.shift[0] * h, -s.shift[1] * h, w, h);
    } else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    this.first = false;
  }
}

/**
 * How far (0..1) along the ground line from the subject (ax, az) to the camera (bx, bz) the view stays clear of
 * occluders, a list of [x, z, radius] circles (banners, curtains, posts, trunks). 1 = nothing in the way.
 * A chase camera pulls in with eye.lerpVectors(aim, eye, Math.max(0.35, k)); a side camera picks the clearer side.
 */
export function sightline(occluders, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, len = dx * dx + dz * dz || 1;
  let best = 1;
  for (const [x, z, r] of occluders) {
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len));
    if (Math.hypot(ax + dx * k - x, az + dz * k - z) < r) best = Math.min(best, Math.max(0, k - r / Math.sqrt(len)));
  }
  return best;
}

export const orbit = ({ center = () => [0, 0, 0], radius, height, speed = 0.05, start = 0, fov }) => (t, ctx) => {
  const c = center(ctx), r = typeof radius === 'function' ? radius(ctx) : radius, h = typeof height === 'function' ? height(ctx) : height;
  const a = start + t * speed;
  return { pos: [c[0] + Math.cos(a) * r, c[1] + h, c[2] + Math.sin(a) * r], look: c, fov };
};

/**
 * Where the fight is: an eased direction from a subject to the thickest group of foes near it, so an action camera can
 * keep both in frame without twitching each time one foe dies. Call update(dt, subject, foes) once a frame; read
 * x, z (unit direction), d (distance to the group) and n (foes counted).
 */
export function createFront({ reach = 45, ease = 1.6 } = {}) {
  const front = { x: 0, z: 1, d: reach / 2, n: 0, fresh: true };
  front.update = (dt, subject, foes) => {
    let x = 0, z = 0, sum = 0, d = 0, n = 0;
    for (const f of foes) {
      if (f.dead) continue;
      const dx = f.x - subject.x, dz = f.z - subject.z, l = Math.hypot(dx, dz);
      if (l > reach || l < 2.5) continue; // one at the feet says nothing about where the pack is
      const w = 1 / (3 + l); // near ones matter most
      x += dx / l * w; z += dz / l * w; d += l * w; sum += w; n++;
    }
    front.n = n;
    const l = Math.hypot(x, z);
    if (!n || l < 1e-4) return front;
    const k = front.fresh ? 1 : 1 - Math.exp(-dt * ease); front.fresh = false;
    const a0 = Math.atan2(front.x, front.z), a1 = Math.atan2(x, z), a = a0 + Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)) * k;
    front.x = Math.sin(a); front.z = Math.cos(a); front.d += (d / sum - front.d) * k;
    return front;
  };
  return front;
}