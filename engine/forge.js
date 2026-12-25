// Forge: procedural assets from code. Parts are merged into ONE geometry with per-vertex
// colour + "glow" (lit at night) + uv + texture layer, so every asset draws with one shared material and instances cheaply.
import * as THREE from 'three';
import { attribute, float, normalMap, normalGeometry, positionGeometry, positionWorld, normalWorldGeometry, select, texture, transformNormalToView, uniform, uv, varying, vec2, vec3, floor, atan, mix, mx_noise_float, cameraPosition, dot, fract, smoothstep, step } from 'three/tsl';
import { arrays, material } from './materials.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const tmpColor = new THREE.Color(), tmpScale = new THREE.Vector3();
const white = new THREE.Color(1, 1, 1);

// Project UVs along each triangle's main axis, so textures keep a true world size on any shape.
function boxUv(g, [tu, tv]) {
  const p = g.attributes.position, out = new Float32Array(p.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(t.subVectors(a, b));
    const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z);
    [a, b, c].forEach((v, k) => {
      const [u, w] = y >= x && y >= z ? [v.x, -Math.sign(n.y) * v.z] : x >= z ? [-Math.sign(n.x) * v.z, v.y] : [Math.sign(n.z) * v.x, v.y];
      out[(i + k) * 2] = u / tu;
      out[(i + k) * 2 + 1] = w / tv;
    });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
}

export class Forge {
  /** skin: { '#colour': 'material' } textures every part of that colour, so a palette is enough to texture a whole model. */
  constructor(skin = {}) { this.parts = []; this.skin = skin; }

  /**
   * Add any BufferGeometry. opts: at:[x,y,z], rot:[x,y,z], scale:[x,y,z], glow:0..1,
   * mat: a material name from game.json (textured; null = plain, overriding the skin), tile: world units per texture repeat,
   * keepUv: use the geometry's own UVs instead of box projection,
   * keepColor: keep the geometry's own vertex colours (color is ignored).
   * gloss: 0..1 turns an untextured part into reflective glass (mirrors the sky).
   * With mat, color may be null (the texture's own colour) or the average colour you want.
   */
  add(geometry, color, opts = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const own = opts.keepUv && g.attributes.uv;
    const tinted = opts.keepColor ? g.attributes.color : null;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(own && k === 'uv')) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(opts.at || [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(opts.rot || [0, 0, 0]), opts.order || 'XYZ')),
      new THREE.Vector3(...(typeof opts.scale === 'number' ? [opts.scale, opts.scale, opts.scale] : opts.scale || [1, 1, 1])));
    g.computeBoundingBox();
    const size = g.boundingBox.getSize(new THREE.Vector3()).multiply(tmpScale.setFromMatrixScale(m)).toArray().sort((a, b) => b - a);
    g.userData = { size, tier: opts.tier };   // engine/chunks.js sorts parts by it
    g.applyMatrix4(m);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3), glow = new Float32Array(n).fill(opts.glow || 0);
    const name = opts.mat !== undefined ? opts.mat : opts.glow ? null : this.skin[color];
    const mat = name ? material(name) : null;
    if (color == null) tmpColor.copy(mat ? mat.mean : white); else tmpColor.set(color);
    for (let i = 0; i < n; i++) tmpColor.toArray(col, i * 3);
    g.setAttribute('color', tinted || new THREE.BufferAttribute(col, 3));
    g.setAttribute('glow', new THREE.BufferAttribute(glow, 1));
    // texture layer and gloss share one attribute: WebGPU allows only 8 vertex buffers
    const surf = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { surf[i * 2] = mat ? mat.layer : 0; surf[i * 2 + 1] = opts.gloss || 0; }
    g.setAttribute('layer', new THREE.BufferAttribute(surf, 2));
    if (!own) boxUv(g, mat ? (opts.tile ? [opts.tile, opts.tile] : mat.tile) : [1, 1]);
    this.parts.push(g);
    return this;
  }

  // All primitives sit ON their 'at' point (at = centre of the base).
  box(w, h, d, color, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), color, lift(o, h / 2)); }
  rbox(w, h, d, color, o = {}) { return this.add(new RoundedBoxGeometry(w, h, d, 2, o.r ?? Math.min(w, h, d) * 0.12), color, lift(o, h / 2)); }
  cyl(rt, rb, h, color, o = {}) { return this.add(new THREE.CylinderGeometry(rt, rb, h, o.seg || 12), color, lift(o, h / 2)); }
  cone(r, h, color, o = {}) { return this.add(new THREE.ConeGeometry(r, h, o.seg || 12), color, lift(o, h / 2)); }
  ball(r, color, o = {}) { return this.add(new THREE.IcosahedronGeometry(r, o.detail ?? 1), color, lift(o, r)); }

  /** Gabled roof: ridge runs along x. */
  gable(w, h, d, color, o = {}) {
    const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
    g.translate(0, 0, -w / 2).rotateY(Math.PI / 2);
    return this.add(g, color, o);
  }

  /** Window grid on all four faces of a w×d block. */
  windows(w, d, { y0 = 0.5, floors, floorH = 1, cols = 3, colsZ = cols, ww = 0.3, wh = 0.5, glass = '#8fb7c9', lit = 0.45, rand = Math.random }) {
    const faces = [[0, d / 2, w, cols], [Math.PI, d / 2, w, cols], [Math.PI / 2, w / 2, d, colsZ], [-Math.PI / 2, w / 2, d, colsZ]];
    const pane = new THREE.PlaneGeometry(ww, wh);
    for (const [a, off, span, n] of faces)
      for (let f = 0; f < floors; f++)
        for (let c = 0; c < n; c++) {
          const u = (c + 0.5) / n * span - span / 2;
          const x = Math.cos(a) * u + Math.sin(a) * (off + 0.012);
          const z = -Math.sin(a) * u + Math.cos(a) * (off + 0.012);
          this.add(pane, glass, { at: [x, y0 + f * floorH + wh / 2, z], rot: [0, a, 0], glow: rand() < lit ? 0.55 + rand() * 0.45 : 0 });
        }
    return this;
  }

  build() {
    const g = mergeGeometries(this.parts, false);
    g.computeBoundingSphere();
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }
}
const lift = (o, dy) => ({ ...o, at: [o.at?.[0] || 0, (o.at?.[1] || 0) + dy, o.at?.[2] || 0] });

