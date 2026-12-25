// The on-screen display: ink-brush bars, the title card, and the calls ("Perfect parry") at the centre.
import * as THREE from 'three';
import { fitHud } from '../../engine/ui.js';

const JP = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif';
const el = (cls, parent, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.append(d); return d; };
// a dry brush stroke: straight along the middle, ragged at the ends
const stroke = (seed, n = 26) => {
  const r = (i) => { const s = Math.sin(i * 91.7 + seed * 13.1) * 43758.5; return s - Math.floor(s); }, up = [], down = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, end = Math.max(0, 1 - Math.min(u, 1 - u) * 14);
    up.push(`${(u * 100).toFixed(1)}% ${(r(i) * 12 + end * 26 * r(i + 50)).toFixed(0)}%`);
    down.unshift(`${(u * 100 - end * 3 * r(i + 9)).toFixed(1)}% ${(100 - r(i + 99) * 14 - end * 30 * r(i + 70)).toFixed(0)}%`);
  }
  return `polygon(${[...up, ...down].join(',')})`;
};

const CSS = `
.rw-root{position:fixed;inset:0;pointer-events:none;z-index:4;color:#f6ead6;font-family:Georgia,${JP};text-shadow:0 1px 10px #0009}
.rw-root>*{transition:opacity .5s}
.rw-title{position:absolute;left:6%;top:15%;display:flex;gap:26px;align-items:flex-start}
.rw-title b{font:600 118px/1.02 ${JP};writing-mode:vertical-rl;color:#fff6e6;text-shadow:0 0 34px #2a100899,0 2px 4px #0006}
.rw-title h1{font:400 50px/1 Georgia,serif;letter-spacing:.24em;margin:14px 0 14px}
.rw-title p{font:italic 19px/1.5 Georgia,serif;margin:0;opacity:.94;max-width:330px}
.rw-title i{display:block;width:54px;height:54px;margin-top:24px;background:#b3261b;border-radius:7px;font:600 23px/54px ${JP};text-align:center;color:#fbe9d2;text-shadow:none;transform:rotate(-3deg);box-shadow:0 2px 10px #0005}
.rw-me{position:absolute;left:34px;bottom:30px;width:350px}
.rw-me span{font:400 15px Georgia,serif;letter-spacing:.2em;opacity:.95}
.rw-bar{position:relative;height:20px;margin-top:7px}
.rw-bar>*{position:absolute;inset:0;transform-origin:left}
.rw-bar .ink{background:#120c0ad9;inset:-4px -7px}
.rw-bar .late{background:#f3d9a4}
.rw-bar .now{background:linear-gradient(#d8432f,#a01d14)}
.rw-me.low .now{animation:rw-low .7s infinite alternate}
@keyframes rw-low{to{filter:brightness(1.7)}}
.rw-goal{position:absolute;left:34px;top:28px}
.rw-goal b{display:block;font:400 21px Georgia,serif;letter-spacing:.06em}
.rw-goal span{font:italic 16px Georgia,serif;opacity:.9}
.rw-boss{position:absolute;left:50%;bottom:34px;width:620px;margin-left:-310px;text-align:center}
.rw-boss span{font:400 20px Georgia,${JP};letter-spacing:.16em}
.rw-boss .rw-bar{height:15px}
.rw-call{position:absolute;left:0;right:0;top:25%;text-align:center;opacity:0}
.rw-call b{display:block;font:600 58px/1.1 ${JP};letter-spacing:.08em}
.rw-call span{font:400 23px Georgia,serif;letter-spacing:.24em;text-transform:uppercase}
.rw-call.go{animation:rw-call 1.25s both}
@keyframes rw-call{0%{opacity:0;transform:scale(1.5)}10%{opacity:1;transform:none}70%{opacity:1}100%{opacity:0;transform:translateY(-14px)}}
.rw-foe{position:absolute;width:74px;height:7px;margin:0 0 0 -37px}
.rw-foe u{position:absolute;inset:0;background:#120c0acc;outline:1px solid #0004}
.rw-foe s{position:absolute;inset:1px;background:#d8432f;transform-origin:left}
.rw-box{position:absolute;left:0;right:0;height:11%;background:#080504;transition:transform .7s cubic-bezier(.2,.8,.2,1)!important}
.rw-box.t{top:0;transform:translateY(-101%)}.rw-box.b{bottom:0;transform:translateY(101%)}
.rw-root.film .rw-box{transform:none}
.rw-card{position:absolute;left:0;right:0;top:59%;text-align:center;opacity:0}
.rw-card.on{opacity:1}
.rw-card b{display:block;font:600 104px/1.1 ${JP};letter-spacing:.1em;text-shadow:0 0 40px #000b}
.rw-card span{display:block;font:400 26px Georgia,serif;letter-spacing:.3em;margin-top:10px;text-transform:uppercase}
.rw-card em{display:block;font:italic 18px Georgia,serif;margin-top:14px;opacity:.95}
.rw-card.dead b{color:#e8402c}
.rw-root:not(.live) .rw-live{opacity:0}
.rw-root.live .rw-title{opacity:0}
.rw-root.film .rw-live{opacity:0}`;

