// Third-person shooter HUD: compass tape, world markers, squad bars, weapon block, reticle.
// DOM only, over the canvas; game views feed it plain data each frame.
import * as THREE from 'three';
import { fitHud } from './ui.js';

const CSS = `
.tk{position:fixed;inset:0;pointer-events:none;user-select:none;color:#f2efe4;font:600 12px/1.2 'DIN Condensed','Bahnschrift','Oswald','Arial Narrow',system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;text-shadow:0 1px 3px rgba(0,0,0,.85);overflow:hidden}
.tk div{position:absolute;box-sizing:border-box}
.tk-compass{left:50%;top:10px;transform:translateX(-50%)}
.tk-obj{left:50%;top:48px;transform:translateX(-50%);white-space:nowrap;font-size:19px;color:#ffd75a;padding:5px 60px 6px;background:linear-gradient(90deg,transparent,rgba(8,10,12,.62) 22%,rgba(8,10,12,.62) 78%,transparent)}
.tk-obj:empty{display:none}
.tk-call{left:50%;top:25%;transform:translate(-50%,-50%) scale(1);white-space:nowrap;text-align:center;font-size:44px;font-style:italic;letter-spacing:.04em;color:#ffd75a;opacity:0;text-shadow:0 0 18px rgba(255,120,20,.65),0 2px 5px #000}
.tk-call small{display:block;font-size:17px;font-style:normal;color:#f2efe4;letter-spacing:.14em}
.tk-call.on{animation:tk-call 1.5s ease-out}
@keyframes tk-call{0%{opacity:0;transform:translate(-50%,-50%) scale(1.9)}10%{opacity:1;transform:translate(-50%,-50%) scale(.96)}16%{transform:translate(-50%,-50%) scale(1)}72%{opacity:1}100%{opacity:0;transform:translate(-50%,-64%) scale(1)}}
.tk-mark{left:0;top:0;width:0;height:0}
.tk-mark i{position:absolute;left:-7px;top:-7px;width:14px;height:14px;transform:rotate(45deg);border:2px solid var(--c);background:rgba(0,0,0,.28)}
.tk-mark b{position:absolute;top:11px;left:0;transform:translateX(-50%);white-space:nowrap;color:var(--c);font-size:12px}
.tk .tk-squad{left:18px;bottom:16px;width:230px}
.tk .tk-man{position:relative;margin-top:7px;padding:4px 8px 6px;background:linear-gradient(90deg,rgba(8,10,12,.62),rgba(8,10,12,0));border-left:3px solid var(--c)}
.tk .tk-man span{display:flex;justify-content:space-between;color:var(--c)}
.tk .tk-hp{position:relative;height:5px;margin-top:4px;background:rgba(255,255,255,.16)}
.tk .tk-hp i{position:absolute;left:0;top:0;bottom:0;background:#f2efe4}
.tk .tk-man.low .tk-hp i{background:#ff5a3c}
.tk .tk-man.me .tk-hp{height:9px}
.tk .tk-man:not(.me){width:180px;font-size:10px}
.tk .tk-weapon{right:18px;bottom:16px;width:220px;padding:7px 10px 9px;text-align:right;background:linear-gradient(270deg,rgba(8,10,12,.66),rgba(8,10,12,0));border-right:3px solid #ffd75a}
.tk .tk-weapon div{position:static}
.tk-ammo{font-size:40px;line-height:1;letter-spacing:.02em;font-variant-numeric:tabular-nums}
.tk-ammo small{font-size:15px;opacity:.7;margin-left:6px}
.tk .tk-pips{display:flex;justify-content:flex-end;gap:3px;margin-top:5px;min-height:11px}
.tk .tk-pips i{width:5px;height:11px;background:#f2efe4}
.tk .tk-pips i.nade{width:9px;height:9px;transform:rotate(45deg);margin:1px 2px;background:#ffd75a}
.tk .tk-pips i.stim{width:11px;height:11px;border-radius:50%;background:#7fe08a}
.tk .tk-pips i.off{opacity:.2}
.tk .tk-pips em{font-style:normal;font-size:10px;opacity:.65;margin-right:6px}
.tk .tk-top{left:18px;top:14px;padding:3px 26px 4px 8px;background:linear-gradient(90deg,rgba(8,10,12,.62),rgba(8,10,12,0));border-left:3px solid #ffd75a;font-size:13px}
.tk .tk-news{left:18px;top:50px;width:380px}
.tk .tk-news div{position:relative;margin-top:3px;text-transform:none;letter-spacing:.02em;font-weight:600;font-size:16px;padding:4px 30px 5px 10px;width:max-content;max-width:380px;background:linear-gradient(90deg,rgba(8,10,12,.66),rgba(8,10,12,0));transition:opacity .6s}
.tk-ret{left:50%;top:50%;width:0;height:0}
.tk-ret i{position:absolute;background:#f2efe4;box-shadow:0 0 2px #000}
.tk-ret .h{width:8px;height:2px;top:-1px}.tk-ret .v{width:2px;height:8px;left:-1px}
.tk-ret .d{width:2px;height:2px;left:-1px;top:-1px}
.tk-ret.hit .d{width:12px;height:12px;left:-6px;top:-6px;background:none;box-shadow:none;border:2px solid #ff5a3c;transform:rotate(45deg)}
.k-tactical .k-top,.k-tactical .k-log{display:none}
.tk b[hidden]{display:none}
.k-tactical.k-quiet .k-bar{left:auto;right:12px;transform:none}
.k-tactical .k-bar{top:10px;bottom:auto;right:12px;opacity:.6;font-size:11px;padding:4px}
@media(max-width:760px){.tk .tk-squad{transform:scale(.72);transform-origin:left bottom}.tk .tk-weapon{transform:scale(.72);transform-origin:right bottom}.tk .tk-news{display:none}}
`;

