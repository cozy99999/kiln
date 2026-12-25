// Lettering for any game: shop signs and billboards as textured quads that light up at night.
// Words are drawn into one canvas atlas, so every sign in the world shares one material.
import * as THREE from 'three';
import { texture, uv, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { night } from './forge.js';

const COLS = 4;
const STYLES = [['#1d3a2c', '#e9e2cc'], ['#6d1f1c', '#f1e6d0'], ['#161616', '#e8c56a'], ['#e8e2d2', '#22201d'], ['#1c2b4a', '#dfe6ee'], ['#d9a92a', '#1d1a15'], ['#3a3a3a', '#ffffff'], ['#b63a2a', '#ffffff']];
export const WORDS = ['DELI · GROCERY', 'PIZZA', 'PHARMACY', 'BAGELS', 'HARDWARE', 'COFFEE', 'LAUNDROMAT', 'BOOKS', 'DINER', 'FLOWERS', 'SHOE REPAIR', 'WINE & SPIRITS', 'BAKERY', 'NOODLE BAR', 'BARBER', '99¢ PLUS', 'CAMERAS', 'OPTICAL', 'TAILOR', 'RECORDS', 'DUMPLINGS', 'NAILS & SPA', 'CHECK CASHING', 'LUGGAGE', 'OYSTER HOUSE', 'TRATTORIA', 'PAWN · GOLD', 'NEWSSTAND', 'TATTOO', 'HOTEL MARLOW', 'KILN COLA', 'TIDEWATER TIMES'];

export class Signs {
  parts = [];
  /** words: your own names (sponsors, shops); pass the same list to signMaterial. */
  constructor(words = WORDS) { this.count = words.length; this.rows = Math.ceil(words.length / COLS); }
  /** A w x h quad showing word i, centred on 'at', turned 'rot' radians about y (0 faces +z). */
  add(i, { at, rot = 0, w = 1, h = 0.2 }) {
    const g = new THREE.PlaneGeometry(w, h).toNonIndexed(), t = g.attributes.uv;
    const col = i % COLS, row = Math.floor(i / COLS) % this.rows;
    for (let k = 0; k < t.count; k++) t.setXY(k, (col + t.getX(k)) / COLS, 1 - (row + 1 - t.getY(k)) / this.rows);
    g.rotateY(rot).translate(...at);
    this.parts.push(g);
  }
  build() { return this.parts.length ? mergeGeometries(this.parts) : null; }
}

/** styles: [background, lettering] pairs; font: CSS font for a 64 px tall cell; aspect: cell width / height; glow: brightness at night. */
export function signMaterial(words = WORDS, { styles = STYLES, font, aspect = 4, cell = 64, border = true, glow = 1.1 } = {}) {
  const ROWS = Math.ceil(words.length / COLS);
  const c = document.createElement('canvas');
  c.width = COLS * cell * aspect; c.height = ROWS * cell;
  const x = c.getContext('2d'), W = c.width / COLS, H = c.height / ROWS;
  const u = cell / 64;
  words.forEach((word, i) => {
    const px = (i % COLS) * W, py = Math.floor(i / COLS) * H, [bg, fg] = styles === STYLES ? STYLES[(i * 5 + 3) % STYLES.length] : styles[i % styles.length];
    x.fillStyle = bg; x.fillRect(px, py, W, H);
    if (border) { x.strokeStyle = fg; x.lineWidth = 2 * u; x.strokeRect(px + 5 * u, py + 5 * u, W - 10 * u, H - 10 * u); }
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.save(); x.translate(px + W / 2, py + H / 2 + 2 * u); x.scale(u, u);
    x.font = font ?? (i % 3 === 0 ? 'bold 38px Georgia, serif' : 'bold 36px "Arial Narrow", Arial, sans-serif');
    x.fillText(word, 0, 0, W / u - 20); x.restore();
  });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.6 });
  const s = texture(map, uv());
  m.colorNode = vec3(s.rgb.mul(0.85));
  m.emissiveNode = s.rgb.mul(night).mul(glow);
  return m;
}
