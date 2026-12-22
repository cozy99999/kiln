// The hall: roofs, ornament, upper storey, doors, columns, plaque, side walls, side halls.
import * as THREE from 'three';
import { P, M, sheet, panel, tube } from './kit.js';
import { roof, TOP, LOWER } from './roof.js';
import { scroll, dragon, finial, flowers, gilt, bracket } from './ornaments.js';

/** Box from a pixel rectangle on depth plane z, extending 'depth' back from it. */
export function slab(F, x0, y0, x1, y1, z, depth, color, o = {}) {
  const [ax, ay] = P(x0, y1, z), [bx, by] = P(x1, y0, z);
  F.box(bx - ax, by - ay, depth, color, { ...o, at: [(ax + bx) / 2, ay, z - depth / 2] });
}
const framed = (ctx, W, H, bg, edge, b) => { ctx.fillStyle = edge; ctx.fillRect(0, 0, W, H); ctx.fillStyle = bg; ctx.fillRect(b, b, W - 2 * b, H - 2 * b); };
function lattice(ctx, x, y, w, h, step, color = '#c99a3a') {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = '#2a0d08'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = color; ctx.lineWidth = step * 0.14;
  for (let k = -h; k < w + h; k += step) { ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + k + h, y + h); ctx.moveTo(x + k, y); ctx.lineTo(x + k - h, y + h); ctx.stroke(); }
  ctx.restore();
}
const panelPx = (scene, x0, y0, x1, y1, z, draw, o) => { const [ax, ay] = P(x0, y1, z), [bx, by] = P(x1, y0, z); return panel(scene, bx - ax, by - ay, [(ax + bx) / 2, (ay + by) / 2, z], draw, o); };

function door(ctx, W, H) {
  framed(ctx, W, H, '#8f2015', '#5e130c', W * 0.07);
  lattice(ctx, W * 0.16, H * 0.06, W * 0.68, H * 0.5, W * 0.13);
  ctx.strokeStyle = '#d2a640'; ctx.lineWidth = W * 0.035;
  for (const [y, h] of [[0.06, 0.5], [0.61, 0.08], [0.73, 0.22]]) ctx.strokeRect(W * 0.16, H * y, W * 0.68, H * h);
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.84, W * 0.2, H * 0.065, 0, 0, 6.3); ctx.stroke();
}

