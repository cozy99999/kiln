// Minimal HUD: stat tiles, a news ticker, buttons.
const CSS = `
.k-ui{position:fixed;font:13px/1.35 system-ui,sans-serif;color:#eef3fa;pointer-events:none;user-select:none}
.k-ui>*{pointer-events:auto}
.k-panel{background:rgba(14,22,36,.66);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.1);border-radius:14px}
.k-top{left:14px;top:14px;display:flex;gap:18px;padding:10px 16px;flex-wrap:wrap;max-width:calc(100vw - 60px)}
.k-stat b{display:block;font-size:19px;font-variant-numeric:tabular-nums}
.k-stat span{opacity:.62;font-size:10px;letter-spacing:.08em;text-transform:uppercase}
.k-bar{right:14px;bottom:14px;display:flex;gap:6px;padding:8px}
.k-bar button{background:rgba(255,255,255,.08);color:inherit;border:0;border-radius:8px;padding:7px 11px;cursor:pointer;font:inherit}
.k-bar button.on{background:#2f7ff0}
.k-log{left:14px;bottom:14px;padding:10px 14px;width:290px}
.k-log div:nth-child(n+2){opacity:.55}
@media(max-width:760px){.k-log{display:none}}
/* corner layout for close third-person games: the character owns the top and middle of the frame */
.k-corners .k-top{top:auto;bottom:14px;flex-wrap:nowrap;gap:13px;padding:7px 12px}
.k-corners .k-stat b{font-size:14px;white-space:nowrap}
.k-corners .k-stat span{font-size:9px}
.k-corners .k-log{bottom:auto;top:14px;background:rgba(14,22,36,.4)}
/* quiet: the game draws its own HUD; the shell's buttons wait behind one small gear */
.k-quiet .k-top,.k-quiet .k-log{display:none}
.k-quiet .k-bar{right:auto;left:50%;top:10px;bottom:auto;transform:translateX(-50%);padding:0;background:none;border:0;backdrop-filter:none;opacity:.45;transition:opacity .2s}
.k-quiet .k-bar.open,.k-quiet .k-bar:hover{opacity:1}
.k-quiet .k-bar button{padding:5px 9px;background:rgba(10,14,24,.6)}
.k-quiet .k-bar button.on{background:#2f7ff0}
.k-quiet .k-bar:not(.open) button:not(.k-gear){display:none}
`;
const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; parent?.appendChild(e); return e; };

/** Grows a game's own HUD with the window, so it reads the same on a laptop and on a projector. */
export function fitHud(root, [w, h] = [1440, 810]) {
  const fit = () => { root.style.zoom = Math.max(1, Math.min(innerWidth / w, innerHeight / h)).toFixed(3); };
  addEventListener('resize', fit);
  fit();
}

export class Hud {
  constructor() {
    el('style', '', document.head).textContent = CSS;
    const root = el('div', 'k-ui', document.body);
    this.root = root;
    this.top = el('div', 'k-panel k-ui k-top', root);
    this.log = el('div', 'k-panel k-ui k-log', root);
    this.bar = el('div', 'k-panel k-ui k-bar', root);
    this.log.hidden = true;
    this.cells = new Map();
  }
  /** Stats bottom left and news top left, for a camera that keeps a character mid-frame. */
  corners() { this.root.classList.add('k-corners'); }
  /** For a game with its own HUD: hides the panels and folds the buttons behind a gear at the top centre. */
  quiet() {
    this.root.classList.add('k-quiet');
    const gear = el('button', 'k-gear'); gear.textContent = '⚙'; gear.title = 'Options';
    gear.onclick = () => { this.bar.classList.toggle('open'); gear.blur(); };
    this.bar.prepend(gear);
  }
  stats(obj) {
    for (const [label, value] of Object.entries(obj)) {
      let c = this.cells.get(label);
      if (!c) { const box = el('div', 'k-stat', this.top); c = el('b', '', box); el('span', '', box).textContent = label; this.cells.set(label, c); }
      if (c.textContent !== String(value)) c.textContent = value;
    }
  }
  news(text) {
    this.log.hidden = false;
    el('div', '', null).textContent = text;
    const d = el('div', ''); d.textContent = text;
    this.log.prepend(d);
    while (this.log.children.length > 4) this.log.lastChild.remove();
  }
  button(label, onClick) { const b = el('button', '', this.bar); b.textContent = label; b.onclick = () => onClick(b); return b; }
}
