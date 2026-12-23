// Overlay panels and on-screen buttons. No game rules here.
import { TANKS, LEVELS } from './levels.js';

const CSS = `
.rf{position:fixed;font:14px/1.4 system-ui,sans-serif;color:#f2efe6;user-select:none;-webkit-user-select:none;touch-action:none}
.rf-card{left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,92vw);max-height:92vh;overflow:auto;padding:20px 22px;background:rgba(18,20,16,.82);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.14);border-radius:16px;text-align:center;z-index:5}
.rf-card h1{margin:0 0 4px;font-size:30px;letter-spacing:.12em;text-transform:uppercase}
.rf-card p{margin:6px 0;opacity:.78;font-size:13px}
.rf-row{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:10px 0}
.rf button{font:inherit;color:inherit;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:8px 12px;cursor:pointer;touch-action:none}
.rf button.on{background:#b5651d;border-color:#e08a3a}
.rf button.go{background:#8c2f1c;font-size:17px;padding:10px 28px}
.rf-pad{display:grid;gap:8px;background:none}
.rf-pad button{width:62px;height:62px;padding:0;border-radius:50%;background:rgba(18,20,16,.55);font-size:19px}
.rf-pad button.go{padding:0;font-size:14px;background:rgba(140,47,28,.85)}
.rf-left{left:14px;bottom:96px;grid-template-columns:repeat(2,126px);padding:10px;border-radius:16px;background:rgba(18,20,16,.6);border:1px solid rgba(255,255,255,.14)}
.rf-pad.rf-left button{width:126px;height:62px;border-radius:12px;font-size:14px;white-space:nowrap;font-weight:600;background:rgba(181,101,29,.75)}
.rf-pad.rf-left button:active{background:#e08a3a}
.rf-pad.rf-left button:disabled{background:rgba(255,255,255,.1);opacity:.45;cursor:default}
.rf-fuel{grid-column:1/-1;font-size:13px;text-align:center}
.rf-bar{height:8px;margin-top:4px;border-radius:4px;background:rgba(255,255,255,.18);overflow:hidden}
.rf-bar i{display:block;height:100%;background:#ffb02e}
.rf-right{right:14px;bottom:76px;grid-template-columns:repeat(3,62px)}
.rf-banner{left:50%;top:96px;transform:translateX(-50%);text-align:center;pointer-events:none;text-shadow:0 1px 4px #000,0 0 14px #000;font-size:15px;white-space:nowrap}
.rf-banner b{display:block;font-size:22px;letter-spacing:.08em;text-transform:uppercase}
.rf [hidden],.rf[hidden]{display:none!important}
@media(max-width:760px){.rf-left{bottom:76px;grid-template-columns:repeat(2,84px)}.rf-pad.rf-left button{width:84px;white-space:normal}.rf-right{bottom:148px;grid-template-columns:repeat(2,62px)}}
`;

const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };

const button = (parent, label, click, cls = '') => {
  const b = el('button', cls, parent, label);
  b.onclick = () => { b.blur(); click(b); };
  return b;
};

// A button that reports whether it is being held.
const hold = (parent, label, name, held, tapped, title) => {
  const b = el('button', '', parent, label);
  b.title = title;
  b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); held.add(name); tapped.add(name); };
  b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => held.delete(name);
  b.oncontextmenu = (e) => e.preventDefault();
  return b;
};