export function hall(M3, scene, R) {
  const { F, T, G } = M3;
  roof(M3, R, TOP);
  roof(M3, R, LOWER);
  // enclose the back and sides so orbiting never shows through the hall
  const shell = { mat: 'concrete', tile: 2.5 };
  F.box(31, 7.6, 0.5, '#a9a49b', { ...shell, at: [0, 0, -9] });
  for (const x of [-14.7, 14.7]) F.box(0.5, 7.6, 5.4, '#a9a49b', { ...shell, at: [x, 0, -6.3] });

  // roof ornament
  const top = (px) => { const o = Math.abs(px - 1105); return o < 195 ? 325 - o / 195 * 7 : o < 315 ? 318 - (o - 195) / 120 * 13 : o < 395 ? 305 - (o - 315) / 80 * 25 : 280 - (o - 395) / 25 * 5; };
  const band = Array.from({ length: 43 }, (_, i) => 600 + i * 1010 / 42);
  sheet(T, [band.map((x) => P(x, top(x) + 46, -3.15)), band.map((x) => P(x, top(x) - 2, -3.2))], '#1d3f8a');
  flowers(F, 610, 1600, top, -3.0, R);
  for (const d of [-1, 1]) {
    const q = (o, py, dz = 0) => P(1105 + d * o, py, -3.0 + dz);
    const horn = [q(285, 310), q(350, 292), q(395, 272), q(425, 245), q(437, 218), q(428, 204), q(418, 210)];
    tube(F, horn, M(10, -3), '#ece7da', { seg: 30, sides: 8, taper: 0.7 });
    tube(F, [q(300, 326), q(365, 308), q(410, 286), q(436, 252), q(444, 232)], M(7, -3), '#24468f', { seg: 24, taper: 0.5 });
  }
  dragon(G, 915, 278, -3.1, 1, R);
  dragon(G, 1295, 278, -3.1, -1, R);
  finial(F, G, 1105, -3.0);
  for (const d of [-1, 1]) {
    scroll(F, 1105 + d * 718, 222, 0.6, d, 90, R);
    scroll(F, 1105 + d * 420, 300, -3.0, d, 58, R);
    scroll(F, 1105 + d * 1022, 486, 2.0, d, 105, R);
    scroll(F, 1105 + d * 505, 582, -1.6, d, 50, R);
  }

  // upper storey
  slab(F, 410, 440, 1800, 610, -2.3, 0.5, '#4a130e', { mat: 'wood' });
  for (let x = 450; x < 1760; x += 62) slab(F, x, 525, x + 50, 578, -2.2, 0.1, '#1c2430', { gloss: true });
  for (let x = 450; x < 1760; x += 15.5) slab(F, x, 525, x + 2.5, 578, -2.15, 0.08, '#7c2015');
  slab(F, 420, 548, 1790, 551, -2.12, 0.08, '#7c2015');
  for (let x = 447; x < 1780; x += 62) slab(F, x, 522, x + 7, 590, -2.05, 0.15, '#a02a1a');
  slab(F, 420, 516, 1790, 526, -1.9, 0.3, '#a02a1a');
  slab(F, 420, 500, 1790, 516, -1.8, 0.3, '#c99a2e');
  gilt(G, 440, 462, 1770, 500, -1.75, R, 1.1);
  for (const o of [-640, -520, -165, 165, 520, 640]) {
    const [x, y] = P(1105 + o, 610, -1.5);
    F.cyl(0.2, 0.22, M(165, -1.5), '#9c2416', { at: [x, y, -1.5], seg: 14 });
    bracket(F, G, 1105 + o, 468, -1.4, R);
  }

  // body: dark interior, frames, doors
  slab(F, 570, 690, 1645, 1112, -2.2, 0.4, '#160806');
  slab(F, 570, 686, 1645, 712, 0.1, 0.5, '#8e2015', { mat: 'wood' });
  slab(F, 570, 712, 1645, 742, 0.05, 0.4, '#c99a2e');
  gilt(G, 590, 692, 1630, 738, 0.15, R, 1.2);
  slab(F, 575, 796, 1640, 812, 0.2, 0.3, '#8e2015');
  const bays = [590, 695, 800, 905, 1020, 1190, 1305, 1410, 1515, 1630];
  for (const x of bays) slab(F, x - 7, 712, x + 7, 1112, 0.15, 0.4, '#a12517', { mat: 'wood' });
  for (let i = 0; i < bays.length - 1; i++) {
    const a = bays[i] + 7, b = bays[i + 1] - 7;
    panelPx(scene, a, 742, b, 796, 0.02, (c, W, H) => { framed(c, W, H, '#8f2015', '#d2a640', 3); lattice(c, 6, 6, W - 12, H - 12, H * 0.3); });
    // doors stand open: folded leaves seen edge-on, a dim hall behind
    for (const [l, r] of [[a, a + 13], [b - 13, b]]) panelPx(scene, l, 812, r, 1110, -0.2, door);
    for (let x = a + 24; x < b - 14; x += 26) slab(F, x, 815, x + 4, 1112, -1.95, 0.08, '#3a140e');
    if (i % 2 === 0) slab(F, a + 24, 870, b - 24, 1040, -2.0, 0.1, '#2b1a0c');
    if (i % 2 === 0) gilt(G, a + 30, 880, b - 30, 990, -1.9, R, 0.5);
  }
  // low swing gates with spiked bars and painted panels
  for (const cx of [748, 1462]) {
    for (let k = -4; k <= 4; k++) {
      const top = 952 + Math.abs(k) * 7;
      slab(F, cx + k * 11 - 2.5, top, cx + k * 11 + 2.5, 1040, 0.45, 0.1, '#b12a1a');
      G.ball(M(4, 0.4), '#d6a634', { at: P(cx + k * 11, top, 0.4), detail: 1 });
    }
    slab(F, cx - 50, 995, cx + 50, 1002, 0.5, 0.1, '#b12a1a');
    slab(F, cx - 50, 1032, cx + 50, 1110, 0.45, 0.15, '#9a2416');
    for (const x of [cx - 45, cx + 4]) {
      slab(F, x, 1040, x + 41, 1100, 0.48, 0.05, '#2a4f9a');
      slab(F, x + 6, 1046, x + 35, 1094, 0.5, 0.05, '#8e2015');
      gilt(G, x + 10, 1052, x + 31, 1088, 0.52, R, 2.5);
    }
  }

  // altar glimpsed inside
  gilt(G, 1030, 850, 1180, 960, -1.9, R, 0.8);
  slab(F, 1040, 980, 1170, 1060, -1.5, 0.8, '#6e170f');
  for (const x of [1045, 1165]) G.ball(0.22, '#ffb04a', { at: P(x, 880, -1.2), glow: 1 });

  // plaque
  panelPx(scene, 968, 710, 1252, 792, 0.75, (c, W, H) => {
    framed(c, W, H, '#c9972e', '#7a1c10', H * 0.09);
    c.strokeStyle = '#f0d070'; c.lineWidth = H * 0.035; c.strokeRect(H * 0.13, H * 0.13, W - H * 0.26, H * 0.74);
    c.fillStyle = '#17100a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold ' + H * 0.6 + 'px "Kaiti TC", "STKaiti", "Songti TC", serif';
    [...'殿寶雄大'].forEach((ch, i) => c.fillText(ch, W * (0.2 + i * 0.2), H * 0.53));
  }, { rough: 0.35, metal: 0.35 });

  // stone columns with gilt couplets
  const couplets = ['慈雲廣被群生樂', '佛日增輝照大千', '法輪常轉度迷津', '法水長流萬物春'];
  [572, 920, 1300, 1645].forEach((px, i) => {
    const [x, y] = P(px, 1112, 1.6), h = M(400, 1.6);
    F.cyl(M(17, 1.6), M(18, 1.6), h, '#a9a69e', { at: [x, y, 1.6], seg: 20, mat: 'stone', tile: 2 });
    F.cyl(M(22, 1.6), M(29, 1.6), 0.45, '#8c8982', { at: [x, y, 1.6], seg: 16, mat: 'stone' });
    panelPx(scene, px - 13, 775, px + 13, 1060, 2.0, (c, W, H) => {
      framed(c, W, H, '#3b332c', '#b98f35', W * 0.08);
      c.fillStyle = '#e6bc55'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = 'bold ' + W * 0.72 + 'px "Kaiti TC", "STKaiti", "Songti TC", serif';
      [...couplets[i]].forEach((ch, k) => c.fillText(ch, W / 2, H * (k + 0.6) / 7.2));
    }, { rough: 0.45, metal: 0.2 });
  });
  for (const px of [558, 915, 1305, 1660, 1862]) bracket(F, G, px, 702, 1.6, R);

  // stone side walls with round windows, small red screens
  for (const [a, b] of [[385, 570], [1645, 1830]]) {
    slab(F, a, 700, b, 1112, 0.1, 0.7, '#aeaaa1', { mat: 'concrete', tile: 2.5 });
    for (const y of [770, 830, 940, 1000, 1060]) slab(F, a, y, b, y + 3, 0.12, 0.05, '#77736b');
    slab(F, a, 735, b, 752, 0.3, 0.4, '#8e2015');
    panelPx(scene, a + 8, 752, b - 8, 800, 0.14, (c, W, H) => {
      framed(c, W, H, '#d8d2c2', '#1f3d78', H * 0.12);
      for (let i = 0; i < 90; i++) { c.fillStyle = ['#3d6b58', '#8a4b3a', '#40568a', '#a88a4a'][i % 4]; c.beginPath(); c.ellipse(W * (0.06 + 0.88 * R()), H * (0.25 + 0.5 * R()), 2 + R() * 7, 2 + R() * 4, R() * 3, 0, 6.3); c.fill(); }
    });
    const [x, y] = P((a + b) / 2, 880, 0.2), r = M(62, 0.2);
    F.add(new THREE.TorusGeometry(r, 0.13, 8, 36), '#6f6b64', { at: [x, y, 0.2], mat: 'stone' });
    panel(scene, r * 1.95, r * 1.95, [x, y, 0.16], (c, W) => {
      c.beginPath(); c.arc(W / 2, W / 2, W / 2, 0, 6.3); c.clip();
      lattice(c, 0, 0, W, W, W * 0.13, '#8b867c');
    });
  }
  // side halls
  for (const d of [-1, 1]) {
    const cx = 1105 + d * 1010;
    // wall closing the slot between the main hall's stone pier and the side hall
    slab(F, cx - d * 300 - 140, 690, cx - d * 300 + 140, 1112, -3.7, 0.5, '#a9a49b', { mat: 'concrete', tile: 2.5 });
    roof(M3, R, { cx, zE: -2, zT: -6, pitch: 24, soffit: 2,
      eave: [[0, 692], [180, 688], [270, 668], [340, 610]], top: [[0, 596], [180, 602], [270, 590], [340, 610]] });
    slab(F, cx - 300, 690, cx + 300, 1112, -3.6, 0.6, '#a9a49b', { mat: 'concrete', tile: 2.5 });
    for (let k = -2; k <= 2; k++) slab(F, cx + k * 120 - 9, 690, cx + k * 120 + 9, 1112, -3.4, 0.3, '#9c2416');
    for (let k = -2; k < 2; k++) panelPx(scene, cx + k * 120 + 25, 780, cx + k * 120 + 95, 1080, -3.55, door);
    gilt(G, cx - 290, 700, cx + 290, 735, -3.3, R, 0.8);
    scroll(F, cx - d * 330, 615, -3, -d, 70, R);
    scroll(F, cx + d * 330, 615, -3, d, 70, R);
  }
}
