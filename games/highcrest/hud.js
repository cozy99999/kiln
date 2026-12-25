// Everything drawn over the picture: title card, race read-outs, speed dial, nitro bar, touch buttons, result.
import { LAPS, TOP } from './sim.js';
import { fitHud } from '../../engine/ui.js';

const CSS = `
#hc{position:fixed;inset:0;pointer-events:none;font-family:"Avenir Next Condensed","Bahnschrift","Arial Narrow",sans-serif;color:#fff;
  font-style:italic;text-transform:uppercase;letter-spacing:.02em;text-shadow:0 1px 10px #0009;user-select:none;-webkit-user-select:none}
#hc>*{position:absolute;transition:opacity .35s}
#hc.demo .race,#hc.done .race{opacity:0}
#hc .place{left:34px;top:22px;font-weight:800;font-size:92px;line-height:.9}
#hc .place small{font-size:30px;vertical-align:top;margin-left:2px;color:#ffb35c}
#hc .place i{font-size:24px;font-weight:600;opacity:.75;margin-left:8px}
#hc .order{left:38px;top:124px;font-size:16px;font-weight:600;line-height:1.55}
#hc .order div{display:flex;gap:9px;align-items:center;opacity:.8}
#hc .order b{width:13px;text-align:right}
#hc .order span{width:4px;height:15px;transform:skewX(-14deg)}
#hc .order .you{opacity:1;color:#ffcf8f}
#hc .order em{margin-left:auto;padding-left:12px;font-variant-numeric:tabular-nums;opacity:.75}
#hc .laps{right:36px;top:24px;text-align:right;font-weight:700;font-size:22px;line-height:1.3;font-variant-numeric:tabular-nums}
#hc .laps b{font-size:42px;font-weight:800}
#hc .laps small{font-size:15px;opacity:.75;display:block}
#hc .dial{right:26px;bottom:20px;width:250px;height:212px}
#hc .dial svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
#hc .dial .v{position:absolute;left:0;right:0;top:66px;text-align:center;font-size:78px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
#hc .dial .u{position:absolute;left:0;right:0;top:143px;text-align:center;font-size:15px;font-weight:600;opacity:.75}
#hc .big{left:0;right:0;top:20%;text-align:center;font-size:104px;font-weight:800;opacity:0;transform:scale(.8);transition:opacity .15s,transform .2s cubic-bezier(.2,1.6,.4,1)}
#hc .big.on{opacity:1;transform:none}
#hc .pop{left:0;right:0;top:38%;text-align:center;font-size:32px;font-weight:800;color:#ffcf8f;opacity:0;transform:translateY(16px);transition:opacity .15s,transform .2s}
#hc .pop.on{opacity:1;transform:none}
#hc .title{left:52px;top:44px;opacity:0;max-width:60vw}
#hc.demo .title{opacity:1}
#hc.demo .big,#hc.demo .pop{display:none}
#hc .title h1{font-size:min(88px,9vw);line-height:.82;margin:0;font-weight:800;letter-spacing:-.01em}
#hc .title h1 span{color:#ff8a3c}
#hc .title p{margin:16px 0 0;font-size:18px;font-weight:600;letter-spacing:.06em}
#hc button{pointer-events:auto;font:inherit;font-style:italic;color:#fff;border:0;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent}
#hc .go{margin-top:20px;background:#ff5a1f;font-size:26px;font-weight:800;padding:13px 40px;transform:skewX(-10deg);box-shadow:0 6px 34px #ff5a1f88;text-transform:uppercase}
#hc .go:hover,#hc .go:focus-visible{background:#ff7438;outline:2px solid #fff}
#hc .title a{pointer-events:auto;color:inherit}
#hc .credit{right:20px;bottom:10px;font-size:10px;font-style:normal;text-transform:none;letter-spacing:0;opacity:0;pointer-events:none}
#hc.demo .credit{opacity:.7;pointer-events:auto}
#hc .credit a{color:inherit}
#hc .result{left:50%;top:50%;transform:translate(-50%,-50%);min-width:430px;padding:28px 40px;background:linear-gradient(100deg,#0c1020e8,#1a1230d0);opacity:0;visibility:hidden}
#hc.done .result{opacity:1;visibility:visible}
#hc .result h2{margin:0;font-size:74px;line-height:1;font-weight:800;color:#ffb35c}
#hc .result table{width:100%;font-size:19px;font-weight:600;border-spacing:0 5px;margin-top:12px;font-variant-numeric:tabular-nums}
#hc .result td:last-child{text-align:right}
#hc .result .you{color:#ffcf8f}
#hc .result .sum{font-size:16px;opacity:.85;margin-top:10px}
#hc .pad{display:none}
body.hc-touch #hc:not(.demo):not(.done) .pad{display:block}
body.hc-touch #hc .dial{right:50%;transform:translateX(50%) scale(.7);transform-origin:50% 100%;bottom:6px}
#hc .pad button{position:absolute;width:88px;height:88px;border-radius:50%;background:#ffffff24;backdrop-filter:blur(5px);font-size:16px;font-weight:800;border:2px solid #ffffff55}
#hc .pad button:active,#hc .pad button.on{background:#ff5a1fbb}
#hc .left{left:20px;bottom:24px;width:210px;height:90px}
#hc .right{right:20px;bottom:24px;width:210px;height:190px}
@media (max-width:760px){#hc .order{display:none}#hc .place{font-size:64px;left:18px}#hc .laps{right:18px}#hc .big{font-size:60px}#hc .title{left:20px;bottom:40px;max-width:90vw}#hc .result{min-width:0;width:76vw;padding:20px}}
@media (prefers-reduced-motion:reduce){#hc .big,#hc .pop{transition:opacity .15s;transform:none}}
`;

