// A sea of grass on the GPU: thousands of clumps that follow the camera, bow in travelling gusts, part around whoever
// walks through and glow when the sun is behind them. The CPU only moves a centre point, so the field has no end and no cost per clump.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, cameraViewMatrix, cos, dot, float, fract, max, mix, normalize, positionGeometry, pow, sin, smoothstep, texture, time, uniform, uniformArray, uv, varying, vec2, vec3, vec4, abs } from 'three/tsl';
import { rng } from './rng.js';

/** One clump of curved, tapering blades; `uv.y` is the height along the blade. */
export function tuft(R, { blades = 14, height = 0.5, spread = 0.2, width = 0.014, lean = 0.55, steps = 3 } = {}) {
  const pos = [], coord = [], index = [];
  for (let b = 0; b < blades; b++) {
    const a = R() * 6.283, r = Math.sqrt(R()) * spread, x0 = Math.cos(a) * r, z0 = Math.sin(a) * r;
    const out = a + (R() - 0.5) * 2, h = height * (0.55 + R() * 0.6), bow = h * lean * (0.3 + R() * 0.9), w = width * (0.7 + R() * 0.7);
    const side = R() * 6.283, sx = Math.cos(side) * w, sz = Math.sin(side) * w, first = pos.length / 3, tone = R();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, k = (1 - t ** 1.7), x = x0 + Math.cos(out) * bow * t * t, z = z0 + Math.sin(out) * bow * t * t, y = h * t * (1 - 0.18 * t * lean);
      if (i === steps) { pos.push(x, y, z); coord.push(tone, t); } else { pos.push(x - sx * k, y, z - sz * k, x + sx * k, y, z + sz * k); coord.push(tone, t, tone, t); }
      if (i < steps - 1) { const q = first + i * 2; index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } else if (i === steps - 1) { const q = first + i * 2; index.push(q, q + 1, q + 2); }
    }
  }
  return { pos, coord, index };
}

/** Feathered stalks (pampas, susuki, reeds): bent strips of a painted plume, a few to a clump. */
export function plumes(R, { stalks = 6, height = 1.75, spread = 0.34, width = 0.17, steps = 6, cross = true } = {}) {
  const pos = [], coord = [], index = [];
  for (let s = 0; s < stalks; s++) {
    const a = R() * 6.283, r = Math.sqrt(R()) * spread, x0 = Math.cos(a) * r, z0 = Math.sin(a) * r;
    const out = a + (R() - 0.5), h = height * (0.7 + R() * 0.45), bow = h * (0.08 + R() * 0.2), turn = R() * 3.14, flip = R() < 0.5;
    for (let c = 0; c < (cross ? 2 : 1); c++) {
      const sx = Math.cos(turn + c * 1.57) * width / 2, sz = Math.sin(turn + c * 1.57) * width / 2, first = pos.length / 3;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, x = x0 + Math.cos(out) * bow * t ** 2.4, z = z0 + Math.sin(out) * bow * t ** 2.4, y = h * t * (1 - 0.06 * t);
        pos.push(x - sx, y, z - sz, x + sx, y, z + sz); coord.push(flip ? 1 : 0, t, flip ? 0 : 1, t);
        if (i < steps) { const q = first + i * 2; index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
    }
  }
  return { pos, coord, index };
}

/** The plume painted in strokes: a thin stalk, then hundreds of hairs that arc up and hang to one side. */
export function plumeMap(seed = 5) {
  const R = rng(seed), W = 128, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), X = W * 0.42;
  g.lineCap = 'round';
  g.strokeStyle = '#a98d55'; g.lineWidth = 7; g.beginPath(); g.moveTo(X, H); g.lineTo(X, H * 0.2); g.stroke();
  g.strokeStyle = '#9c8a4c'; g.lineWidth = 4;
  for (let i = 0; i < 5; i++) { const y = H * (0.95 - i * 0.11), s = i % 2 ? 1 : -1; g.beginPath(); g.moveTo(X, y); g.quadraticCurveTo(X + s * 18, y - 90, X + s * (30 + R() * 14), y - 60 - R() * 60); g.stroke(); }
  for (let i = 0; i < 300; i++) {
    const t = R(), y = H * (0.31 - t * 0.27), wide = Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI * 0.92) * 0.9 + 0.1, s = R() < 0.62 ? 1 : -1;
    const len = (16 + R() * 44) * wide, x = X + (R() - 0.5) * 5, l = 58 + R() * 30;
    g.strokeStyle = `hsla(${36 + R() * 8},${30 + R() * 22}%,${l}%,${0.65 + R() * 0.35})`; g.lineWidth = 1 + R() * 2;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * len * 0.6, y - 34 - R() * 30, x + s * len * (s > 0 ? 1.25 : 0.8), y - 26 + R() * 50); g.stroke();
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return map;
}

