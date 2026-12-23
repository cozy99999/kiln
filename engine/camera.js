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
  }
  setAuto(on) { this.auto = on; this.controls.enabled = true; this.onchange?.(on); }
  cut(i, t = 0) { this.i = i % this.shots.length; this.t = t; this.first = true; this.pinned = null; this.rigid = false; }
  /** Hold one exact viewpoint until the next cut (used for screenshots). */
  pin(view) { this.pinned = view; this.first = true; }
  update(dt, ctx) {
    if (!this.auto) { if (this.camera.view?.enabled) this.camera.clearViewOffset(); this.controls.update(); return; }
    this.t += dt;
    if (!this.pinned && this.t > this.hold) { this.t = 0; this.i = (this.i + 1) % this.cycle; }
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

export const orbit = ({ center = () => [0, 0, 0], radius, height, speed = 0.05, start = 0, fov }) => (t, ctx) => {
  const c = center(ctx), r = typeof radius === 'function' ? radius(ctx) : radius, h = typeof height === 'function' ? height(ctx) : height;
  const a = start + t * speed;
  return { pos: [c[0] + Math.cos(a) * r, c[1] + h, c[2] + Math.sin(a) * r], look: c, fov };
};
