// Looks only: reads the sim, never changes it.
import * as THREE from 'three';
import { LEVELS } from './levels.js';
import { forgeMaterial } from '../../engine/forge.js';
import { createLand } from './land.js';
import { createScenery } from './scenery.js';
import { createMasonry } from './masonry.js';
import { makeTankModel } from './tank3d.js';
import { createEffects } from './effects.js';
import { createCamera } from './cam.js';
import { createSound } from './sound.js';
import { createControls } from './controls.js';
import { heightAt } from './world.js';

export async function createView(engine, sim) {
  const { scene, sky, hud } = engine;
  const land = createLand(engine);
  const scenery = await createScenery(engine, land.groundAt);
  const masonry = createMasonry(engine, forgeMaterial({ roughness: 0.9 }));
  const steel = forgeMaterial({ roughness: 0.62 });
  const effects = createEffects(engine);
  const cam = createCamera(engine, sim, effects);
  const sound = createSound(engine);
  const controls = createControls(engine, sim, cam);

  sky.clouds();
  sky.fog.near = 240; sky.fog.far = 850;
  const sc = sky.sun.shadow.camera;
  sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.updateProjectionMatrix();

  let world = null, tanks = [], prevX = [0, 0], smoking = [false, false], hudAt = 0;

  function rebuild() {
    world = sim.world;
    for (const m of tanks) scene.remove(m.group);
    effects.reset();
    hud.log.replaceChildren(); hud.log.hidden = true;
    land.build(world); scenery.build(world); masonry.build(world);
    tanks = sim.tanks.map((t, i) => {
      const m = makeTankModel(t.spec, i ? 'tan' : 'green', steel, i + 1);
      m.group.rotation.order = 'YZX'; scene.add(m.group); return m;
    });
    prevX = sim.tanks.map((t) => t.x);
    smoking = [false, false];
    cam.reset();
  }

  function place(dt) {
    sim.tanks.forEach((t, i) => {
      const m = tanks[i], h = t.heading;
      const pitch = Math.atan2(heightAt(world, t.x + h * 2.2, t.z) - heightAt(world, t.x - h * 2.2, t.z), 4.4);
      m.group.position.set(t.x, t.y, t.z);
      m.group.rotation.set(0, h > 0 ? 0 : Math.PI, Math.max(-0.45, Math.min(0.45, pitch)));
      m.turret.rotation.y = -t.aim.yaw;
      m.gun.rotation.z = t.aim.elev;
      m.update(dt, (t.x - prevX[i]) * h, !!t.tracks);
      prevX[i] = t.x;
      if (!smoking[i] && !t.dead && t.hp < t.spec.hp * 0.45) {
        smoking[i] = true;
        const w = world;
        effects.burn(() => (sim.world === w && !t.dead ? [t.x - h, t.y + 2, t.z] : null), 5, false);
      }
    });
  }

  const dirt = () => (world.L.desert ? '#a8703f' : '#6b5640');

  function onEvent(e) {
    if (sim.world !== world) rebuild();
    controls.onEvent(e);
    if (e.type === 'fire') {
      const m = tanks[e.side]; place(0);
      const p = m.muzzle().toArray();
      m.recoil(); effects.muzzle(p, e.dir); sound.cannon(p);
      cam.state.impact = null; cam.state.zoom = false;
    } else if (e.type === 'impact') {
      cam.state.impact = e.pos;
      if (e.kind === 'out') return;
      const size = e.kind === 'tank' ? 1.3 : 1;
      effects.explosion(e.pos, size, dirt(), e.kind === 'water');
      sound.boom(e.pos, size);
    } else if (e.type === 'damage') {
      tanks[e.side].scorch(new THREE.Vector3(...e.pos), 0.8 + e.amount / 90);
      effects.hit(e.pos); sound.clank(e.pos);
      hud.news((e.side === 0 ? (sim.human ? 'You: ' : 'Green: ') : 'Enemy: ') + e.text + ' -' + Math.round(e.amount));
    } else if (e.type === 'destroyed') {
      const t = sim.tanks[e.side], w = world;
      tanks[e.side].wreck();
      effects.explosion([t.x, t.y + 1.8, t.z], 2.4, dirt(), false);
      effects.burn(() => (sim.world === w ? [t.x, t.y + 1.9, t.z] : null), 14, true);
      sound.boom([t.x, t.y, t.z], 2);
      cam.state.impact = [t.x, t.y, t.z];
      hud.news(e.side === 0 ? 'Your tank is destroyed' : 'Enemy tank destroyed!');
    } else if (e.type === 'crater') {
      land.crater(); scenery.settle(world);
    } else if (e.type === 'blocks') {
      masonry.refresh(); effects.collapse(e.fallen, e.pos);
    } else if (e.type === 'tree') {
      scenery.fell(e.index, e.from); effects.leaves(e.from);
    }
  }

  function stats() {
    const [a, b] = sim.tanks, me = sim.tanks[cam.state.eye];
    const wind = sim.world.wind, w = typeof wind === 'number' ? wind : wind?.x ?? 0;
    // the crew's colour changes between watching and playing: drop the other one
    const stale = sim.human ? 'Green' : 'You';
    if (hud.cells.has(stale)) { for (const c of hud.cells.values()) c.parentElement.remove(); hud.cells.clear(); }
    hud.stats({
      Level: (sim.level + 1) + ' · ' + sim.world.L.name,
      [sim.human ? 'You' : 'Green']: Math.max(0, Math.round(a.hp)) + ' / ' + a.spec.hp,
      Enemy: Math.max(0, Math.round(b.hp)) + ' / ' + b.spec.hp,
      Fuel: Math.ceil(me.gas),
      Wind: (w > 0.05 ? '→ ' : w < -0.05 ? '← ' : '') + Math.abs(w).toFixed(1),
      Elevation: (me.aim.elev * 180 / Math.PI).toFixed(1) + '°',
      Power: Math.round(me.aim.power * 100) + '%',
      Range: Math.round(Math.abs(b.x - a.x)) + ' m',
    });
  }

  // the enemy is a few pixels wide at range: point at it while aiming
  const mark = document.body.appendChild(document.createElement('div'));
  mark.style.cssText = 'position:fixed;transform:translate(-50%,-100%);pointer-events:none;color:#ffb27a;font:600 12px/1.2 system-ui,sans-serif;text-align:center;text-shadow:0 1px 3px #000,0 0 6px #000;z-index:1';
  const at = new THREE.Vector3();

  function point() {
    const [a, b] = sim.tanks;
    at.set(b.x, b.y + 4.5, b.z).project(engine.camera);
    mark.hidden = !(sim.human && sim.turn === 0 && !b.dead && cam.state.mode === 'aim' && !cam.state.zoom
      && !engine.director?.rigid && at.z < 1 && Math.abs(at.x) < 0.98 && Math.abs(at.y) < 0.98);
    if (mark.hidden) return;
    mark.style.left = ((at.x + 1) / 2 * innerWidth) + 'px';
    mark.style.top = ((1 - at.y) / 2 * innerHeight) + 'px';
    const text = Math.round(Math.abs(b.x - a.x)) + ' m\n▼';
    if (mark.innerText !== text) mark.innerText = text;
  }

  rebuild();

  function update(dt, time) {
    if (sim.world !== world) rebuild();
    // each level keeps its own time of day: a long battle must not drift into night
    sky.setHour(LEVELS[sim.level].hour);
    place(dt);
    cam.state.eye = sim.human ? 0 : sim.turn;
    cam.update(dt);
    // the binoculars sit at the commander's eye: our own gun would fill the glass
    tanks[cam.state.eye].group.visible = cam.state.mode !== 'glass';
    tanks[1 - cam.state.eye].group.visible = true;
    point();
    controls.update(dt);
    land.update(time); scenery.update(dt); effects.update(dt, world);
    // Keep the sharp shadow box around what the camera looks at.
    const f = cam.shot().look;
    const dir = engine.director?.i === 0 ? f : [engine.camera.position.x, 0, engine.camera.position.z];
    sky.sun.target.position.set(dir[0], 0, dir[2]);
    sky.sun.position.x += dir[0]; sky.sun.position.z += dir[2];
    if (time > hudAt) { hudAt = time + 0.2; stats(); }
  }

  const look = (side, off, at, fov = 36) => () => {
    const t = sim.tanks[side], h = t.heading;
    return { pos: [t.x + h * off[0], t.y + off[1], t.z + off[2]], look: [t.x + h * at[0], t.y + at[1], t.z + at[2]], fov, snap: true };
  };

  return {
    shots: [
      () => cam.shot(),
      look(0, [9, 3.2, 8], [0, 1.6, 0]),
      look(1, [8, 2.6, 7], [0, 1.6, 0]),
      () => ({ pos: [0, heightAt(world, 0, 0) + 46, 165], look: [0, 4, 0], fov: 50, snap: true }),
      () => ({ pos: [sim.tanks[0].x - 26, sim.tanks[0].y + 17, 30], look: [sim.tanks[0].x + 55, sim.tanks[0].y, -6], fov: 50, snap: true }),
    ],
    cameras: 1,
    update,
    onEvent,
    cam,
    tanks: () => tanks,
    effects,
  };
}