const MAX_PUSH = 8;

/**
 * createMeadow(engine, { area: [x0, z0, x1, z1], height(x, z), cover(x, z) 0..1, tall?(x, z) 0..1, tint?(x, z) 0..1,
 *   colors: { root, tip, dry, plume }, wind: { dir: [x, z], speed, strength }, blade, reach: 1 })
 * -> { update(dt, camera, walkers), wind(k) }: walkers are [{ x, z, r?, force? }] and the grass leans away from them.
 * cover = where grass grows, tall = where the feathered stalks stand (and the grass is deeper), tint = 0 green .. 1 dry.
 */
export function createMeadow(engine, { area, height, cover, tall = () => 0, tint = () => 0.5, colors = {}, wind = {}, blade = {}, plume = {}, reach = 1, seed = 9 }) {
  const { root = '#3a2f14', tip = '#c9a04a', green = '#7d7a35', feather = '#fff0d2' } = colors, [x0, z0, x1, z1] = area;
  const w = Math.min(512, Math.ceil((x1 - x0) * 2)), h = Math.min(512, Math.ceil((z1 - z0) * 2)), data = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + (i + 0.5) / w * (x1 - x0), z = z0 + (j + 0.5) / h * (z1 - z0), rim = i < 2 || j < 2 || i > w - 3 || j > h - 3;
    data.set([height(x, z), rim ? 0 : cover(x, z), rim ? 0 : tall(x, z), tint(x, z)], (j * w + i) * 4);
  }
  const half = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const land = new THREE.DataTexture(half, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  land.minFilter = land.magFilter = THREE.LinearFilter; land.needsUpdate = true;

  const low = engine.quality === 'low', push = Array.from({ length: MAX_PUSH }, () => new THREE.Vector4(0, 0, 1, 0)), pushU = uniformArray(push, 'vec4');
  const [wx, wz] = wind.dir ?? [0.8, 0.6], strength = uniform(wind.strength ?? 1), pace = wind.speed ?? 1.7;
  const sun = engine.sky.uniforms, col = (s) => { const c = new THREE.Color(s); return vec3(c.r, c.g, c.b); };
  const group = new THREE.Group(); group.name = 'meadow'; engine.scene.add(group);
  const layers = [];

  function layer({ shape, size, gap, from = null, feathers = false, scale = 1 }) {
    size *= reach;
    const n = Math.round(size / gap), R = rng(seed + layers.length * 17), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(shape.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(shape.coord, 2));
    g.setIndex(shape.index);
    const spots = []; for (let i = 0; i < n * n; i++) spots.push([(i % n + 0.5 + (R() - 0.5) * 0.95) * gap, (Math.floor(i / n) + 0.5 + (R() - 0.5) * 0.95) * gap, R(), R()]);
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; } // drawing fewer thins the field evenly
    g.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(spots.flat()), 4));
    g.instanceCount = low ? Math.round(spots.length * 0.45) : spots.length;
    const centre = uniform(new THREE.Vector2()), nearCentre = from?.centre, cell = attribute('cell', 'vec4');
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
    const base = varying(centre.add(fract(cell.xy.sub(centre).div(n * gap).add(0.5)).sub(0.5).mul(n * gap)));
    const spot = texture(land, base.sub(vec2(x0, z0)).div(vec2(x1 - x0, z1 - z0))).level(0);
    const far = (c, s) => max(abs(base.x.sub(c.x)), abs(base.y.sub(c.y))).div(s / 2);
    let grown = smoothstep(cell.z.mul(0.9), cell.z.mul(0.9).add(0.12), feathers ? spot.z : spot.y).mul(smoothstep(1, 0.82, far(centre, n * gap)));
    if (from) grown = grown.mul(smoothstep(0.72, 0.95, far(nearCentre, from.size)));
    const eye = vec3(base.x, spot.x, base.y).sub(cameraPosition).length();
    grown = grown.mul(feathers ? smoothstep(2.2, 4.5, eye) : smoothstep(0.5, 1.5, eye));
    const t = uv().y, tallness = feathers ? float(1) : mix(1, 1.7, spot.z), lift = grown.mul(tallness).mul(mix(0.72, 1.25, fract(cell.w.mul(7.3)))).mul(scale);
    const turn = cell.w.mul(6.283), c = cos(turn), s = sin(turn), p = positionGeometry;
    const local = vec3(p.x.mul(c).sub(p.z.mul(s)), p.y, p.x.mul(s).add(p.z.mul(c))).mul(vec3(lift.sqrt(), lift, lift.sqrt()));
    // gusts travel over the field as bright fronts; each clump also trembles on its own
    const along = base.x.mul(wx).add(base.y.mul(wz)), across = base.y.mul(wx).sub(base.x.mul(wz));
    const wave = sin(along.mul(0.3).sub(time.mul(pace)).add(sin(across.mul(0.21).add(time.mul(0.3))).mul(1.6))).mul(0.5).add(0.5);
    const gust = varying(pow(wave, 2).mul(strength));
    const flutter = sin(time.mul(5.2).add(cell.w.mul(40)).add(t.mul(2))).mul(0.05).add(sin(time.mul(2.3).add(cell.z.mul(30))).mul(0.06));
    const bend = gust.mul(feathers ? 0.3 : 0.42).add(flutter.mul(strength)).add(0.06).mul(t.mul(t)).mul(local.y.max(0.001).div(t.max(0.05)));
    let dx = bend.mul(wx), dz = bend.mul(wz), press = float(0);
    for (let i = 0; i < MAX_PUSH; i++) {
      const q = pushU.element(i), away = base.sub(q.xy), d = away.length().max(0.05), f = smoothstep(q.z, q.z.mul(0.25), d).mul(q.w);
      dx = dx.add(away.x.div(d).mul(f).mul(t).mul(0.5)); dz = dz.add(away.y.div(d).mul(f).mul(t).mul(0.5)); press = max(press, f);
    }
    const sink = bend.mul(bend).mul(0.5).add(local.y.mul(press).mul(feathers ? 0.35 : 0.55));
    m.positionNode = vec3(base.x.add(local.x).add(dx), spot.x.add(local.y).sub(sink).sub(0.02), base.y.add(local.z).add(dz));
    // soft, sky-facing shading: blade normals would only make noise
    const lean = vec3(sin(turn).mul(0.35), 1, cos(turn).mul(0.35));
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(normalize(varying(lean)), 0)).xyz);
    const dry = varying(spot.w), patch = varying(cell.z), ray = varying(vec3(base.x, spot.x, base.y).sub(cameraPosition)).normalize();
    let shade;
    if (feathers) {
      const map = texture(plumeMap(seed), uv());
      shade = map.rgb.mul(col(feather)).mul(mix(0.3, 0.85, smoothstep(0.1, 0.75, t)));
      m.opacityNode = map.a; m.alphaTest = 0.32;
    } else {
      const top = mix(col(green), col(tip), dry.add(uv().x.sub(0.5).mul(0.5)).add(patch.sub(0.5).mul(0.35)).clamp(0, 1));
      shade = mix(col(root), top, pow(t, 0.8).mul(0.95).add(0.05));
    }
    m.colorNode = shade.mul(gust.mul(t).mul(0.35).add(0.88));
    // light through the blade: strongest looking into the sun
    const through = pow(max(dot(ray, sun.sunDir), 0), 4).mul(0.85).add(0.05);
    m.emissiveNode = shade.mul(sun.sunColor).mul(through).mul(pow(t, 1.5)).mul(feathers ? 0.7 : 0.6);
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; group.add(mesh);
    const made = { centre, size: n * gap, mesh, lead: 0.36 };
    layers.push(made); return made;
  }

  const R = rng(seed), near = layer({ shape: tuft(R, { blades: 16, ...blade }), size: 30, gap: 0.34 });
  layer({ shape: tuft(R, { blades: 9, spread: 0.55, width: 0.035, steps: 2, height: 0.5, ...blade.far }), size: 120, gap: 1.05, from: near });
  const stand = layer({ shape: plumes(R, plume), size: 44, gap: 0.62, feathers: true });
  layer({ shape: plumes(R, { stalks: 7, spread: 0.85, width: 0.24, steps: 3, cross: false, ...plume.far }), size: 150, gap: 1.35, from: stand, feathers: true });

  const ahead = new THREE.Vector3();
  return {
    group, land,
    wind(k) { strength.value = k; },
    update(dt, camera, walkers = []) {
      camera.getWorldDirection(ahead); ahead.y = 0; ahead.normalize();
      for (const l of layers) l.centre.value.set(camera.position.x + ahead.x * l.size * l.lead, camera.position.z + ahead.z * l.size * l.lead);
      for (let i = 0; i < MAX_PUSH; i++) { const a = walkers[i]; if (a) push[i].set(a.x, a.z, a.r ?? 1.1, a.force ?? 1); else push[i].w = 0; }
    },
  };
}