const BAR = (seed) => `<div class="ink" style="clip-path:${stroke(seed)}"></div><div style="clip-path:${stroke(seed + 1)}"><div class="late" style="position:absolute;inset:0;transform-origin:left"></div><div class="now" style="position:absolute;inset:0;transform-origin:left"></div></div>`;

export function createHud(engine) {
  const css = document.createElement('style'); css.textContent = CSS; document.head.append(css);
  const root = document.createElement('div'); root.className = 'rw-root'; document.body.append(root);
  fitHud(root);
  el('rw-title', root, '<b>葦風</b><div><h1>REEDWIND</h1><p>One blade. Seven bandits.<br>A warlord waiting in the ring.</p><i>葦</i></div>');
  const foeBars = [...Array(6)].map(() => { const d = el('rw-foe rw-live', root, '<u></u><s></s>'); d.style.display = 'none'; return d; });
  const goal = el('rw-goal rw-live', root, '<b></b><span></span>');
  const me = el('rw-me rw-live', root, `<span>RONIN</span><div class="rw-bar">${BAR(3)}</div>`);
  const boss = el('rw-boss rw-live', root, `<span>黒鉄 &nbsp;KUROGANE, THE WARLORD</span><div class="rw-bar">${BAR(8)}</div>`);
  const call = el('rw-call', root, '<b></b><span></span>');
  el('rw-box t', root); el('rw-box b', root);
  const card = el('rw-card', root, '<b></b><span></span><em></em>');

  const bar = (box) => {
    const late = box.querySelector('.late'), now = box.querySelector('.now');
    let shown = 1, wait = 0, last = 1;
    return (k, dt) => {
      k = Math.max(0, Math.min(1, k));
      if (k < last - 0.001) wait = 0.45;
      last = k; wait -= dt;
      shown = k > shown ? k : wait > 0 ? shown : Math.max(k, shown - dt * 0.7);
      now.style.transform = `scaleX(${k})`; late.style.transform = `scaleX(${shown})`;
    };
  };
  const mine = bar(me), theirs = bar(boss), v = new THREE.Vector3();
  let film = 0, cardT = 0;

  const show = (big, sub, small, { dead = false, secs = 3, bars = false } = {}) => {
    const [b, s, e] = card.children;
    b.textContent = big; s.textContent = sub; e.textContent = small || '';
    card.className = `rw-card on${dead ? ' dead' : ''}`; cardT = secs; film = bars ? secs : 0;
  };
  return {
    // the short call at the centre: kanji over a plain word
    call(kanji, word, color = '#fff3dc') {
      const [b, s] = call.children;
      b.textContent = kanji; s.textContent = word; call.style.color = color;
      call.classList.remove('go'); void call.offsetWidth; call.classList.add('go');
    },
    show,
    clear() { cardT = film = 0; },
    // s: { live, hp, foes, phase, me }
    update(dt, s) {
      cardT -= dt; film -= dt;
      root.classList.toggle('live', s.live);
      root.classList.toggle('film', film > 0 && s.live);
      if (cardT <= 0 || !s.live) card.classList.remove('on');
      mine(s.hp, dt); me.classList.toggle('low', s.hp < 0.3);
      const alive = s.foes.filter((f) => f.state !== 'dead'), chief = s.foes.find((f) => f.kind === 'boss');
      const duel = s.phase === 'duel' && chief && chief.hp > 0;
      boss.style.opacity = duel ? '' : 0;
      if (chief) theirs(chief.hp / chief.max, dt);
      const men = alive.filter((f) => f.kind !== 'boss').length;
      goal.children[0].textContent = s.phase === 'won' ? 'The road is quiet again' : duel ? 'Defeat the warlord' : 'Follow the road to the shrine';
      goal.children[1].textContent = s.phase === 'won' || duel ? '' : `${men} bandit${men === 1 ? '' : 's'} left`;
      const near = alive.filter((f) => f.kind !== 'boss' && f.hp < f.max && Math.hypot(f.x - s.me.x, f.z - s.me.z) < 16);
      foeBars.forEach((d, i) => {
        const f = near[i];
        if (!f) { d.style.display = 'none'; return; }
        v.set(f.x, s.height(f.x, f.z) + 2.05, f.z).project(engine.camera);
        const on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
        d.style.display = on ? '' : 'none';
        d.style.left = `${(v.x * 0.5 + 0.5) * 100}%`; d.style.top = `${(0.5 - v.y * 0.5) * 100}%`;
        d.lastChild.style.transform = `scaleX(${Math.max(0, f.hp / f.max)})`;
      });
    },
  };
}