export function createMenu({ start, watch, fire, glass }) {
  el('style', '', document.head, CSS);
  const held = new Set(), tapped = new Set(), choice = { level: 0, tank: 1 };

  const card = el('div', 'rf rf-card', document.body);
  const banner = el('div', 'rf rf-banner', document.body);
  const left = el('div', 'rf rf-pad rf-left', document.body), right = el('div', 'rf rf-pad rf-right', document.body);
  // a tap can press and release between two frames, so it is also noted in `tapped`
  const pad = (side, label, name, title) => hold(side, label, name, held, tapped, title);
  const gauge = el('div', 'rf-fuel', left), words = el('span', '', gauge), fill = el('i', '', el('div', 'rf-bar', gauge));
  const drives = [pad(left, '▼ Back (S)', 'back', 'Reverse (S)'), pad(left, '▲ Forward (W)', 'forward', 'Drive forward (W)')];
  pad(right, '▲', 'up', 'Raise gun (↑)'); pad(right, '＋', 'more', 'More power (E)'); button(right, '🔭', glass).title = 'Binoculars (C)';
  pad(right, '▼', 'down', 'Lower gun (↓)'); pad(right, '－', 'less', 'Less power (Q)'); button(right, 'FIRE', fire, 'go').title = 'Fire (Space)';
  left.hidden = right.hidden = true;

  const row = () => el('div', 'rf-row', card);
  const pick = (items, key) => {
    const r = row();
    const all = items.map((label, i) => button(r, label, () => { choice[key] = i; all.forEach((b, j) => b.classList.toggle('on', j === i)); note(); }, i === choice[key] ? 'on' : ''));
    return all;
  };
  let noteEl = null, levels = null;
  const note = () => { if (noteEl) noteEl.textContent = TANKS[choice.tank].blurb + ' · ' + TANKS[choice.tank].hp + ' armour, ' + TANKS[choice.tank].gas + ' fuel. ' + LEVELS[choice.level].hint; };

  function main(resume) {
    card.hidden = false; card.textContent = '';
    el('h1', '', card, 'Ridgefire');
    el('p', '', card, 'Drag down on the landscape to draw power, sideways to swing the turret, and let go to fire. Raise or lower the gun with the wheel or ↑ ↓. Drive with W S. Binoculars: C.');
    pick(TANKS.map((t) => t.name), 'tank');
    levels = pick(LEVELS.map((l, i) => i + 1 + '. ' + l.name), 'level');
    noteEl = el('p', '', card); note();
    const r = row();
    if (resume === true) button(r, 'Resume', () => { card.hidden = true; });
    button(r, 'Start battle', () => { card.hidden = true; start(choice.level, choice.tank); }, 'go');
    button(r, 'Watch the bots', () => { card.hidden = true; watch(); });
  }

  function result(won, level, detail) {
    card.hidden = false; card.textContent = '';
    el('h1', '', card, won ? 'Victory' : 'Knocked out');
    el('p', '', card, detail);
    const r = row(), next = (level + 1) % LEVELS.length;
    if (won) button(r, 'Next level', () => { choice.level = next; card.hidden = true; start(next, choice.tank); }, 'go');
    button(r, won ? 'Play again' : 'Try again', () => { card.hidden = true; start(level, choice.tank); }, won ? '' : 'go');
    button(r, 'Menu', main);
  }

  main();
  return {
    held, tapped, choice, main, result,
    get open() { return !card.hidden; },
    close() { card.hidden = true; },
    fuel(gas, max, blocked) {
      const text = gas <= 0 ? 'Out of fuel' : blocked ? 'Blocked. Try the other way' : 'Drive · fuel for ' + Math.ceil(gas) + ' m';
      if (words.textContent !== text) words.textContent = text;
      fill.style.width = (100 * gas) / max + '%';
      for (const b of drives) if (b.disabled !== gas <= 0) { b.disabled = gas <= 0; held.delete('back'); held.delete('forward'); }
    },
    pads(on) { left.hidden = right.hidden = !on; },
    banner(title, sub = '') {
      const key = title + '|' + sub;
      if (banner.dataset.key === key) return;
      banner.dataset.key = key; banner.textContent = '';
      if (title) el('b', '', banner, title);
      if (sub) el('span', '', banner, sub);
    },
    hideAll() { card.hidden = true; left.hidden = right.hidden = true; banner.textContent = ''; banner.dataset.key = ''; },
  };
}
