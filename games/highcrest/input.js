// Steering, gas, brake, drift, nitro: keys, touch buttons or a gamepad, all through sim.setInput.
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake', Space: 'drift', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro', Enter: 'start',
};
export function bindInput(sim, { onStart } = {}) {
  const held = new Map();                       // source (key or finger) -> action
  let touch = false;
  const on = (a) => { for (const v of held.values()) if (v === a) return true; return false; };
  const apply = () => sim.setInput({
    steer: (on('right') ? 1 : 0) - (on('left') ? 1 : 0),
    gas: on('gas') || (touch && !on('brake')),  // on a phone the gas is automatic
    brake: on('brake'), drift: on('drift'), nitro: on('nitro'),
  });
  const press = (id, action) => { held.set(id, action); apply(); if (sim.start()) onStart?.(); };
  const release = (id) => { held.delete(id); apply(); };
  addEventListener('keydown', (e) => { const a = KEYS[e.code]; if (!a || e.metaKey || e.ctrlKey) return; e.preventDefault(); touch = false; if (!e.repeat) press(e.code, a); });
  addEventListener('keyup', (e) => { if (KEYS[e.code]) release(e.code); });
  addEventListener('blur', () => { held.clear(); apply(); });
  for (const b of document.querySelectorAll('[data-hc]')) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); b.setPointerCapture(e.pointerId);
      if (e.pointerType === 'touch') { touch = true; document.body.classList.add('hc-touch'); }
      press('p' + e.pointerId, b.dataset.hc);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, (e) => release('p' + e.pointerId));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  // a gamepad, read once a frame; it only takes over while it is being used
  let padOn = false;
  return function poll() {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((g) => g && g.connected);
    if (!pad) return;
    const x = Math.abs(pad.axes[0]) > 0.12 ? pad.axes[0] : 0, b = (i) => pad.buttons[i]?.value ?? 0;
    const used = x !== 0 || pad.buttons.some((k) => k.value > 0.1);
    if (used) { padOn = true; if ((b(0) || b(7) || b(9)) && sim.start()) onStart?.(); }
    if (padOn && !held.size) sim.setInput({ steer: x, gas: b(7) > 0.1 || b(0) > 0, brake: b(6) > 0.1, drift: b(2) > 0 || b(5) > 0, nitro: b(1) > 0 || b(4) > 0 });
    if (!used) padOn = false;
  };
}
