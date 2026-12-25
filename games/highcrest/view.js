// Looks and sound only: reads the sim, never changes it.
import * as THREE from 'three';
import { orbit } from '../../engine/camera.js';
import { createRibbon, createSparks } from '../../engine/trails.js';
import { createParticles } from '../../engine/particles.js';
import { createMotor } from '../../engine/motor.js';
import { track, place, HALF } from './track.js';
import { buildTerrain, woods, SUMMIT } from './terrain.js';
import { buildRoad } from './road.js';
import { buildCity } from './city.js';
import { buildBay } from './bay.js';
import { buildStreet } from './street.js';
import { buildTrees, buildParked } from './scenery.js';
import { buildNeon } from './neon.js';
import { createRacers } from './racers.js';
import { createRaceHud } from './hud.js';
import { bindInput } from './input.js';
import { LAPS, TOP } from './sim.js';

const CAMERAS = ['Chase', 'City', 'Hairpin', 'Summit'];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (a, b, k) => a + (b - a) * Math.min(1, k);

export async function createView(engine, sim) {
  const { scene, camera, fx } = engine;
  const ground = buildTerrain(scene);
  buildRoad(scene);
  buildBay(scene);
  buildStreet(scene);
  const spots = buildCity(scene, ground);
  await buildTrees(scene, [...spots.trees, ...woods(ground)]);
  buildParked(scene, spots.parked);
  const neon = buildNeon(scene), racers = await createRacers(scene, sim);

  // blue hour: the sky photograph gives the glow on the horizon, the street gives the rest
  engine.sky.fix({ night: 1, background: 0.3, environment: 0.2, sun: ['#8ea4e0', 0.2], dir: [0.6, 0.45, -0.45], hemi: ['#4a62b0', '#2a2030', 0.34], fog: '#3a3d68', tint: ['#e0a08c', '#5a6fb0'], haze: { away: '#4a5fb4', depth: 0.16 } });
  engine.grade.saturation.value = 1.12; engine.grade.contrast.value = 1.1; engine.grade.exposure.value = 1.15; engine.grade.vignette.value = 0.35;
  engine.grade.shadows.value.set(0.86, 0.95, 1.22); engine.grade.highlights.value.set(1.06, 1, 0.96);

  const puff = (() => { // ragged, soft: a cloud has no edge
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4, r = 30 * Math.sqrt((i % 23) / 23), x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = 14 + (i * 7) % 17;
      const l = g.createRadialGradient(x, y, 0, x, y, s); l.addColorStop(0, 'rgba(255,255,255,.17)'); l.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = l; g.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const smoke = createParticles(scene, { map: puff, capacity: 420, soft: 0.8 });
  const sparks = createSparks(scene, { capacity: 420, color: '#ffb35c', gain: 7, life: 0.7, width: 0.035 });
  const party = [['#16d8ff', 0], ['#ff2f8e', 1], ['#ffb02e', 2]].map(([color]) => createSparks(scene, { capacity: 500, color, gain: 6, life: 2.2, width: 0.16 }));
  const skids = racers.map(() => [0, 1].map(() => createRibbon(scene, { points: 160, color: '#050506', opacity: 0.55, additive: false })));
  const hud = createRaceHud(), poll = bindInput(sim, { onStart: () => { lastP = null; engine.director.setAuto(true); engine.director.cut(0); } }), motor = createMotor(engine, { top: TOP });

  const p = {}, q = {}, v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const spot = v3(), side = v3(), back = v3(), fwd = v3();
  const local = (o, x, y, z, out) => out.set(x, y, z).applyMatrix4(o.root.matrixWorld);

  function pose(o, dt, time) {
    const c = o.car, bend = track.curve[track.wrap(Math.floor(((c.p % track.length) + track.length) % track.length))];
    place(c.p, c.d, p);
    o.root.position.set(p.x, p.y + 0.05, p.z);
    o.root.rotation.set(0, Math.atan2(-p.tz, p.tx) - c.yaw, Math.atan(p.slope));
    o.root.updateMatrixWorld();
    o.lay((x) => place(c.p + x, 0, q).y, 0.09);
    o.spin(c.v * dt / o.radius); o.shine(c.p);
    o.steerAt = ease(o.steerAt, -c.wheel * 0.45 + c.slip * 0.6, dt * 12); o.steer(o.steerAt);
    // weight: roll out of the bend, squat under power, dive on the brakes, buzz at speed
    o.lean = ease(o.lean, clamp(-bend * c.v * c.v * 0.0016 - c.slip * 0.1, -0.075, 0.075), dt * 7);
    o.dive = ease(o.dive, c.brake > 0.1 ? -0.024 : c.boosting ? 0.02 : c.gas * 0.006, dt * 7);
    o.body.rotation.x = o.lean; o.body.rotation.z = o.dive;
    o.body.position.y = Math.sin(time * 47 + c.p) * 0.0035 * c.v / TOP;
    const brake = c.brake > 0.1 ? 1 : 0;
    if (o.lamps.head) o.lamps.head.emissiveIntensity = 5;
    if (o.lamps.brake) o.lamps.brake.emissiveIntensity = brake ? 9 : 2.4;
    for (const t of o.tails) t.material.opacity = brake ? 1 : 0.42;
    for (const j of o.jets) { j.visible = c.boosting; if (c.boosting) j.scale.set(0.8 + 0.35 * Math.sin(time * 71 + c.p) + 0.2, 1, 1); }

    const fast = clamp((c.v - 30) / 30, 0, 1), jump = Math.abs(c.p - (o.last ?? c.p)) > 20; o.last = c.p;
    side.set(-p.tz, 0, p.tx);
    o.trails.forEach((r, i) => { if (jump) r.clear(); if ((brake || c.boosting) && !(c.you && engine.director.i === 0)) { local(o, -1.93, 0.72, i ? 0.82 : -0.82, spot); r.add(spot, back.set(0, 0.07, 0), 1); } else r.lift(); r.update(dt); });
    o.wake.forEach((r, i) => { if (jump) r.clear(); if (c.boosting) { local(o, -2.1, 0.42, i ? 0.6 : -0.6, spot); r.add(spot, back.copy(side).multiplyScalar(0.09), 1); } else r.lift(); r.update(dt); });

    const n = racers.indexOf(o), sliding = Math.abs(c.slip) > 0.16 && c.v > 14;
    skids[n].forEach((r, i) => { if (jump) r.clear(); if (sliding) { local(o, -1.31, 0.03, i ? 0.95 : -0.95, spot); r.add(spot, back.copy(side).multiplyScalar(0.13), 1); } else r.lift(); r.update(dt); });
    if (dt && sliding) for (const z of [-0.95, 0.95]) if (Math.random() < dt * 48) {
      local(o, -1.5, 0.15, z, spot);
      const hue = c.you ? (c.driftGain > 1.2 ? '#ff9ec4' : '#cfd6e6') : '#c5cad6';
      smoke.emit(spot.x, spot.y, spot.z, { life: 0.9 + Math.random() * 0.6, vx: p.tx * c.v * 0.22 + Math.random() - 0.5, vy: 0.9 + Math.random(), vz: p.tz * c.v * 0.22 + Math.random() - 0.5, drag: 1.6, a: 0.34, s0: 0.7, s1: 3.6, color: hue });
    }
    // spray off the wet road
    if (dt && c.v > 34 && Math.random() < dt * 26) {
      local(o, -1.9, 0.12, Math.random() * 1.8 - 0.9, spot);
      smoke.emit(spot.x, spot.y, spot.z, { life: 0.5, vx: p.tx * c.v * 0.5, vy: 1.3, vz: p.tz * c.v * 0.5, drag: 1.2, a: 0.1, s0: 0.4, s1: 2.6, color: '#aab6d4' });
    }
    if (dt && c.scrape > 0.05 && Math.random() < dt * 60) {
      local(o, Math.random() * 3 - 1.5, 0.45, (c.scrapeSide || Math.sign(c.d)) * 1.12, spot);
      sparks.burst(spot, { dir: fwd.set(-p.tx, 0.35, -p.tz), count: 5, speed: 8, spread: 0.7, floor: p.y + 0.06 });
    }
  }

  let lastP = null, lift = 0, camD = 0, camY = 0, fov = 60, shake = 0, jolt = 0, flash = 0, show = 0;
  const eye = v3(), aim = v3();
  // the three seats a driver can pick with C: metres behind the car, height, how far ahead to look, base lens
  const SEATS = [['Chase', 6.4, 2.05, 10, 0.95, 56], ['Far', 9.6, 3.3, 14, 0.9, 54], ['Bumper', -2.35, 0.78, 16, 0.85, 66]];
  let seat = 0;
  function chase(c, dt) {
    const [, behind, high, ahead, up, lens] = SEATS[seat], rigid = behind < 0;
    if (lastP === null || Math.abs(c.p - lastP) > 20) { camY = null; camD = c.d; fov = 60; }
    lastP = c.p;
    camD = rigid ? c.d : ease(camD, c.d - c.slip * 3.2, dt * 5);
    place(c.p - behind, clamp(rigid ? camD : camD * 0.94, -HALF + 0.7, HALF - 0.7), p);
    camY = camY === null || rigid ? p.y : ease(camY, p.y, dt * 9);
    let tail = 0; // a rival on the bumper would fill the lens: rise over it
    if (!rigid) for (const o of sim.cars) if (o !== c && c.p - o.p > 1 && c.p - o.p < 11 && Math.abs(o.d - camD) < 2.6) tail = 1;
    lift = dt ? ease(lift, tail, dt * 3) : tail;
    eye.set(p.x, camY + high + lift * 1.15, p.z);
    place(c.p + ahead, c.d * (rigid ? 0.92 : 0.8) + clamp(c.wheel, -1, 1) * 0.5, q);
    aim.set(q.x, q.y + up, q.z);
    return clamp(lens + c.v * 0.27 + (c.boosting ? 9 : 0), 50, 92);
  }

  const you = () => sim.player();
  const shots = [
    () => { const f = chase(you(), 0); return { pos: eye.toArray(), look: aim.toArray(), fov: f, snap: true }; },
    orbit({ center: () => [-10, 14, 0], radius: 330, height: 120, speed: 0.035, start: 1.35, fov: 46 }),
    () => { // trackside cameras, each handing on to the next
      const c = you(), station = Math.ceil((c.p - 20) / 90) * 90; place(station, -4.5, p); place(c.p + 1, c.d, q);
      return { pos: [p.x, p.y + 3.2, p.z], look: [q.x, q.y + 0.8, q.z], fov: Math.max(24, 62 - Math.hypot(p.x - q.x, p.z - q.z) * 0.42), snap: true };
    },
    orbit({ center: () => [SUMMIT.x, 62, SUMMIT.z], radius: 125, height: 34, speed: 0.05, start: -2.1, fov: 52 }),
    () => { const c = you(); place(c.p + 4.6, c.d - 3.1, p); place(c.p, c.d, q); return { pos: [p.x, p.y + 1.05, p.z], look: [q.x, q.y + 0.55, q.z], fov: 40, snap: true }; },
    () => { place(96, 1.5, p); place(112, HALF + 7, q); return { pos: [p.x, p.y + 2.2, p.z], look: [q.x, q.y + 5, q.z], fov: 50 }; },
    () => { const t = spots.trees.find((u) => u.near) ?? spots.trees[0]; return { pos: [t.x + 7, t.y + 3, t.z + 7], look: [t.x, t.y + 3.4, t.z], fov: 46 }; },
    () => { const c = you(); place(c.p - 4.8, c.d + 2.4, p); place(c.p, c.d, q); return { pos: [p.x, p.y + 1.3, p.z], look: [q.x, q.y + 0.6, q.z], fov: 42, snap: true }; },
  ];

  const cycle = () => {
    const d = engine.director; d.setAuto(true);
    if (sim.human && sim.phase !== 'finished') { if (d.i === 0) seat = (seat + 1) % SEATS.length; else d.cut(0); hud.say('Camera: ' + SEATS[seat][0], 1.2); return; }
    d.cut((d.i + 1) % 4); hud.say('Camera: ' + CAMERAS[d.i], 1.4); };
  engine.hud.button('Camera (C)', cycle);
  addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.repeat) cycle(); });

  const sfx = (n) => engine.audio.sfx(n);
  const on = {
    reset() { lastP = null; for (const o of racers) o.last = undefined; show = 0; },
    count({ n }) { hud.say(String(n), 0.8); sfx('click'); },
    go() { hud.say('GO', 1); sfx('good'); flash = 0.5; },
    lap({ lap, t }) { hud.say(lap >= LAPS ? 'Final lap' : 'Lap ' + lap, 1.8); sfx('good'); },
    crash(e) { if (e.you) { shake = Math.min(1, 0.4 + (e.force ?? 0.5)); jolt = 1; sfx('alarm'); const o = racers[sim.cars.indexOf(you())]; local(o, 0.6, 0.5, (e.side ?? 1) * 1.1, spot); sparks.burst(spot, { dir: fwd.set(0, 1, 0), count: 60, speed: 11, spread: 1.4, floor: o.root.position.y }); } },
    bump(e) { place(e.p, e.d, p); spot.set(p.x, p.y + 0.5, p.z); sparks.burst(spot, { dir: fwd.set(0, 1, 0), count: 22, speed: 7, spread: 1.3, floor: p.y }); },
    drift({ points }) { hud.pop('Drift +' + Math.round(points), 1.3); },
    nitro(e) { if (e.you) { flash = 1; jolt = Math.max(jolt, 0.35); } },
    pass({ name, close }) { hud.pop((close ? 'Close pass: ' : 'Passed ') + name, 1.3); },
    finish({ place: n }) { hud.say(n === 1 ? 'You win' : 'Finished P' + n, 4); sfx('good'); show = 7; },
  };

  let wait = 0;
  return {
    shots, cameras: 4,
    onEvent(e) { on[e.type]?.(e); },
    update(dt, time) {
      poll();
      const c = you(), d = engine.director;
      for (const o of racers) pose(o, dt, time);
      d.hold = Infinity;
      const own = d.auto && !d.pinned && d.i === 0;
      if (own) {
        const f = chase(c, dt); fov = ease(fov, f, dt * 4);
        const buzz = shake * 0.3 + (c.v / TOP) ** 3 * 0.012 + (c.boosting ? 0.018 : 0) + (c.scrape > 0.05 ? 0.03 : 0);
        camera.position.copy(eye).add(spot.set(Math.sin(time * 61), Math.sin(time * 73 + 1), Math.sin(time * 57 + 2)).multiplyScalar(buzz));
        camera.up.set(0, 1, 0); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(aim);
        camera.rotateZ(clamp(c.wheel * 0.02 + c.slip * 0.07, -0.05, 0.05));
        d.look.copy(aim); d.controls.target.copy(aim);
      }
      shake = Math.max(0, shake - dt * 2.2); jolt = Math.max(0, jolt - dt * 2.6); flash = Math.max(0, flash - dt * 2.8);
      const chasing = d.i === 0 ? 1 : 0;
      fx.speed.value = ease(fx.speed.value, chasing * (clamp((c.v - 26) / 40, 0, 1) * 0.55 + (c.boosting ? 0.5 : 0)), dt * 6);
      fx.fringe.value = chasing * (0.12 + (c.boosting ? 0.5 : 0) + jolt);
      fx.jolt.value = jolt;
      fx.tint.value.setRGB(0.05, 0.09, 0.2).multiplyScalar(flash);
      engine.sky.fog.near = 120; engine.sky.fog.far = 950;
      const sun = engine.sky.sun; sun.target.position.copy(d.look); sun.position.add(d.look);

      if (show > 0 && dt) {
        show -= dt; wait -= dt;
        if (wait <= 0) { wait = 0.22; place(c.p + 50 + Math.random() * 60, Math.random() * 60 - 30, p); spot.set(p.x, p.y + 26 + Math.random() * 22, p.z); party[Math.floor(Math.random() * 3)].burst(spot, { dir: fwd.set(0, 0.2, 0), count: 90, speed: 17, spread: 4 }); }
      }
      spots.town.update(camera); smoke.update(dt, camera); sparks.update(dt, camera); for (const f of party) f.update(dt, camera);
      neon.update(time);
      motor.update({ speed: c.v, gas: c.gas, slip: Math.abs(c.slip), boost: c.boosting, on: sim.phase !== 'finished' });
      hud.update(sim, dt);
    },
  };
}
