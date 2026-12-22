// Looks only: reads the sim, never changes it.
import * as THREE from 'three';
import { forgeMaterial } from '../../engine/forge.js';
import { orbit } from '../../engine/camera.js';
import { track, place } from './track.js';
import { safeSpeed, LAPS } from './sim.js';
import { buildTerrain, SUMMIT } from './terrain.js';
import { buildRoad } from './road.js';
import { buildCity } from './city.js';
import { carBody, wheelGeometry } from './cars.js';
import { createRaceHud } from './hud.js';

const CAMERAS = ['Chase', 'City', 'Hairpin', 'Summit'];

export async function createView(engine, sim) {
  const { scene, camera } = engine;
  const ground = buildTerrain(scene);
  buildRoad(scene);
  buildCity(scene, ground);
  const mat = forgeMaterial({ roughness: 0.32, metalness: 0.25 });
  const wheel = wheelGeometry();
  const brakeGeo = new THREE.BoxGeometry(0.07, 0.17, 0.5), brakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.12, 0.05) });
  const solid = (geo, m) => { const mesh = new THREE.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; return mesh; };

  const cars = sim.cars.map((c) => {
    const root = new THREE.Group(), body = new THREE.Group();
    body.add(solid(carBody(c.paint), mat));
    const brakes = new THREE.Group();
    for (const z of [-0.66, 0.66]) { const b = new THREE.Mesh(brakeGeo, brakeMat); b.position.set(-2.41, 0.68, z); brakes.add(b); }
    body.add(brakes);
    const wheels = [];
    for (const x of [-1.45, 1.45]) for (const z of [-0.93, 0.93]) { const w = solid(wheel, mat); w.position.set(x, 0.43, z); wheels.push(w); root.add(w); }
    root.add(body);
    root.rotation.order = 'YZX';
    scene.add(root);
    return { root, body, wheels, brakes, v: 0, spin: 0 };
  });
  // a marker that floats over your own car
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.4, 2.6) }));
  scene.add(marker);

  // tyre smoke: one instanced pool
  const PUFFS = 120;
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#d9d9de', transparent: true, opacity: 0.24, depthWrite: false }), PUFFS);
  smoke.frustumCulled = false;
  const puffs = Array.from({ length: PUFFS }, () => ({ age: 9, x: 0, y: 0, z: 0 }));
  const m4 = new THREE.Matrix4();
  let puffAt = 0, puffWait = 0;
  scene.add(smoke);

  const p = {}, q = {};
  function pose(c, o, dt) {
    place(c.p, c.d, p);
    o.root.position.set(p.x, p.y + 0.05, p.z);
    o.root.rotation.set(0, Math.atan2(-p.tz, p.tx) - c.yaw, Math.atan(p.slope));
    o.spin -= c.v * dt / 0.43;
    for (const w of o.wheels) w.rotation.z = o.spin;
    // body lean in corners, dive under braking
    const bend = track.curve[track.wrap(Math.floor(((c.p % track.length) + track.length) % track.length))];
    const roll = THREE.MathUtils.clamp(-bend * c.v * c.v * 0.0022, -0.07, 0.07);
    const braking = sim.phase === 'race' && !c.gas && c.v > 4;
    o.body.rotation.x += (roll - o.body.rotation.x) * Math.min(1, dt * 8);
    o.body.rotation.z += ((braking ? -0.022 : 0) - o.body.rotation.z) * Math.min(1, dt * 8);
    o.brakes.visible = braking;
    if ((c.slide > 0.6 || c.wobble > 1.2) && c.v > 14 && puffWait <= 0) {
      for (const side of [-0.9, 0.9]) {
        const u = puffs[puffAt++ % PUFFS];
        place(c.p - 1.8, c.d + side, q);
        u.age = 0; u.x = q.x; u.y = q.y + 0.3; u.z = q.z;
      }
    }
  }

  // ---- cameras ----
  const eye = new THREE.Vector3(), aim = new THREE.Vector3();
  let lastP = null, camY = 0, shake = 0;
  function chaseView() {
    const me = sim.player();
    place(me.p - 9.5, me.d * 0.75, p);
    place(me.p + 11, me.d * 0.45, q);
    return { pos: [p.x, p.y + 3.9, p.z], look: [q.x, q.y + 1.3, q.z], fov: 52 + Math.min(14, me.v * 0.2) };
  }
  const shots = [
    chaseView,
    orbit({ center: () => [-10, 14, 0], radius: 330, height: 150, speed: 0.035, start: 1.35, fov: 46 }),
    () => { // television cameras on gantries over the road: you drive toward one, then it hands over to the next
      const me = sim.player();
      const station = Math.ceil((me.p - 20) / 90) * 90;
      place(station, -3, p);
      place(me.p, me.d, q);
      const far = Math.hypot(p.x - q.x, p.z - q.z);
      return { pos: [p.x, p.y + 9, p.z], look: [q.x, q.y + 1, q.z], fov: Math.max(30, 58 - far * 0.3) };
    },
    orbit({ center: () => [SUMMIT.x, 62, SUMMIT.z], radius: 125, height: 34, speed: 0.05, start: -2.1, fov: 52 }),
  ];
  const cycle = () => { const d = engine.director; d.setAuto(true); d.cut((d.i + 1) % shots.length); hud.say(CAMERAS[d.i] + ' camera', 1.2); };
  addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.repeat) cycle(); });
  engine.hud.button('Camera (C)', cycle);
  engine.scene.fog.near = 230;
  engine.scene.fog.far = 1000;
  const hud = createRaceHud();

  // ---- engine noise for your car, once sound is switched on ----
  let motor = null;
  function sound(me) {
    const a = engine.audio;
    if (!a.ctx) return;
    if (!motor) {
      const osc = a.ctx.createOscillator(), sub = a.ctx.createOscillator(), filter = a.ctx.createBiquadFilter(), gain = a.ctx.createGain();
      osc.type = 'sawtooth'; sub.type = 'square'; filter.type = 'lowpass'; gain.gain.value = 0;
      osc.connect(filter); sub.connect(filter); filter.connect(gain).connect(a.master);
      osc.start(); sub.start();
      motor = { osc, sub, filter, gain };
    }
    const gear = Math.min(5, Math.floor(me.v / 14)), revs = (me.v - gear * 14) / 14, t = a.ctx.currentTime;
    const hz = 55 + revs * 80 + gear * 9;
    motor.osc.frequency.setTargetAtTime(hz, t, 0.04);
    motor.sub.frequency.setTargetAtTime(hz / 2, t, 0.04);
    motor.filter.frequency.setTargetAtTime(280 + (me.gas ? 900 : 200) + me.v * 8, t, 0.06);
    motor.gain.gain.setTargetAtTime(sim.phase === 'finished' ? 0.015 : me.gas ? 0.085 : 0.035, t, 0.08);
  }

  return {
    shots,
    update(dt, time) {
      const me = sim.player();
      puffWait -= dt;
      sim.cars.forEach((c, i) => pose(c, cars[i], dt));
      if (puffWait <= 0) puffWait = 0.045;
      marker.position.copy(cars[cars.length - 1].root.position).y += 2.6 + Math.sin(time * 4) * 0.12;

      for (let i = 0; i < PUFFS; i++) {
        const u = puffs[i];
        u.age += dt;
        const size = u.age < 0.7 ? 0.16 + u.age * 0.9 * (1 - u.age * 0.7) : 0;
        m4.makeScale(size, size * 0.7, size).setPosition(u.x, u.y + u.age * 0.6, u.z);
        smoke.setMatrixAt(i, m4);
      }
      smoke.instanceMatrix.needsUpdate = true;

      const director = engine.director;
      director.hold = Infinity;           // the race camera stays put until you ask for another
      const following = director.auto && !director.pinned && (director.i === 0 || director.i === 2);
      const chasing = following && director.i === 0;
      marker.visible = !chasing;
      if (following) {
        // the director eases between shots; chase and TV cameras have to stay locked on the car
        const v = shots[director.i]();
        if (!chasing || lastP === null || Math.abs(me.p - lastP) > 20) camY = v.pos[1];
        lastP = chasing ? me.p : null;
        camY += (v.pos[1] - camY) * Math.min(1, dt * 12);
        shake = chasing ? Math.max(me.wobble * 0.14, me.slide * 0.05) : 0;
        eye.set(v.pos[0] + Math.sin(time * 47) * shake, camY + Math.sin(time * 61) * shake, v.pos[2]);
        aim.set(...v.look);
        camera.position.copy(eye);
        camera.lookAt(aim);
        director.look.copy(aim);
        director.controls.target.copy(aim);
        if (Math.abs(camera.fov - v.fov) > 0.02) { camera.fov += (v.fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
      }
      // the shadow map follows whatever the camera is looking at
      const sun = engine.sky.sun;
      sun.target.position.copy(director.look);
      sun.position.add(director.look);
      sound(me);
      hud.update(sim, dt);
    },
    onEvent(e) {
      const audio = engine.audio;
      if (e.type === 'count') { audio.sfx('click'); }
      else if (e.type === 'go') { hud.say('GO!', 1); audio.sfx('good'); }
      else if (e.type === 'lap' && e.lap <= LAPS) hud.say((e.lap === LAPS ? 'FINAL LAP' : 'LAP ' + e.lap) + '<span>last lap ' + e.t.toFixed(1) + ' s</span>', 1.6);
      else if (e.type === 'crash' && e.you) { hud.say('TOO FAST!<span>ease off before the bend</span>', 1.3); audio.sfx('alarm'); }
      else if (e.type === 'finish') audio.sfx('good');
      else if (e.type === 'reset') lastP = null;
    },
  };
}
