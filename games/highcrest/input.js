// The only control: the gas. Space / Up / W, or hold the on-screen pedal (mouse or touch).
export function bindInput(sim) {
  const held = new Set();
  const apply = () => sim.setGas(held.size > 0);
  const press = (id) => { held.add(id); apply(); };
  const release = (id) => { held.delete(id); apply(); };
  const KEYS = ['Space', 'ArrowUp', 'KeyW'];
  addEventListener('keydown', (e) => { if (!KEYS.includes(e.code)) return; e.preventDefault(); if (!e.repeat) press(e.code); });
  addEventListener('keyup', (e) => { if (!KEYS.includes(e.code)) return; e.preventDefault(); release(e.code); });
  addEventListener('blur', () => { held.clear(); apply(); });
  const pedal = document.getElementById('hc-pedal');
  pedal.addEventListener('pointerdown', (e) => { e.preventDefault(); pedal.setPointerCapture(e.pointerId); press('p' + e.pointerId); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pedal.addEventListener(type, (e) => release('p' + e.pointerId));
  pedal.addEventListener('contextmenu', (e) => e.preventDefault());
  // the shell's time-warp and reroll buttons have no place in a race
  for (const b of document.querySelectorAll('button')) if (['1×', '4×', '16×', 'New world'].includes(b.textContent)) b.style.display = 'none';
}
