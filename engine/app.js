// Game shell. A game supplies createSim(seed) (pure logic) and createView(engine, sim) (looks).
import * as THREE from 'three';
import { builtinAOContext, mrt, normalView, pass, screenUV } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { loadMaterials } from './materials.js';
import { loadHdri } from './hdri.js';
import { Sky } from './sky.js';
import { Director } from './camera.js';
import { Audio } from './audio.js';
import { Hud } from './ui.js';
import { Batch } from './batch.js';

export async function runGame({ title, createSim, createView, simHz = 10, dayLength = 180, startHour = 9, speedControls = true, newWorld = true }) {
  const errors = [];
  addEventListener('error', (e) => errors.push(String(e.message)));
  addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
  const k = window.__kiln = { ready: false, errors, frames: 0 };
  document.title = title;

  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed') ?? 7);

  // High detail on desktop WebGPU; the low setting covers WebGL2 browsers and phones. ?quality=high|low overrides.
  const handheld = matchMedia('(pointer: coarse)').matches;
  let renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance', forceWebGL: params.get('gpu') === 'webgl' });
  await renderer.init();
  const webgpu = renderer.backend.isWebGPUBackend === true;
  const quality = params.get('quality') ?? (webgpu && !handheld ? 'high' : 'low');
  const high = quality === 'high';
  renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 1.5 : 1.25));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);
  await loadMaterials({ size: high ? 1024 : 512, anisotropy: high ? 8 : 4 });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 1, 2000);
  camera.position.set(120, 90, 120);

  let draw = () => renderer.render(scene, camera);
  if (high) { // ambient occlusion and bloom
    const pre = pass(scene, camera);
    pre.transparent = false;
    pre.setMRT(mrt({ output: normalView }));
    const occlusion = ao(pre.getTextureNode('depth'), pre.getTextureNode(), camera);
    occlusion.resolutionScale = 0.5;
    const main = pass(scene, camera, { samples: 4 });
    main.contextNode = builtinAOContext(occlusion.getTextureNode().sample(screenUV).r);
    const colour = main.getTextureNode();
    const pipeline = new THREE.RenderPipeline(renderer);
    pipeline.outputNode = colour.add(bloom(colour, 0.3, 0.4, 1.05));
    draw = () => pipeline.render();
  }
  const resize = () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', resize); resize();

  const batches = [];
  const engine = {
    seed, scene, camera, renderer, quality, hud: new Hud(), audio: new Audio(),
    sky: new Sky(scene, { shadowSize: high ? 4096 : 2048 }),
    batch(geometry, material, capacity, opts) { const b = new Batch(scene, geometry, material, capacity, opts); batches.push(b); return b; },
    time: 0,
  };
  const env = await loadHdri();
  if (env) engine.sky.useHdri(env);
  const sim = createSim(seed);
  const view = await createView(engine, sim);
  const director = new Director(camera, renderer.domElement, view.shots, { hold: 18, cycle: view.cameras });
  engine.director = director;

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
  engine.hud.button('Sound: off', (b) => { engine.audio.start(); const on = b.textContent.endsWith('off'); engine.audio.setMuted(!on); b.textContent = 'Sound: ' + (on ? 'on' : 'off'); });
  engine.audio.setMuted(true);
  if (newWorld) engine.hud.button('New world', () => { const u = new URL(location.href); u.searchParams.set('seed', 1 + Math.floor(Math.random() * 9999)); location.href = u; });

  let last = performance.now(), frames = 0, fpsT = last, fps = 0;
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    engine.time += dt;
    acc += dt * simHz * speed;
    for (let n = Math.min(64, Math.floor(acc)); n > 0; n--) { step(); acc -= 1; }
    acc = Math.min(acc, 1);
    clock += dt * 24 / dayLength;
    engine.sky.setHour(hourFrozen ?? clock);
    engine.audio.night = engine.sky.hour < 6 || engine.sky.hour > 19 ? 1 : 0;
    director.update(dt, engine);
    view.update(dt, engine.time);
    for (const b of batches) b.update(engine.time);
    renderer.info.reset();
    draw();
    frames++; k.frames++;
    if (now - fpsT > 500) { fps = Math.round(frames * 1000 / (now - fpsT)); frames = 0; fpsT = now; }
    requestAnimationFrame(frame);
  };

  Object.assign(k, {
    ready: true, sim, engine, director,
    advance(n) { for (let i = 0; i < n; i++) step(); },
    setHour(h) { hourFrozen = h; },
    setSpeed(v) { speed = v; },
    // used by tools/shot.mjs: the camera lands on the shot and stays locked to it
    shot(i, t = 0) { director.setAuto(true); director.cut(i, t); director.rigid = true; },
    view(cam) { director.setAuto(true); director.pin(cam); director.rigid = true; },
    stats: () => ({ fps, backend: webgpu ? 'webgpu' : 'webgl2', quality, drawCalls: renderer.info.render.drawCalls, triangles: renderer.info.render.triangles, tick: sim.tick, shots: view.shots.length, metrics: sim.metrics() }),
  });
  requestAnimationFrame(frame);
  return k;
}
