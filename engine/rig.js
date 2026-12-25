// Animated characters: skinned GLB or plain node hierarchies, keyframe clips (from the file or written
// in code), crossfades, separate upper/lower body layers, and a hook for IK on top.
import * as THREE from 'three';
import { unpack } from './unpack.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// Lighter versions of a skinned mesh for distance: the same vertices and weights, fewer triangles.
const lighter = new WeakMap(); // full geometry -> [full, level 1, level 2, ...]

function simplified(source, ratio) {
  const p = source.attributes.position, positions = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) positions.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3);
  const index = Uint32Array.from(source.index.array);
  const [out] = MeshoptSimplifier.simplify(index, positions, 3, Math.floor(index.length * ratio / 3) * 3, 0.08);
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(source.attributes)) g.setAttribute(name, a);
  g.setIndex(new THREE.BufferAttribute(out, 1));
  g.boundingSphere = source.boundingSphere;
  return g;
}

/** `lods`: triangle fractions for farther levels, e.g. [0.4, 0.15]; pick one with character.detail(level). */
export async function loadCharacter(data, { material = null, lods = [] } = {}) {
  await MeshoptSimplifier.ready;
  const buffer = await unpack(data);
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  const parts = [];
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    if (o.isSkinnedMesh) {
      parts.push(o);
      o.geometry.computeBoundingSphere();
      if (lods.length && o.geometry.index) lighter.set(o.geometry, [o.geometry, ...lods.map((r) => simplified(o.geometry, r))]);
    }
    if (material) o.material = material(o.material, o) || o.material;
  });
  // Skinned bounds do not follow the pose, so give them room to move instead of never culling (every off-screen
  // character would otherwise be drawn twice). All parts get the WHOLE figure's sphere: a small part's own (a
  // topknot, a buckle) is left behind as soon as the head or hand moves, and the part blinks out.
  const whole = new THREE.Sphere().makeEmpty();
  for (const o of parts) { o.computeBoundingSphere(); whole.union(o.boundingSphere); }
  whole.radius *= 1.5;
  for (const o of parts) o.boundingSphere = whole.clone();
  return { scene: gltf.scene, clips: gltf.animations, spawn: (opts) => new Character(cloneSkinned(gltf.scene), gltf.animations, opts) };
}

const q = new THREE.Quaternion(), e = new THREE.Euler();

/**
 * One posed instance. Code-written poses use CHARACTER axes (x = the character's left, y = up, z = forward),
 * whatever the bones' own axes are: { thighL: [rx, ry, rz], ... } in radians, applied on top of the rest pose.
 * A negative rx swings a hanging limb forward.
 */