/** Shared uniform: night (0 day .. 1 night) lights every glowing vertex. */
export const night = uniform(0);

/** The one material for forge geometry. Call after the engine has loaded materials (i.e. inside createView). */
export function forgeMaterial({ roughness = 0.82, metalness = 0.02, flatShading = false, side = THREE.FrontSide, weather = 0, ground = 0, reflect = 0, objectSpace = false, chips = 0, scorch = 0, rooms = false } = {}) {
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, flatShading, side });
  const surf = varying(attribute('layer', 'vec2')), layer = surf.x, gloss = surf.y, index = layer.add(0.5).toInt(), flat = layer.lessThan(0.5);
  const sample = (key) => texture(arrays[key], uv()).depth(index);
  const orm = sample('orm');
  m.colorNode = vec3(sample('albedo').rgb.mul(2));   // vertex colour multiplies this
  // Where the wear is painted: world space for buildings, the mesh's own space for things that move (or it slides over them).
  const p = objectSpace ? positionGeometry : positionWorld, facing = objectSpace ? normalGeometry : normalWorldGeometry;
  // weather: soot blotches, rain streaks, speckle and a dirty band above `ground`.
  if (weather > 0) {
    const blotch = mx_noise_float(p.mul(1.1)).max(0).mul(0.55);
    const streak = mx_noise_float(vec3(p.x.mul(6.5), p.y.mul(0.45), p.z.mul(6.5))).max(0).mul(0.6).mul(facing.y.abs().oneMinus());
    const base = p.y.sub(ground).div(0.9).oneMinus().clamp(0, 1).mul(0.35);
    const speck = mx_noise_float(p.mul(14)).mul(0.16);
    const dirt = blotch.add(streak).add(base).mul(weather).clamp(0, 0.7);
    m.colorNode = m.colorNode.mul(mix(vec3(1), vec3(0.42, 0.38, 0.33), dirt)).mul(speck.mul(weather).add(1));
  }
  let rough = select(flat, mix(float(roughness), float(0.07), gloss), orm.g);
  let metal = select(flat, mix(float(metalness), float(0.75), gloss), orm.b);
  // chips: paint knocked off down to bare metal, in patches with ragged rims.
  if (chips > 0) {
    const n = mx_noise_float(p.mul(4.3)).add(mx_noise_float(p.mul(19)).mul(0.45));
    const at = 0.78 - chips * 0.35;
    const chip = smoothstep(at, at + 0.04, n).mul(varying(attribute('glow', 'float')).step(0.01).oneMinus());
    const tone = varying(attribute('color', 'vec3')).max(0.015);   // vertex colour still multiplies, so divide it out
    m.colorNode = mix(m.colorNode, vec3(0.3, 0.28, 0.26).div(tone), chip);
    rough = mix(rough, float(0.38), chip);
    metal = mix(metal, float(0.85), chip);
  }
  // scorch: burnt black from the mesh's base up to this height, with an uneven edge.
  if (scorch > 0) {
    const lick = mx_noise_float(vec3(p.x.mul(5), p.y.mul(1.2), p.z.mul(5))).mul(0.55);
    const burn = p.y.div(scorch).add(lick).oneMinus().clamp(0, 1).pow(0.7);
    m.colorNode = m.colorNode.mul(mix(vec3(1), vec3(0.1, 0.085, 0.075), burn));
    rough = mix(rough, float(0.9), burn);
    metal = metal.mul(burn.oneMinus());
  }
  m.roughnessNode = rough;
  m.metalnessNode = metal;
  m.aoNode = orm.r;
  if (!flatShading) m.normalNode = normalMap(sample('normal'));
  // `rooms`: for windows seen from the street. Lamps in a saturated colour shine in it. Panes get a room: its lamp colour comes from the pane's own glow value, and furniture and curtains break it up.
  const glow = varying(attribute('glow', 'float'));
  m.emissiveNode = vec3(1.0, 0.66, 0.28).mul(glow).mul(night).mul(2.2);
  if (rooms) {
    const own = varying(attribute('color', 'vec3'));
    const lamp = fract(glow.mul(37.3).add(0.21));
    const room = mix(mix(vec3(1.0, 0.47, 0.17), vec3(1.0, 0.72, 0.44), smoothstep(0.15, 0.7, lamp)), vec3(0.62, 0.82, 1.0), step(0.84, lamp));
    // curtains hang: broad drawn or open stretches along the wall, fine upright folds, brighter toward the ceiling lamp
    const along = positionWorld.x.mul(normalWorldGeometry.z).sub(positionWorld.z.mul(normalWorldGeometry.x)), up = positionWorld.y;
    const drawn = smoothstep(-0.1, 0.12, mx_noise_float(vec3(along.mul(1.5), up.mul(0.12), glow.mul(91))));
    const folds = mx_noise_float(vec3(along.mul(16), up.mul(0.35), glow.mul(17))).mul(0.3).add(0.85);
    const inside = mx_noise_float(vec3(along.mul(1.1), up.mul(1.6), glow.mul(53))).mul(0.6).add(0.55).clamp(0.12, 1.1);
    const clutter = mix(inside, folds, drawn);
    const chroma = own.r.max(own.g).max(own.b).sub(own.r.min(own.g).min(own.b));
    m.emissiveNode = mix(room.mul(clutter), own.mul(1.6), smoothstep(0.3, 0.55, chroma)).mul(glow).mul(night).mul(1.9);
  }
  // reflect: very glossy flat faces (glass) mirror an imagined skyline and sky, so no two windows look alike. Static meshes only.
  if (reflect > 0) {
    const n = normalWorldGeometry, v = cameraPosition.sub(positionWorld).normalize();
    const r = v.negate().add(n.mul(dot(n, v).mul(2))).normalize();
    const height = mx_noise_float(vec3(floor(atan(r.z, r.x).mul(13)).mul(0.73), 0.5, 0.5)).mul(0.3).add(0.2);
    const pane = mx_noise_float(positionWorld.mul(2.3)).mul(0.5).add(1);
    const sky = mix(vec3(0.55, 0.65, 0.76), vec3(0.16, 0.3, 0.55), r.y.clamp(0, 1));
    const block = vec3(0.1, 0.085, 0.07).mul(mx_noise_float(positionWorld.mul(0.8).add(r.mul(9))).add(1));
    const mirror = mix(block, sky, smoothstep(height.sub(0.03), height.add(0.03), r.y));
    const fresnel = dot(n, v).clamp(0, 1).oneMinus().pow(3).mul(0.6).add(0.22);
    const shine = select(flat, gloss.sub(0.4).mul(8).clamp(0, 1), float(0));
    m.emissiveNode = m.emissiveNode.add(mirror.mul(pane).mul(fresnel).mul(shine).mul(night.oneMinus()).mul(reflect));
  }
  return m;
}