export const clock = (t) => (t > 0 && isFinite(t) ? Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0') : '--:--.--');
const nth = (n) => (['', 'st', 'nd', 'rd'][n] ?? 'th');
const ARC = 'M 45 187 A 105 105 0 1 1 205 187';

export function createRaceHud() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const root = document.createElement('div');
  root.id = 'hc';
  root.className = 'demo';
  root.innerHTML =
    '<div class="race place"></div><div class="race order"></div><div class="race laps"></div>' +
    '<div class="race dial"><svg viewBox="0 0 250 212" fill="none">' +
    '<path d="' + ARC + '" stroke="#0007" stroke-width="13"/><path class="sp" d="' + ARC + '" pathLength="100" stroke="#fff" stroke-width="13" stroke-dasharray="0 200"/>' +
    '<path d="M 60 200 H 190" stroke="#0007" stroke-width="10"/><path class="ni" d="M 60 200 H 190" pathLength="100" stroke="#35d6ff" stroke-width="10" stroke-dasharray="0 200"/></svg>' +
    '<div class="v">0</div><div class="u">km/h</div></div>' +
    '<div class="big" role="status"></div><div class="pop"></div>' +
    '<div class="title"><h1>Highcrest<br><span>Run</span></h1><p class="keys">Arrows steer &nbsp; Space drift &nbsp; Shift nitro &nbsp; C camera</p><button class="go" data-hc="start">Race</button></div>' +
    '<div class="credit">Car model © 2024 Darmstadt Graphics Group GmbH, <a href="https://creativecommons.org/licenses/by/4.0/legalcode" target="_blank" rel="noopener">CC BY 4.0</a>, modified</div>' +
    '<div class="result"><div class="body"></div><button class="go" data-hc="start">Race again</button></div>' +
    '<div class="pad left"><button data-hc="left" style="left:0" aria-label="Steer left">◀</button><button data-hc="right" style="left:104px" aria-label="Steer right">▶</button></div>' +
    '<div class="pad right"><button data-hc="brake" style="left:0;bottom:0">Brake</button><button data-hc="drift" style="right:0;bottom:0">Drift</button><button data-hc="nitro" style="right:0;top:0">Nitro</button></div>';
  document.body.append(root);
  fitHud(root);
  const q = (s) => root.querySelector(s);
  const el = { place: q('.place'), order: q('.order'), laps: q('.laps'), v: q('.v'), sp: q('.sp'), ni: q('.ni'), big: q('.big'), pop: q('.pop'), body: q('.body') };
  const last = new Map();
  const put = (node, html) => { if (last.get(node) !== html) { last.set(node, html); node.innerHTML = html; } };
  let bigFor = 0, popFor = 0, slow = 0;

  return {
    root,
    say(text, seconds = 1.2) { el.big.textContent = text; el.big.classList.add('on'); bigFor = seconds; },
    pop(text, seconds = 1.3) { el.pop.textContent = text; el.pop.classList.add('on'); popFor = seconds; },
    update(sim, dt) {
      if ((bigFor -= dt) <= 0) el.big.classList.remove('on');
      if ((popFor -= dt) <= 0) el.pop.classList.remove('on');
      const me = sim.player(), done = sim.human && sim.phase === 'finished';
      root.classList.toggle('demo', !sim.human);
      root.classList.toggle('done', done);
      put(el.v, String(Math.round(me.v * 3.6)));
      el.sp.setAttribute('stroke-dasharray', Math.min(100, (me.v / (TOP * 1.24)) * 100).toFixed(1) + ' 200');
      el.sp.setAttribute('stroke', me.boosting ? '#35d6ff' : me.v > TOP * 0.86 ? '#ff7438' : '#fff');
      el.ni.setAttribute('stroke-dasharray', (me.nitro * 100).toFixed(1) + ' 200');
      if ((slow -= dt) > 0) return;
      slow = 0.1;
      const order = sim.standings(), at = sim.place();
      put(el.place, at + '<small>' + nth(at) + '</small><i>/ ' + order.length + '</i>');
      put(el.order, order.map((c, i) => {
        const gap = (c.p - me.p) / Math.max(20, me.v);
        return '<div class="' + (c === me ? 'you' : '') + '"><b>' + (i + 1) + '</b><span style="background:' + c.paint + '"></span>' + c.name +
          '<em>' + (c === me ? '' : (gap > 0 ? '+' : '−') + Math.abs(gap).toFixed(1)) + '</em></div>';
      }).join(''));
      const lapNow = Math.min(LAPS, Math.max(1, me.lap));
      put(el.laps, 'Lap <b>' + lapNow + '</b> / ' + LAPS + '<br>' + clock(sim.clock) + '<small>Best ' + clock(sim.best) + '</small><small>Style ' + Math.round(sim.style) + '</small>');
      if (done) {
        const p = sim.finalPlace || at;
        put(el.body, '<h2>' + (p === 1 ? 'You win' : p + nth(p) + ' place') + '</h2><table>' + order.map((c, i) =>
          '<tr class="' + (c === me ? 'you' : '') + '"><td>' + (i + 1) + '</td><td>' + c.name + '</td><td>' + (c.time ? clock(c.time) : 'racing') + '</td></tr>').join('') +
          '</table><div class="sum">Best lap ' + clock(sim.best) + ' &nbsp; Style ' + Math.round(sim.style) + ' &nbsp; Passes ' + sim.passes + '</div>');
      }
    },
  };
}
