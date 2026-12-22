// Lettering for any game: shop signs and billboards as textured quads that light up at night.
// Words are drawn into one canvas atlas, so every sign in the world shares one material.
import * as THREE from 'three';
import { texture, uv, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { night } from './forge.js';

const COLS = 4, ROWS = 8;
const STYLES = [['#1d3a2c', '#e9e2cc'], ['#6d1f1c', '#f1e6d0'], ['#161616', '#e8c56a'], ['#e8e2d2', '#22201d'], ['#1c2b4a', '#dfe6ee'], ['#d9a92a', '#1d1a15'], ['#3a3a3a', '#ffffff'], ['#b63a2a', '#ffffff']];
export const WORDS = ['DELI · GROCERY', 'PIZZA', 'PHARMACY', 'BAGELS', 'HARDWARE', 'COFFEE', 'LAUNDROMAT', 'BOOKS', 'DINER', 'FLOWERS', 'SHOE REPAIR', 'WINE & SPIRITS', 'BAKERY', 'NOODLE BAR', 'BARBER', '99¢ PLUS', 'CAMERAS', 'OPTICAL', 'TAILOR', 'RECORDS', 'DUMPLINGS', 'NAILS & SPA', 'CHECK CASHING', 'LUGGAGE', 'OYSTER HOUSE', 'TRATTORIA', 'PAWN · GOLD', 'NEWSSTAND', 'TATTOO', 'HOTEL MARLOW', 'KILN COLA', 'TIDEWATER TIMES'];

export class Signs {
  count = WORDS.length;
  parts = [];
  /** A w x h quad showing word i, centred on 'at', turned 'rot' radians about y (0 faces +z). */
  add(i, { at, rot = 0, w = 1, h = 0.2 }) {
    const g = new THREE.PlaneGeometry(w, h).toNonIndexed(), t = g.attributes.uv;
    const col = i % COLS, row = Math.floor(i / COLS) % ROWS;
    for (let k = 0; k < t.count; k++) t.setXY(k, (col + t.getX(k)) / COLS, 1 - (row + 1 - t.getY(k)) / ROWS);
    g.rotateY(rot).translate(...at);
    this.parts.push(g);
  }
  build() { return this.parts.length ? mergeGeometries(this.parts) : null; }
}

export function signMaterial() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const x = c.getContext('2d'), W = c.width / COLS, H = c.height / ROWS;
  WORDS.forEach((word, i) => {
    const px = (i % COLS) * W, py = Math.floor(i / COLS) * H, [bg, fg] = STYLES[(i * 5 + 3) % STYLES.length];
    x.fillStyle = bg; x.fillRect(px, py, W, H);
    x.strokeStyle = fg; x.lineWidth = 2; x.strokeRect(px + 5, py + 5, W - 10, H - 10);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = (i % 3 === 0 ? 'bold 38px Georgia, serif' : 'bold 36px "Arial Narrow", Arial, sans-serif');
    x.fillText(word, px + W / 2, py + H / 2 + 2, W - 20);
  });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.6 });
  const s = texture(map, uv());
  m.colorNode = vec3(s.rgb.mul(0.85));
  m.emissiveNode = s.rgb.mul(night).mul(1.1);
  return m;
}
