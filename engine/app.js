// Game shell. A game supplies createSim(seed) (pure logic) and createView(engine, sim) (looks).
import * as THREE from 'three';
import { builtinAOContext, dot, max, mix, mrt, normalView, pass, pow, renderOutput, screenUV, smoothstep, uniform, vec3, vec4 } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { loadMaterials } from './materials.js';
import { loadHdri } from './hdri.js';
import { Sky } from './sky.js';
import { Director } from './camera.js';
import { Audio } from './audio.js';
import { Hud } from './ui.js';
import { Batch } from './batch.js';
import { resolution } from './resolution.js';
import { lensUniforms, rush, wetMask, wetReflections } from './lens.js';

export async function runGame({ title, createSim, createView, simHz = 10, dayLength = 180, startHour = 9, speedControls = true, newWorld = true, chrome = 'full', wet = false, aa: edges = 'msaa' }) {
  const errors = [];
  addEventListener('error', (e) => errors.push(String(e.message)));
  addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
  const k = window.__kiln = { ready: false, errors, frames: 0 };
  document.title = title;

  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed') ?? 7);

  // High detail on desktop WebGPU; the low setting covers WebGL2 browsers and phones. ?quality=high|low overrides.
  const handheld = matchMedia('(pointer: coarse)').matches;
  // ?off=ao,bloom,msaa,shadow switches single effects off, to find what a frame costs on a given machine
  const off = new Set((params.get('off') ?? '').split(','));
  // the high pipeline anti-aliases in its own main pass: MSAA on the canvas as well would be paid twice
  const post = !!navigator.gpu && !handheld && params.get('gpu') !== 'webgl' && params.get('quality') !== 'low';
  let renderer = new THREE.WebGPURenderer({ antialias: !post && !off.has('msaa'), powerPreference: 'high-performance', forceWebGL: params.get('gpu') === 'webgl' });
  await renderer.init();
  const webgpu = renderer.backend.isWebGPUBackend === true;
  const quality = params.get('quality') ?? (webgpu && !handheld ? 'high' : 'low');
  const high = quality === 'high';
  // pixels drawn per frame: a budget per quality, then adapted to the frame time (?res=fixed holds it)
  const res = resolution({ budget: high ? 2.4e6 : 1.6e6, cap: high ? 1.5 : 1.25 });
  let adaptive = params.get('res') !== 'fixed';
  const fit = () => { renderer.setPixelRatio(res.ratio(innerWidth, innerHeight, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight); };
  fit();
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = !off.has('shadow');
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);
  await loadMaterials({ size: high ? 1024 : 512, anisotropy: high ? 8 : 4 });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 1, 2000);
  camera.position.set(120, 90, 120);

  // Colour grade of the high-quality picture, applied to linear light before tone mapping.
  // The defaults change nothing; a game sets engine.grade.*.value in createView.
  const grade = {
    exposure: uniform(1), contrast: uniform(1), saturation: uniform(1), vignette: uniform(0),
    shadows: uniform(new THREE.Color(1, 1, 1)), highlights: uniform(new THREE.Color(1, 1, 1)),
  };
  const fx = lensUniforms(); // speed blur, bloom, flash: see lens.js
  let draw = () => renderer.render(scene, camera);
  if (high) { // ambient occlusion and bloom
    const pre = pass(scene, camera, { samples: 0 }); // depth and normals for AO need no MSAA
    pre.transparent = false;
    const soaked = wet && !off.has('wet');
    pre.setMRT(mrt(soaked ? { output: normalView, wet: wetMask() } : { output: normalView }));
    const occlusion = ao(pre.getTextureNode('depth'), pre.getTextureNode(), camera);
    occlusion.resolutionScale = 0.5;
    occlusion.samples.value = 8;
    // 4x MSAA by default: only it keeps small windows and thin trim straight. It cost ~3.7 ms of a 19 ms frame on an M4,
    // so a fast game may pass aa: 'smaa' (filtered after tone mapping). ?aa=msaa|fxaa|smaa|none compares
    const aa = off.has('msaa') ? 'none' : params.get('aa') ?? edges;
    const main = pass(scene, camera, { samples: aa === 'msaa' ? 4 : 0 });
    if (!off.has('ao')) main.contextNode = builtinAOContext(occlusion.getTextureNode().sample(screenUV).r);
    const colour = main.getTextureNode();
    const pipeline = new THREE.RenderPipeline(renderer);
    let scenery = off.has('blur') ? colour.rgb : rush(colour, fx), mirror = null;
    if (soaked) {
      mirror = wetReflections({ colour, depth: pre.getTextureNode('depth'), normals: pre.getTextureNode(), mask: pre.getTextureNode('wet'), camera, fx, reach: wet.reach });
      scenery = scenery.mul(mirror.node.a.oneMinus()).add(mirror.node.rgb);
    }
    if (!off.has('bloom')) {
      const glow = bloom(colour);
      glow.strength = fx.bloom; glow.radius = fx.halo; glow.threshold = fx.glare;
      scenery = scenery.add(glow.rgb);
    }
    const lit = scenery.add(fx.tint).mul(grade.exposure);
    const luma = dot(lit, vec3(0.2126, 0.7152, 0.0722));
    const rich = max(mix(vec3(luma), lit, grade.saturation), vec3(0));
    const punchy = pow(rich.div(0.18), vec3(grade.contrast)).mul(0.18); // pivots on mid grey
    const toned = punchy.mul(mix(vec3(grade.shadows), vec3(grade.highlights), smoothstep(0.02, 0.5, luma)));
    const edge = smoothstep(0.35, 0.85, screenUV.sub(0.5).length()).mul(grade.vignette);
    const graded = vec4(toned.mul(edge.oneMinus()), 1);
    pipeline.outputColorTransform = false; // tone map here, so the edge filter sees display colours
    const shown = renderOutput(graded);
    pipeline.outputNode = aa === 'smaa' ? smaa(shown) : aa === 'fxaa' ? fxaa(shown) : shown;
    draw = () => { mirror?.update(); pipeline.render(); };
  }
  const resize = () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    fit();
  };
  addEventListener('resize', resize); resize();

  const batches = [];
  const engine = {
    seed, scene, camera, renderer, quality, grade, fx, hud: new Hud(), audio: new Audio(),
    sky: new Sky(scene, { shadowSize: high ? 3072 : 2048 }),
    batch(geometry, material, capacity, opts) { const b = new Batch(scene, geometry, material, capacity, opts); batches.push(b); return b; },
    time: 0,
  };
  const env = await loadHdri();
  if (env) engine.sky.useHdri(env);
  const sim = createSim(seed);
  const view = await createView(engine, sim);
  const director = new Director(camera, renderer.domElement, view.shots, { hold: 18, cycle: view.cameras });
  engine.director = director;

  let slowK = 1, slowT = 0; // hit-stop and slow motion: engine.slow(pace, real seconds)
  engine.pace = 1; engine.realDt = 0;
  engine.slow = (k, s) => { if (k <= slowK || slowT <= 0) slowK = k; slowT = Math.max(slowT, s); };
  let speed = 1, acc = 0, hourFrozen = params.has('hour') ? Number(params.get('hour')) : null, clock = startHour;
  const step = () => { sim.step(); for (const e of sim.events.splice(0)) view.onEvent?.(e); };

  const speeds = (speedControls ? [['❚❚', 0], ['1×', 1], ['4×', 4], ['16×', 16]] : []).map(([label, v]) => {
    const b = engine.hud.button(label, () => { speed = v; speeds.forEach((s) => s.classList.toggle('on', s === b)); });
    b.classList.toggle('on', v === 1);
    return b;
  });
  const auto = engine.hud.button('Auto camera', () => { director.setAuto(!director.auto); });
  auto.classList.add('on');
  director.onchange = (on) => auto.classList.toggle('on', on);
  let soundButton = null;
  engine.setSound = (on) => { engine.audio.start(); engine.audio.setMuted(!on); if (soundButton) soundButton.textContent = 'Sound: ' + (on ? 'on' : 'off'); };
  soundButton = engine.hud.button('Sound: off', (b) => engine.setSound(b.textContent.endsWith('off')));
  engine.audio.setMuted(true);
  if (newWorld) engine.hud.button('New world', () => { const u = new URL(location.href); u.searchParams.set('seed', 1 + Math.floor(Math.random() * 9999)); location.href = u; });

  if (chrome === 'quiet') engine.hud.quiet();

  let last = performance.now(), frames = 0, fpsT = last, fps = 0, gpuMs = 0;
  const timer = params.has('gputime') ? new THREE.GPUTimer(renderer) : null;
  const frame = (now) => {
    const elapsed = (now - last) / 1000, dt = Math.min(0.1, elapsed); last = now;
    if (adaptive && res.sample(elapsed)) fit();
    slowT -= dt;
    if (slowT <= 0) slowK = 1 - (1 - slowK) * Math.exp(-dt * 12);
    const pace = director.rigid ? 1 : slowK, gdt = dt * pace;
    engine.pace = pace; engine.realDt = dt;
    engine.time += gdt;
    acc += gdt * simHz * speed;
    for (let n = Math.min(64, Math.floor(acc)); n > 0; n--) { step(); acc -= 1; }
    acc = Math.min(acc, 1);
    clock += dt * 24 / dayLength;
    engine.sky.setHour(hourFrozen ?? clock);
    engine.audio.night = engine.sky.hour < 6 || engine.sky.hour > 19 ? 1 : 0;
    director.update(dt, engine);
    view.update(gdt, engine.time);
    for (const b of batches) b.update(engine.time);
    renderer.info.reset();
    timer?.begin();
    draw();
    // ?gputime: what the GPU spent on the frame (all passes), from timestamp queries, in stats().gpuMs
    timer?.end().then((r) => { if (r) gpuMs = r.delta; });
    frames++; k.frames++;
    if (k.frames === 3) { // the picture is up: lift the loading screen (tools/build.mjs)
      const cover = document.getElementById('k-load');
      cover?.classList.add('gone'); setTimeout(() => cover?.remove(), 800);
    }
    if (now - fpsT > 500) { fps = Math.round(frames * 1000 / (now - fpsT)); frames = 0; fpsT = now; }
    requestAnimationFrame(frame);
  };

  Object.assign(k, {
    ready: true, sim, engine, director,
    advance(n) { for (let i = 0; i < n; i++) step(); },
    setHour(h) { hourFrozen = h; },
    setSpeed(v) { speed = v; },
    // used by tools/shot.mjs: the camera lands on the shot and stays locked to it
    shot(i, t = 0) { adaptive = false; res.full(); fit(); document.getElementById('k-load')?.remove(); director.setAuto(true); director.cut(i, t); director.rigid = true; },
    view(cam) { adaptive = false; res.full(); fit(); document.getElementById('k-load')?.remove(); director.setAuto(true); director.pin(cam); director.rigid = true; },
    // where the triangles go, and what is still bare: the art and speed budget, biggest first
    budget: (top = 14) => {
      const groups = new Map(), bare = new Map();
      scene.traverseVisible((o) => {
        if (!o.isMesh) return;
        const g = o.geometry, n = o.isInstancedMesh ? o.count : 1;
        const tris = Math.round((g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3);
        if (!tris || !n) return;
        let root = o; const path = [];
        while (root && root !== scene) { if (root.name) path.unshift(root.name); root = root.parent; }
        const key = (path.slice(0, 2).join('/') || o.type) + ' ' + g.type.replace('Geometry', '') + ' ' + tris + 't' + (o.castShadow ? ' shadow' : '') + (o.frustumCulled ? '' : ' nocull');
        const e = groups.get(key) ?? { what: key, copies: 0, tris: 0 };
        e.copies += n; e.tris += tris * n; groups.set(key, e);
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (!m.map && !m.normalMap && !m.colorNode && !m.transparent && !o.userData.plain && !g.attributes.layer && !(m.emissiveIntensity > 0 && m.emissive?.getHex())) bare.set(key, tris * n);
      });
      const big = (a, b) => b[1] - a[1];
      return { groups: [...groups.values()].sort((a, b) => b.tris - a.tris).slice(0, top), bare: [...bare].sort(big).slice(0, top) };
    },
    stats: () => ({ fps, gpuMs: +gpuMs.toFixed(1), pixelRatio: +renderer.getPixelRatio().toFixed(2), backend: webgpu ? 'webgpu' : 'webgl2', quality, drawCalls: renderer.info.render.drawCalls, triangles: renderer.info.render.triangles, tick: sim.tick, shots: view.shots.length, metrics: sim.metrics() }),
  });
  requestAnimationFrame(frame);
  return k;
}
