// The six cars on the grid: a textured model with its own paint, number, lamps, light trails and nitro flame each.
import * as THREE from 'three';
import { loadHero } from '../../engine/hero.js';
import { contactShadow, createRibbon, draped, glowMap, poolMaterial } from '../../engine/trails.js';
import heroGlb from './assets/car-hero.glb';
import rivalGlb from './assets/car-rival.glb';
import { glossMap } from '../../engine/gloss.js';

const ACCENT = { '#c80f1e': '#ff5a1f', '#e8e9ec': '#4fc3ff', '#f2a50f': '#ff9a1a', '#0fae8c': '#25ffd0', '#15181d': '#ff2a6d', '#5b35d6': '#a06bff' };

function decal(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshPhysicalMaterial({ map: t, transparent: true, roughness: 0.35, clearcoat: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
}

/** A rear wing on two stays, end plates and a light bar: the cup kit every car wears. */
function kit(car, accent) {
  const dark = new THREE.MeshPhysicalMaterial({ color: '#0b0c0f', roughness: 0.35, metalness: 0.3, clearcoat: 0.6 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; car.body.add(o); return o; };
  const foil = new THREE.Shape(); // the section of the wing, nose forward
  foil.moveTo(0.17, 0); foil.quadraticCurveTo(0.1, -0.035, -0.17, 0.045); foil.quadraticCurveTo(0.08, 0.03, 0.17, 0);
  const wing = new THREE.ExtrudeGeometry(foil, { depth: 1.74, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.87);
  add(wing, dark, -1.72, 1.13, 0);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.42, 0.2, 0.018), dark, -1.72, 1.12, s * 0.88);
    const stay = add(new THREE.BoxGeometry(0.1, 0.3, 0.022), dark, -1.66, 0.99, s * 0.42); stay.rotation.z = -0.25;
  }
  const bar = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1420').multiplyScalar(1.6) });
  add(new THREE.BoxGeometry(0.02, 0.018, 1.7), bar, -1.9, 1.19, 0).castShadow = false; // the wing's trailing edge
  return bar;
}

const dark = new THREE.Color('#2b2e36');
/** The model's yellow show rims become dark forged metal. */
function tweak(m) {
  if (!m.color) return;
  if (m.emissiveMap) { m.emissiveMap = null; m.emissive.set(0); } // the model ships with its showroom's light baked in: yellow at night
  const hsl = m.color.getHSL({});
  if (/^rim/i.test(m.name) || (hsl.s > 0.6 && hsl.h > 0.08 && hsl.h < 0.2)) { m.color.copy(dark); m.metalness = 0.9; m.roughness = 0.28; m.envMapIntensity = 4; }
}

export async function createRacers(scene, sim) {
  const lamps = { head: /Headlight/i, brake: /Brakelight/i, signal: /Signallight/i };
  const glows = { head: '#dfeaff', brake: '#ff1420', signal: '#ff8a1c' };
  const soft = glossMap({ gain: 3, left: '#9fd8ff', right: '#ffc0d2' }); // strong colours blotch a pale or yellow car
  const paint = /^Paint 1/i;
  const [hero, rival] = await Promise.all([loadHero(heroGlb, { paint, lamps, glass: /^Glass$/i, gloss: glossMap(), tweak, glows }), loadHero(rivalGlb, { paint, lamps, glass: /^Glass$/i, gloss: soft, tweak, glows })]);
  const halo = glowMap(64, 2.6);
  const beam = (() => { // two lobes thrown up the road
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d'), d = g.createImageData(128, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 128; i++) {
      const v = 1 - j / 255, x = (i - 63.5) / 64, wide = 0.2 + v * 0.62;
      let a = 0;
      for (const s of [-0.13, 0.13]) a += Math.exp(-(((x - s - s * v) / wide) ** 2) * 3.2);
      a *= Math.min(1, v * 9) * (1 - v) ** 1.5 * 0.75 * Math.min(1, (1 - Math.abs(x)) * 5);
      const k = (j * 128 + i) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = 255 * Math.min(1, a); d.data[k + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    return new THREE.CanvasTexture(c);
  })();
  const beamMat = poolMaterial({ map: beam, color: new THREE.Color(1.25, 1.4, 1.65) });
  const flame = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 32;
    const g = c.getContext('2d'), d = g.createImageData(128, 32);
    for (let j = 0; j < 32; j++) for (let i = 0; i < 128; i++) {
      const u = i / 127, y = Math.abs(j - 15.5) / 16, w = 0.75 * (1 - u) ** 0.7 * (0.85 + 0.15 * Math.sin(u * 40));
      const a = Math.max(0, 1 - y / Math.max(0.02, w)) ** 1.4 * (1 - u) ** 0.8, k = (j * 128 + i) * 4;
      d.data[k] = 255 * Math.min(1, a * a * 1.2 + a * 0.15); d.data[k + 1] = 255 * Math.min(1, a * a * 1.1 + a * 0.3); d.data[k + 2] = 255 * Math.min(1, a * 1.3); d.data[k + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();

  return sim.cars.map((c, i) => {
    const accent = ACCENT[c.paint] ?? '#4fc3ff';
    const car = (c.you ? hero : rival).spawn({ paint: c.paint, metal: c.paint === '#e8e9ec' ? 0.35 : 0.72 });
    car.root.rotation.order = 'YZX';
    const bar = kit(car, accent);
    // sponsor strip and name across the tail, race number on the doors
    const number = [7, 23, 46, 5, 88, 1][i % 6];
    const round = decal(256, 256, (g, w) => {
      g.font = 'italic 900 170px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 16; g.strokeStyle = 'rgba(6,7,10,.9)'; g.strokeText(number, w / 2, w / 2 + 8); g.fillStyle = '#fff'; g.fillText(number, w / 2, w / 2 + 8);
    });
    const wingName = decal(512, 64, (g, w, h) => { g.fillStyle = accent; g.fillRect(0, 0, w, h); g.fillStyle = '#07080b'; g.font = 'italic 900 50px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.you ? 'KILN RACING' : c.name, w / 2, h / 2 + 4); });
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.15), wingName);
    label.position.set(-1.725, 1.172, 0); label.rotation.order = 'YXZ'; label.rotation.set(-Math.PI / 2, -Math.PI / 2, 0);
    car.body.add(label);
    for (const z of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), round);
      door.position.set(0.05, 0.62, z * 1.0); door.rotation.y = z > 0 ? 0 : Math.PI; car.body.add(door);
    }
    // beams on the road, a glow under the sills, halos on the lamps
    const beams = new THREE.Mesh(new THREE.PlaneGeometry(11, 30, 4, 15).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(17, 0.05, 0), beamMat);
    beams.renderOrder = 2; car.root.add(beams);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 4.2).rotateX(-Math.PI / 2).translate(0.2, 0.06, 0), poolMaterial({ color: new THREE.Color(accent).multiplyScalar(c.you ? 2.2 : 1.5) }));
    under.renderOrder = 2; car.root.add(under, contactShadow(5.6, 2.9));
    const glow = (x, y, z, size, color, gain) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: new THREE.Color(color).multiplyScalar(gain), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
      s.position.set(x, y, z); s.scale.setScalar(size); s.renderOrder = 4; car.body.add(s); return s;
    };
    const heads = [-0.74, 0.74].map((z) => glow(2.12, 0.62, z, 0.5, '#cfe4ff', 0.8));
    const tails = [-0.72, 0.72].map((z) => glow(-1.93, 0.78, z, 0.5, '#ff1a22', 0.9));
    const jets = [-0.34, 0.34].map((z) => {
      const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ map: flame, color: new THREE.Color(1.5, 2.2, 5), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
      for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.26).translate(0.5, 0, 0), m); b.rotation.x = r; b.renderOrder = 4; g.add(b); }
      g.rotation.y = Math.PI; g.position.set(-1.92, 0.34, z); g.visible = false; car.body.add(g); return g;
    });
    const trails = [-0.72, 0.72].map(() => createRibbon(scene, { points: 48, color: '#ff1822', gain: 1.3, life: 0.26, opacity: 0.4 }));
    const wake = [-0.5, 0.5].map(() => createRibbon(scene, { points: 48, color: accent, gain: 2.6, life: 0.55, opacity: 0.6 }));
    scene.add(car.root);
    return { ...car, get car() { return sim.cars[i]; }, accent, bar, beams, lay: draped(beams), under, heads, tails, jets, trails, wake, steerAt: 0, lean: 0, dive: 0, squat: 0, buzz: 0 };
  });
}
