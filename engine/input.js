// One "is it held?" input for keys and an on-screen button, for touch and desktop alike.
//   const gas = holdInput({ label: 'GAS', keys: ['Space', 'ArrowUp'] });   then read gas.held each tick
export function holdInput({ label, keys = ['Space'], side = 'right' }) {
  const down = new Set();
  const state = { get held() { return down.size > 0; } };
  const b = document.createElement('button');
  b.textContent = label;
  b.style.cssText = `position:fixed;bottom:84px;${side}:24px;width:112px;height:112px;border-radius:50%;border:2px solid #fff8;background:#0009;color:#fff;font:700 20px system-ui;z-index:20;touch-action:none;user-select:none;-webkit-user-select:none`;
  const set = (id, on) => { if (on) down.add(id); else down.delete(id); b.style.background = down.size ? '#c62828' : '#0009'; };
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); set('p' + e.pointerId, true); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, (e) => set('p' + e.pointerId, false));
  addEventListener('keydown', (e) => { if (keys.includes(e.code)) { e.preventDefault(); set(e.code, true); } });
  addEventListener('keyup', (e) => { if (keys.includes(e.code)) set(e.code, false); });
  addEventListener('blur', () => { down.clear(); set('', false); });
  document.body.appendChild(b);
  return state;
}
