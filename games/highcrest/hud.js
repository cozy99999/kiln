// Race read-outs and the pedal. Display only.
import { LAPS, pace } from './sim.js';

const CSS = `
.hc{position:fixed;font-family:system-ui,sans-serif;color:#fff;text-shadow:0 1px 4px #000a;pointer-events:none;user-select:none}
.hc-box{background:#0b1020b0;border-radius:14px;padding:10px 16px;backdrop-filter:blur(6px)}
#hc-race{left:14px;top:14px;min-width:150px}
#hc-race b{font-size:40px;font-style:italic;line-height:1}
#hc-race small{opacity:.75}
#hc-order{right:14px;top:14px;font-size:14px;min-width:140px;font-variant-numeric:tabular-nums}
#hc-order div{display:flex;gap:8px;align-items:center}
#hc-order i{width:8px;height:14px;border-radius:2px;display:inline-block}
#hc-order .you{font-weight:800;color:#8fd0ff}
#hc-big{left:0;right:0;top:17%;text-align:center;font-size:84px;font-weight:900;font-style:italic}
#hc-big.demo{top:auto;bottom:24px;right:420px;text-shadow:0 2px 6px #000c}
#hc-big span{display:block;font-size:19px;font-style:normal;font-weight:600}
#hc-pedal{position:fixed;right:22px;bottom:70px;width:132px;height:168px;border-radius:26px;border:3px solid #fff9;background:#15803dd0;color:#fff;
 font:800 26px system-ui;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:pointer;box-shadow:0 8px 30px #0008}
#hc-pedal small{display:block;font:600 11px system-ui;opacity:.85}
#hc-pedal.down{transform:translateY(4px) scale(.97);filter:brightness(1.25)}
#hc-speed{right:176px;bottom:74px;font-size:44px;font-weight:800;font-style:italic;text-align:right;font-variant-numeric:tabular-nums}
#hc-speed small{font-size:13px;font-style:normal;display:block;opacity:.8}
@media (max-width:900px){#hc-big.demo{right:0;bottom:250px}}
@media (max-width:620px){#hc-order{display:none}#hc-big{font-size:58px}}`;

const clock = (t) => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');
const nth = (n) => n + (['st', 'nd', 'rd'][n - 1] || 'th');

export function createRaceHud() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const make = (tag, id, cls) => { const e = document.createElement(tag); e.id = id; if (cls) e.className = cls; document.body.appendChild(e); return e; };
  const race = make('div', 'hc-race', 'hc hc-box'), order = make('div', 'hc-order', 'hc hc-box'), big = make('div', 'hc-big', 'hc');
  const speed = make('div', 'hc-speed', 'hc'), pedal = make('button', 'hc-pedal');
  const put = (el, html) => { if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } };
  let flash = 0, message = '';

  return {
    say(text, seconds = 1.4) { message = text; flash = seconds; },
    update(sim, dt) {
      const me = sim.player(), list = sim.standings();
      flash -= dt;
      put(race, '<b>' + nth(sim.place()) + '</b> <small>of ' + list.length + '</small><br>LAP ' + Math.max(1, Math.min(LAPS, me.lap)) + ' / ' + LAPS +
        '<br><small>' + clock(Math.max(0, me.done ? me.time : sim.clock)) + (sim.best ? ' &nbsp;best ' + clock(sim.best) : '') + '</small>');
      put(order, list.map((c, i) => '<div class="' + (c.you ? 'you' : '') + '">' + (i + 1) + '<i style="background:' + c.paint + '"></i>' + c.name + '</div>').join(''));
      put(speed, Math.round(me.v * 3.6) + '<small>km/h' + (me.draft > 0.5 ? ' · SLIPSTREAM' : '') + '</small>');

      // the pedal doubles as the pace note: green = keep it pinned, amber = get ready, red = lift
      const state = sim.phase !== 'race' ? 0 : pace(me.p, me.v);
      pedal.style.background = ['#15803dd0', '#d97706e0', '#dc2626f0'][state];
      pedal.classList.toggle('down', sim.gas);
      put(pedal, ['GAS', 'READY', 'LIFT!'][state] + '<small>hold · or Space</small>');

      let text = '';
      if (!sim.human) text = '<span style="font-size:34px;font-weight:900;font-style:italic">HIGHCREST RUN</span><span>demo lap running — press GAS to take the wheel<br>hold to accelerate, let go when the pedal turns red. Steering is done for you.</span>';
      else if (sim.phase === 'countdown') text = sim.clock > -3 ? String(Math.ceil(-sim.clock)) : '';
      else if (sim.phase === 'finished') text = (sim.place() === 1 ? 'YOU WIN' : nth(sim.place()) + ' PLACE') + '<span>time ' + clock(me.time) + ' · best lap ' + clock(Math.min(...me.lapTimes)) + ' · crashes ' + sim.crashes + '<br>press gas to race again</span>';
      else if (flash > 0) text = message;
      big.classList.toggle('demo', !sim.human);
      put(big, text);
    },
  };
}
