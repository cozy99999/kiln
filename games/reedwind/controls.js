// Human input: camera-relative movement and camera look. Writes sim.control only.
const CSS = `
.rw-ui{position:fixed;inset:0;pointer-events:none;font:14px/1.5 Georgia,serif;color:#f4ead8;z-index:5;user-select:none}
.rw-start{position:absolute;left:6%;bottom:17%;pointer-events:auto;font:600 17px Georgia,serif;letter-spacing:.12em;
 color:#f4ead8;background:rgba(20,12,8,.72);border:1px solid rgba(244,234,216,.5);padding:11px 26px;cursor:pointer}
.rw-help{position:absolute;right:18px;bottom:58px;text-align:right;font-size:17px;line-height:1.65;padding:12px 18px;background:rgba(20,12,8,.62);border-right:3px solid #b3261e}
.rw-pad{position:absolute;pointer-events:auto;border-radius:50%;border:2px solid rgba(244,234,216,.5);background:rgba(0,0,0,.25);touch-action:none}
.rw-btn{width:66px;height:66px;display:flex;align-items:center;justify-content:center;font-size:12px}`;

export function createControls(engine, sim) {
  const state = { on: false, yaw: 0, pitch: 0.16, idle: 99 };
  const keys = new Set(), pressed = {}, stick = { x: 0, y: 0, id: null }, look = { id: null, x: 0, y: 0 };
  const canvas = engine.renderer.domElement;
  const el = (cls, parent, text = '') => { const e = document.createElement('div'); e.className = cls; e.textContent = text; parent.appendChild(e); return e; };
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const ui = el('rw-ui', document.body);
  const start = document.createElement('button'); start.className = 'rw-start'; start.textContent = 'DRAW YOUR BLADE'; ui.appendChild(start);
  const touch = matchMedia('(pointer: coarse)').matches;
  let help = null;

  function take() {
    if (state.on) return;
    state.on = true; sim.manual = true; engine.setSound(true);
    start.remove();
    // hand over behind the hero, already facing the next opponent
    const s = sim.state(), p = s.player;
    const near = s.foes.filter((f) => f.state !== 'dead').map((f) => ({ f, d: Math.hypot(f.x - p.x, f.z - p.z) })).sort((a, b) => a.d - b.d)[0];
    state.yaw = near && near.d < 32 ? Math.atan2(near.f.x - p.x, near.f.z - p.z) : 0;
    engine.director.play(0);
    p.queued = false; // whatever the bot had lined up
    help = el('rw-help', ui);
    help.style.whiteSpace = 'pre';
    help.textContent = touch ? 'Left stick: walk (push far to run)\nDrag right side: look' :
      'WASD walk   Shift run   Mouse look\nLeft click strike (chain 3)   Right click parry\nF heavy cut   Space roll';
    if (touch) pads(); else setTimeout(() => help?.remove(), 16000);
  }
  function pads() {
    const base = el('rw-pad', ui); base.style.cssText += 'left:26px;bottom:30px;width:128px;height:128px';
    const move = e => {
      const r = base.getBoundingClientRect();
      stick.x = Math.max(-1, Math.min(1, (e.clientX - r.left - 64) / 52)); stick.y = Math.max(-1, Math.min(1, (e.clientY - r.top - 64) / 52));
    };
    base.onpointerdown = e => { stick.id = e.pointerId; base.setPointerCapture(e.pointerId); move(e); };
    base.onpointermove = e => { if (e.pointerId === stick.id) move(e); };
    base.onpointerup = base.onpointercancel = () => { stick.id = null; stick.x = stick.y = 0; };
    [['CUT', 'attack', 26, 34], ['PARRY', 'parry', 104, 34], ['ROLL', 'roll', 26, 112], ['HEAVY', 'heavy', 104, 112]].forEach(([label, act, x, y]) => {
      const b = el('rw-pad rw-btn', ui, label); b.style.right = x + 'px'; b.style.bottom = y + 'px';
      b.onpointerdown = e => { e.preventDefault(); pressed[act] = true; };
    });
  }

  start.onclick = () => { take(); if (!touch) canvas.requestPointerLock?.()?.catch?.(() => {}); };
  const GAME = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyF'];
  addEventListener('keydown', e => {
    if (!GAME.includes(e.code) && !e.code.startsWith('Shift')) return;
    e.preventDefault(); take(); keys.add(e.code);
    if (!e.repeat) { if (e.code === 'Space') pressed.roll = true; if (e.code === 'KeyF') pressed.heavy = true; }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; return; }
    take();
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {});
    if (e.button === 0) pressed.attack = true;
    if (e.button === 2) pressed.parry = true;
  });
  addEventListener('mousemove', e => {
    if (document.pointerLockElement !== canvas) return;
    turn(e.movementX * 0.0024, e.movementY * 0.0018);
  });
  addEventListener('pointermove', e => {
    if (e.pointerId !== look.id) return;
    turn((e.clientX - look.x) * 0.006, (e.clientY - look.y) * 0.004); look.x = e.clientX; look.y = e.clientY;
  });
  addEventListener('pointerup', e => { if (e.pointerId === look.id) look.id = null; });
  function turn(dx, dy) { state.yaw -= dx; state.pitch = Math.max(-0.05, Math.min(0.6, state.pitch + dy)); state.idle = 0; }

  state.update = dt => {
    state.idle += dt;
    if (!state.on) return;
    const k = (a, b) => keys.has(a) || keys.has(b) ? 1 : 0;
    let f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stick.y;
    let r = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x;
    const n = Math.hypot(f, r);
    if (n > 1) { f /= n; r /= n; }
    if (n < 0.15) f = r = 0;
    // forward = (sin yaw, cos yaw), right of the camera = (-cos yaw, sin yaw)
    const s = Math.sin(state.yaw), c = Math.cos(state.yaw);
    const C = sim.control;
    C.mx = f * s - r * c; C.mz = f * c + r * s;
    C.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(stick.x, stick.y) > 0.95;
    for (const a in pressed) if (pressed[a]) { C[a] = true; pressed[a] = false; }
  };
  return state;
}