export class Character {
  constructor(object, clips = [], { upper = [] } = {}) {
    this.object = object;
    this.bones = {};
    this.rest = {};
    object.updateMatrixWorld(true);
    const inv = object.getWorldQuaternion(new THREE.Quaternion()).invert();
    object.traverse((o) => {
      if (o === object || o.isMesh) return;
      this.bones[o.name] = o;
      const parent = o.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv);
      this.rest[o.name] = { q: o.quaternion.clone(), p: o.position.clone(), parent };
    });
    this.names = Object.keys(this.bones);
    this.skins = [];
    object.traverse((o) => { if (o.isMesh && lighter.has(o.geometry)) this.skins.push([o, lighter.get(o.geometry)]); });
    this.level = 0;
    this.upper = new Set(upper);
    this.mixer = new THREE.AnimationMixer(object);
    this.clips = new Map();
    this.layers = {};
    this.saved = this.names.map((n) => this.bones[n].quaternion.clone());
    this.savedP = this.names.map((n) => this.bones[n].position.clone());
    for (const c of clips) this.add(c);
  }
  add(clip) { this.clips.set(clip.name, clip); return clip; }
  /** Level of detail: 0 is the full mesh, higher levels are the `lods` given to loadCharacter. */
  detail(level) {
    if (level === this.level) return;
    this.level = level;
    for (const [mesh, levels] of this.skins) mesh.geometry = levels[Math.min(level, levels.length - 1)];
  }

  /** Local quaternion for a character-space rotation of one bone. */
  local(name, rx = 0, ry = 0, rz = 0, out = new THREE.Quaternion()) {
    const r = this.rest[name];
    q.setFromEuler(e.set(rx, ry, rz, 'ZYX'));
    return out.copy(r.parent).invert().multiply(q).multiply(r.parent).multiply(r.q);
  }
  /**
   * Make a clip from a function of phase 0..1 returning a pose. `move` entries ([dx,dy,dz], metres in the
   * parent's frame at rest) go under pose.move[bone]. Every bone gets a track so crossfades are complete.
   */
  bake(name, duration, pose, { samples = 24 } = {}) {
    const times = [], frames = [];
    for (let i = 0; i <= samples; i++) { times.push(i / samples * duration); frames.push(pose(i === samples ? 0 : i / samples)); }
    const moved = new Set(frames.flatMap((f) => Object.keys(f.move || {})));
    const tracks = [];
    for (const bone of this.names) {
      if (!this.bones[bone].isBone && !frames.some((f) => f[bone])) continue;
      const values = [];
      for (const f of frames) this.local(bone, ...(f[bone] || [0, 0, 0])).toArray(values, values.length);
      tracks.push(new THREE.QuaternionKeyframeTrack(bone + '.quaternion', times, values));
      if (moved.has(bone)) {
        const r = this.rest[bone], inv = r.parent.clone().invert(), v = new THREE.Vector3(), p = [];
        for (const f of frames) v.set(...(f.move?.[bone] || [0, 0, 0])).applyQuaternion(inv).add(r.p).toArray(p, p.length);
        tracks.push(new THREE.VectorKeyframeTrack(bone + '.position', times, p));
      }
    }
    return this.add(new THREE.AnimationClip(name, duration, tracks));
  }
  masked(name, part) {
    const key = name + '/' + part;
    if (this.clips.has(key)) return this.clips.get(key);
    const src = this.clips.get(name);
    if (!src) throw new Error('no clip "' + name + '"');
    const keep = src.tracks.filter((t) => this.upper.has(t.name.slice(0, t.name.lastIndexOf('.'))) === (part === 'upper'));
    const c = new THREE.AnimationClip(key, src.duration, keep);
    this.clips.set(key, c);
    return c;
  }
  /**
   * Play a clip on a layer: 'all', 'lower' or 'upper' (lower+upper together make a whole body).
   * Calling it again with the same clip only updates the speed.
   */
  play(layer, name, { fade = 0.2, speed = 1, once = false, restart = false } = {}) {
    const cur = this.layers[layer];
    if (cur && cur.name === name && !restart) { cur.action.timeScale = speed; return cur.action; }
    const clip = layer === 'all' ? this.clips.get(name) : this.masked(name, layer);
    if (!clip) throw new Error('no clip "' + name + '"');
    const action = this.mixer.clipAction(clip);
    action.reset().setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = once;
    action.timeScale = speed;
    action.play();
    if (cur && cur.action !== action) { if (fade > 0) action.crossFadeFrom(cur.action, fade, false); else this.halt(cur.action); }
    this.layers[layer] = { name, action };
    return action;
  }
  halt(action) {
    this.restore(); action.stop(); this.keep(); // stopping writes the rest values back into the bones
  }
  stop(layer) { if (this.layers[layer]) { this.halt(this.layers[layer].action); delete this.layers[layer]; } }
  restore() { this.names.forEach((n, i) => { this.bones[n].quaternion.copy(this.saved[i]); this.bones[n].position.copy(this.savedP[i]); }); }
  keep() { this.names.forEach((n, i) => { this.saved[i].copy(this.bones[n].quaternion); this.savedP[i].copy(this.bones[n].position); }); }
  /** Advance the clips. Apply IK and other procedural changes AFTER this call. */
  update(dt) {
    // the mixer skips writes when its own value is unchanged, so undo last frame's procedural changes first
    this.restore();
    this.mixer.update(dt);
    this.keep();
    this.object.updateMatrixWorld(true);
  }
  /** Extra rotation in character axes on top of the current pose (spine twist, look-at, recoil). */
  nudge(name, rx = 0, ry = 0, rz = 0) {
    const b = this.bones[name], r = this.rest[name];
    q.setFromEuler(e.set(rx, ry, rz, 'ZYX'));
    b.quaternion.premultiply(r.parent.clone().invert().multiply(q).multiply(r.parent));
  }
  world(name, out = new THREE.Vector3()) { return this.bones[name].getWorldPosition(out); }
}