const el = (cls, parent, tag = 'div') => { const e = document.createElement(tag); if (cls) e.className = cls; parent.appendChild(e); return e; };
const text = (e, s) => { if (e.textContent !== s) e.textContent = s; };
const pips = (row, n, max, cls) => {
  while (row.querySelectorAll('i').length < max) el(cls, row, 'i');
  row.querySelectorAll('i').forEach((p, i) => p.classList.toggle('off', i >= n));
};
const CARDINAL = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const KIND = { objective: '#ffd75a', extract: '#6fd8ff', threat: '#ff5a3c', ally: '#8fe39a' };

/** data: { from:{x,z}, objective, status, markers:[{x,y,z,kind,label}], squad:[{name,hp,me,color}],
 *  weapon:{name,ammo,mag,mags,reloading}, grenades, stims, reticle:{show,spread} } */
export function createTacticalHud(engine) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  engine.hud.root.classList.add('k-tactical');
  const root = el('tk', document.body);
  fitHud(root);
  const callout = el('tk-call', root);
  callout.append('', document.createElement('small'));
  const compass = el('tk-compass', root, 'canvas'); compass.style.position = 'absolute';
  const CW = 440, CH = 34; compass.width = CW * 2; compass.height = CH * 2; compass.style.width = CW + 'px'; compass.style.height = CH + 'px';
  const g = compass.getContext('2d'); g.scale(2, 2);
  const obj = el('tk-obj', root), top = el('tk-top', root), newsBox = el('tk-news', root), squad = el('tk-squad', root), weapon = el('tk-weapon', root);
  const wName = el('', weapon), ammo = el('tk-ammo', weapon), ammoN = el('', ammo, 'span'), ammoM = el('', ammo, 'small');
  const row = (label) => { const r = el('tk-pips', weapon); el('', r, 'em').textContent = label; return r; };
  const magRow = row('mags'), nadeRow = row('grenade'), stimRow = row('stim');
  const ret = el('tk-ret', root);
  const arms = ['h', 'h', 'v', 'v'].map((c) => el(c, ret, 'i')); el('d', ret, 'i');
  const marks = [], men = [], v = new THREE.Vector3(), dir = new THREE.Vector3();
  let hitTimer = 0;

  function drawCompass(heading, from, markers) {
    g.clearRect(0, 0, CW, CH);
    const span = 70, px = (deg) => CW / 2 + deg / span * (CW / 2);
    const wrap = (d) => ((d % 360) + 540) % 360 - 180;
    g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 3; g.textAlign = 'center';
    for (let a = 0; a < 360; a += 5) {
      const d = wrap(a - heading); if (Math.abs(d) > span) continue;
      g.globalAlpha = 1 - (d / span) ** 4;
      g.fillStyle = '#f2efe4';
      const major = a % 45 === 0;
      g.fillRect(px(d) - 0.75, 20, 1.5, major ? 8 : a % 15 === 0 ? 6 : 3);
      if (major) { g.font = '700 13px "DIN Condensed","Arial Narrow",sans-serif'; g.fillText(CARDINAL[a / 45], px(d), 15); }
      else if (a % 15 === 0) { g.font = '10px "DIN Condensed","Arial Narrow",sans-serif'; g.fillText(a, px(d), 15); }
    }
    g.globalAlpha = 1;
    for (const m of markers) {
      const d = Math.max(-span, Math.min(span, wrap(Math.atan2(m.x - from.x, from.z - m.z) * 180 / Math.PI - heading)));
      g.fillStyle = KIND[m.kind] || KIND.objective;
      g.beginPath(); g.moveTo(px(d), 34); g.lineTo(px(d) - 5, 28); g.lineTo(px(d), 22); g.lineTo(px(d) + 5, 28); g.fill();
    }
    g.fillStyle = '#ffd75a'; g.fillRect(CW / 2 - 1, 0, 2, 4);
  }

  return {
    root,
    news(message) {
      const d = el('', newsBox); d.textContent = message;
      newsBox.prepend(d);
      while (newsBox.children.length > 3) newsBox.lastChild.remove();
      setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 700); }, 9000);
    },
    /** Big centre-screen callout, e.g. call('Multi kill', 'x12'). */
    call(line, sub = '') {
      callout.firstChild.data = line; callout.lastChild.textContent = sub;
      callout.classList.remove('on'); void callout.offsetWidth; callout.classList.add('on');
    },
    hit() { ret.classList.add('hit'); clearTimeout(hitTimer); hitTimer = setTimeout(() => ret.classList.remove('hit'), 110); },
    update(data) {
      const cam = engine.camera, zoom = +root.style.zoom || 1, W = innerWidth / zoom, H = innerHeight / zoom;
      cam.updateMatrixWorld();
      cam.getWorldDirection(dir);
      const heading = (Math.atan2(dir.x, -dir.z) * 180 / Math.PI + 360) % 360;
      drawCompass(heading, data.from, data.markers);
      text(obj, data.objective); text(top, data.status);

      while (marks.length < data.markers.length) { const m = el('tk-mark', root); el('', m, 'i'); el('', m, 'b'); marks.push(m); }
      const placed = [];
      marks.forEach((node, i) => {
        const m = data.markers[i]; node.hidden = !m; if (!m) return;
        v.set(m.x, m.y, m.z).applyMatrix4(cam.matrixWorldInverse);
        const behind = v.z > -0.1;
        v.applyMatrix4(cam.projectionMatrix);
        let x = v.x, y = v.y;
        if (behind) { x = -x; y = -1; if (Math.abs(x) < 1) x = x < 0 ? -1 : 1; }
        x = Math.max(-0.9, Math.min(0.9, x)); y = Math.max(-0.7, Math.min(0.68, y));
        // the lower corners hold the squad and weapon blocks
        if (Math.abs(x) > 0.55) y = Math.max(y, -0.4);
        // labels that would sit on an earlier one step aside; the diamond stays
        const px = x * W / 2, py = y * H / 2;
        node.lastChild.hidden = placed.some(([a, b]) => Math.abs(a - px) < 105 && Math.abs(b - py) < 20);
        if (!node.lastChild.hidden) placed.push([px, py]);
        node.style.transform = `translate(${((x + 1) / 2 * W).toFixed(1)}px,${((1 - y) / 2 * H).toFixed(1)}px)`;
        node.style.setProperty('--c', KIND[m.kind] || KIND.objective);
        text(node.lastChild, `${m.label} ${Math.round(Math.hypot(m.x - data.from.x, m.z - data.from.z))}m`);
      });

      data.squad.forEach((s, i) => {
        let man = men[i];
        if (!man) { const box = el('tk-man', squad); const head = el('', box, 'span'); man = men[i] = { box, name: el('', head, 'b'), state: el('', head, 'b'), bar: el('', el('tk-hp', box), 'i') }; }
        man.box.classList.toggle('me', !!s.me); man.box.classList.toggle('low', s.hp < 35);
        man.box.style.setProperty('--c', s.color);
        text(man.name, s.name); text(man.state, s.hp <= 0 ? 'down' : s.me ? String(Math.ceil(s.hp)) : '');
        man.bar.style.width = Math.max(0, Math.min(100, s.hp)) + '%';
      });

      const w = data.weapon;
      text(wName, w.name); text(ammoN, w.reloading ? '--' : String(w.ammo)); text(ammoM, w.reloading ? 'reloading' : '/ ' + w.mag);
      ammo.style.color = !w.reloading && w.ammo <= w.mag * 0.25 ? '#ff5a3c' : '';
      pips(magRow, w.mags, Math.max(w.mags, w.maxMags), '');
      pips(nadeRow, data.grenades, Math.max(data.grenades, 4), 'nade');
      pips(stimRow, data.stims, Math.max(data.stims, 4), 'stim');

      ret.hidden = !data.reticle.show;
      const gap = 5 + data.reticle.spread * 14;
      arms[0].style.left = -gap - 8 + 'px'; arms[1].style.left = gap + 'px';
      arms[2].style.top = -gap - 8 + 'px'; arms[3].style.top = gap + 'px';
    },
  };
}
