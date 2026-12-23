// The player's hands: mouse, touch and keys. Calls the same sim functions the bot does.
import * as THREE from 'three';
import { LIMITS } from './sim.js';
import { trace } from './shell.js';
import { createMenu } from './menu.js';

const RAD = Math.PI / 180;
// name: [aim field, sign, tap, slow rate, fast rate]
const STEPS = {
  up: ['elev', 1, 0.25 * RAD, 4 * RAD, 16 * RAD], down: ['elev', -1, 0.25 * RAD, 4 * RAD, 16 * RAD],
  more: ['power', 1, 0.005, 0.07, 0.28], less: ['power', -1, 0.005, 0.07, 0.28],
  right: ['yaw', 1, 0.2 * RAD, 3 * RAD, 11 * RAD], left: ['yaw', -1, 0.2 * RAD, 3 * RAD, 11 * RAD],
};
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyE: 'more', KeyQ: 'less', KeyW: 'forward', KeyS: 'back', KeyD: 'forward', KeyA: 'back' };

function dots(scene, count, color, opacity) {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), count);
  const m = new THREE.Matrix4();
  mesh.frustumCulled = false; mesh.count = 0;
  scene.add(mesh);
  return {
    hide() { mesh.visible = false; },
    set(points, size, eye) {
      const n = Math.min(count, points.length);
      for (let i = 0; i < n; i++) {
        const [x, y, z] = points[i];
        // keep far dots visible without making near ones huge
        const s = size * Math.max(0.5, Math.min(2.5, Math.hypot(x - eye.x, y - eye.y, z - eye.z) / 30));
        mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, y, z));
      }
      mesh.count = n; mesh.visible = true; mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function createControls(engine, sim, cam) {
  const { hud, camera } = engine;
  const keys = new Set(), tapped = new Set(), age = {};
  const aimDots = dots(engine.scene, 26, 0xffb02e, 0.95), ghost = dots(engine.scene, 90, 0xff9d5c, 0.45);
  let drag = null, arc = [], arcKey = '', report = '', result = null;
  let roll = 0, rollDir = 0, stuck = 0;

  const playing = () => sim.human && !menu.open && sim.phase !== 'over';
  const myTurn = () => playing() && sim.turn === 0 && sim.phase === 'aim';
  const me = () => sim.tanks[0];

  const fire = () => { if (myTurn()) sim.fire(0); };
  const glass = () => { if (playing()) cam.state.zoom = !cam.state.zoom; };
  const menu = createMenu({
    start: (level, tankClass) => sim.load(level, tankClass, true),
    watch: () => { if (sim.human) sim.load(sim.level); },
    fire, glass,
  });
  hud.button('Menu', () => { drag = null; keys.clear(); menu.main(sim.human && sim.phase !== 'over'); });

  addEventListener('keydown', (e) => {
    if (!sim.human || menu.open || e.ctrlKey || e.metaKey || e.altKey) return;
    const name = KEYS[e.code];
    if (name) { keys.add(name); if (!e.repeat) tapped.add(name); }
    else if (e.code === 'Space') { if (!e.repeat) fire(); }
    else if (e.code === 'KeyC') { if (!e.repeat) glass(); }
    else if (e.code === 'KeyR') { if (!e.repeat) sim.load(sim.level, sim.tankClass, true); }
    else if (e.code === 'Escape' && drag) { sim.aim(0, drag.aim); drag = null; }
    else return;
    e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(KEYS[e.code]));
  addEventListener('blur', () => { keys.clear(); menu.held.clear(); });

  const dom = engine.renderer.domElement;
  dom.style.touchAction = 'none';
  dom.addEventListener('pointerdown', (e) => {
    if (!myTurn() || e.button !== 0 || drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dy: 0, aim: { ...me().aim } };
    dom.setPointerCapture?.(e.pointerId);
  });
  dom.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    drag.dy = e.clientY - drag.y;
    // a sling: pull back to draw, pull left to send it right
    sim.aim(0, { yaw: drag.aim.yaw - dx * 0.0008, power: drag.dy > 0 ? drag.dy / (innerHeight * 0.5) : LIMITS.power[0] });
  });
  const release = (e, cancel) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!cancel && drag.dy > 40) fire();
    else sim.aim(0, drag.aim);
    drag = null;
  };
  dom.addEventListener('pointerup', (e) => release(e, false));
  dom.addEventListener('pointercancel', (e) => release(e, true));
  dom.addEventListener('wheel', (e) => {
    if (!playing()) return;
    e.preventDefault();
    sim.aim(0, { elev: me().aim.elev - Math.sign(e.deltaY) * Math.min(2, Math.abs(e.deltaY) / 50) * RAD });
  }, { passive: false });

  function hands(dt) {
    const down = (n) => keys.has(n) || menu.held.has(n) || tapped.has(n) || menu.tapped.has(n);
    for (const [name, [field, sign, tap, slow, fast]] of Object.entries(STEPS)) {
      if (!down(name)) { age[name] = 0; continue; }
      const t = age[name] || 0;
      const step = t === 0 ? tap : t > 0.25 ? (t > 0.9 ? fast : slow) * dt : 0;
      if (step) sim.aim(0, { [field]: me().aim[field] + sign * step });
      age[name] = t + dt;
    }
    // a tap on a drive key still rolls the tank a short way, so it is seen to work
    const tapDir = (tapped.has('forward') || menu.tapped.has('forward') ? 1 : 0) - (tapped.has('back') || menu.tapped.has('back') ? 1 : 0);
    if (tapDir) { rollDir = tapDir; roll = 0.4; }
    const dir = (keys.has('forward') || menu.held.has('forward') ? 1 : 0) - (keys.has('back') || menu.held.has('back') ? 1 : 0);
    const going = dir || (roll > 0 ? rollDir : 0), t = me();
    sim.drive(0, going);
    // pushing against something: the tank has had time to start and has not moved
    stuck = going && t.gas > 0 && !t.speed ? stuck + dt : 0;
    menu.fuel(t.gas, t.spec.gas, stuck > 0.25);
    roll -= dt;
    tapped.clear(); menu.tapped.clear();
  }

  function preview() {
    const last = sim.lastShot[0];
    if (last && myTurn()) ghost.set(last.path, 0.13, camera.position); else ghost.hide();
    if (!myTurn() || cam.state.zoom) return aimDots.hide();
    const t = me(), a = t.aim;
    const key = [sim.world.version, t.x, t.y, a.yaw, a.elev, a.power].join();
    if (key !== arcKey) {
      arcKey = key;
      // only the first second or so: ranging the shot is the game
      arc = trace(sim.world, sim.tanks, t, a, { maxTime: 1.3, every: 3 }).path.slice(1);
    }
    aimDots.set(arc, 0.17, camera.position);
  }

  function words(sub) { return report ? report + ' · ' + sub : sub; }

  return {
    menu,
    update(dt) {
      // screenshots follow the shot exactly and want a clear frame
      if (engine.director?.rigid) { menu.hideAll(); aimDots.hide(); ghost.hide(); return; }
      if (sim.human && engine.director) {
        if (!engine.director.auto) engine.director.setAuto(true);
        engine.director.controls.enabled = false;
      }
      menu.pads(playing());
      if (playing()) hands(dt); else { drag = null; roll = 0; tapped.clear(); menu.tapped.clear(); }
      preview();
      if (result && (result.wait -= dt) <= 0) { menu.result(result.won, sim.level, result.text); result = null; }
      if (!playing()) menu.banner('');
      else if (sim.phase !== 'aim') menu.banner('');
      else if (sim.turn === 0) menu.banner('Your turn', words('drag down to fire · hold W or S to drive'));
      else menu.banner('Enemy aiming', words('drive to spoil the shot'));
    },
    onEvent(e) {
      if (e.type === 'level') { drag = null; report = ''; result = null; arcKey = ''; }
      if (!sim.human) return;
      if (e.type === 'turn' && e.side === 1) {
        const s = sim.lastShot[0];
        if (s) report = s.damage > 0 ? 'Hit!' : Math.abs(s.along) < 3 ? 'Missed by a whisker' : 'Your shot landed ' + Math.round(Math.abs(s.along)) + ' m ' + (s.along < 0 ? 'short' : 'long');
      } else if (e.type === 'result') {
        const n = sim.turns + 1, won = e.winner === 0;
        result = { wait: 3, won, text: e.winner === null ? 'Both tanks went up together.' : won ? 'Enemy destroyed after ' + n + (n === 1 ? ' turn.' : ' turns.') : 'Your tank was destroyed. Watch where each shell lands and correct from there.' };
      }
    },
  };
}