/** For terrain and other big surfaces: the texture is laid flat in world space, vertex colours (if any) tint it. */
export function groundMaterial(name, { color = null, tile, vertexColors = false, roughness, flatShading = false, bump = 1, triplanar = false, drift = null, macro = 0, wet = null } = {}) {
  const set = material(name);
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors, flatShading });
  const tint = uniform(new THREE.Color(1, 1, 1));
  if (color != null) tint.value.set(color); else if (!vertexColors) tint.value.copy(set.mean);
  const size = vec2(...(tile ? [tile, tile] : set.tile));
  const at = vec2(positionWorld.x, positionWorld.z.negate()).div(size);
  const sample = (key) => texture(arrays[key], at).depth(set.layer);
  // triplanar: steep faces get the texture from the side, so crater walls and cliffs are not stretched into stripes.
  const sides = [vec2(positionWorld.z, positionWorld.y).div(size), vec2(positionWorld.x, positionWorld.y).div(size)];
  const w0 = normalWorldGeometry.abs().pow(vec3(6));
  const w = w0.div(w0.x.add(w0.y).add(w0.z));
  const side = (key, i) => texture(arrays[key], sides[i]).depth(set.layer);
  const blend = (key) => triplanar ? sample(key).mul(w.y).add(side(key, 0).mul(w.x)).add(side(key, 1).mul(w.z)) : sample(key);
  let orm = blend('orm'), albedo = blend('albedo').rgb;
  // drift: a second material (sand, gravel, moss) lying in patches and filling the low parts of the first one, which
  // is what stops a large surface reading as one repeated tile. { name, tile, size: patch metres, cover 0..1, edge }
  let lie = null, over = null;
  if (drift) {
    over = material(drift.name);
    const uvd = vec2(positionWorld.x, positionWorld.z.negate()).div(vec2(drift.tile ?? over.tile[0], drift.tile ?? over.tile[1]));
    const read = (key) => texture(arrays[key], uvd).depth(over.layer);
    const field = positionWorld.xz.div(drift.size ?? 11);
    const patch = mx_noise_float(vec3(field.x, 0.37, field.y)).add(mx_noise_float(vec3(field.x.mul(3.1), 4.2, field.y.mul(3.1))).mul(0.45));
    const hollow = float(1).sub(orm.r).add(float(0.5).sub(albedo.g).max(0));
    const amount = patch.mul(0.5).add(hollow.mul(0.45)).add((drift.cover ?? 0.45) - 0.5);
    lie = smoothstep(-(drift.edge ?? 0.12), drift.edge ?? 0.12, amount).mul(normalWorldGeometry.y.abs().pow(4));
    albedo = mix(albedo, read('albedo').rgb.mul(drift.shade ?? 1), lie);
    orm = mix(orm, read('orm'), lie);
    over.tilt = read('normal').xyz.mul(2).sub(1);
  }
  // macro: broad light and dark, far bigger than the tile, so repetition cannot be picked out at a distance.
  if (macro) {
    const f = positionWorld.xz.div(23);
    albedo = albedo.mul(float(1).add(mx_noise_float(vec3(f.x, 1.9, f.y)).add(mx_noise_float(vec3(f.x.mul(4.3), 7.7, f.y.mul(4.3))).mul(0.5)).mul(macro)));
  }
  // wet: rain-soaked ground. { puddles 0..1, size: metres, damp: roughness between the puddles }. runGame({ wet: {} }) mirrors in it.
  let pool = null;
  let rough = roughness == null ? orm.g : float(roughness);
  if (wet) {
    const f = positionWorld.xz.div(wet.size ?? 7);
    const field = mx_noise_float(vec3(f.x, 5.1, f.y)).add(mx_noise_float(vec3(f.x.mul(2.7), 8.3, f.y.mul(2.7))).mul(0.5));
    // water stands in the low, dark grains of the texture first
    pool = smoothstep(-0.1, 0.35, field.add((wet.puddles ?? 0.4) - 0.5).add(float(1).sub(orm.r).mul(0.5)));
    rough = mix(rough.mul(wet.damp ?? 0.42), 0.05, pool);
    albedo = albedo.mul(mix(float(0.62), float(0.38), pool));
  }
  m.colorNode = albedo.mul(2).mul(tint);
  m.roughnessNode = rough;
  m.metalness = 0;
  m.aoNode = orm.r;
  if (!flatShading) {
    const n = sample('normal').xyz.mul(2).sub(1);
    let tilt = vec3(n.x, 0, n.y.negate());
    if (triplanar) {
      const a = side('normal', 0).xyz.mul(2).sub(1), b = side('normal', 1).xyz.mul(2).sub(1);
      tilt = tilt.mul(w.y).add(vec3(0, a.y, a.x).mul(w.x)).add(vec3(b.x, b.y, 0).mul(w.z));
    }
    if (lie) tilt = mix(tilt, vec3(over.tilt.x, 0, over.tilt.y.negate()).mul(drift.bump ?? 0.7), lie);
    if (pool) tilt = tilt.mul(mix(float(0.55), float(0.04), pool));
    m.normalNode = transformNormalToView(normalWorldGeometry.add(tilt.mul(bump)).normalize());
  }
  return m;
}
