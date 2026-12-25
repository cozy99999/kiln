// Things that shine: halos, light strips, animated LED panels, painted neon signs, searchlights. Bloom does the rest.
import * as THREE from 'three';
import { attribute, float, fract, instancedBufferAttribute, mix, normalView, positionLocal, positionViewDirection, smoothstep, step, texture, time, uv, vec2, vec4, uniform } from 'three/tsl';
import { glowMap } from './trails.js';

/** Soft halos that always face the camera, one draw call. list: [{ at: [x,y,z], size, color, gain }] */
export function createHalos(scene, list, { power = 2.4, opacity = 1 } = {}) {
  const n = list.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 4), c = new THREE.Color();
  list.forEach((h, i) => { pos.set(h.at, i * 3); c.set(h.color).multiplyScalar(h.gain ?? 1); col.set([c.r, c.g, c.b, h.size], i * 4); });
  const tint = instancedBufferAttribute(new THREE.InstancedBufferAttribute(col, 4), 'vec4');
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity });
  m.positionNode = instancedBufferAttribute(new THREE.InstancedBufferAttribute(pos, 3), 'vec3');
  m.scaleNode = vec2(tint.w, tint.w);
  m.colorNode = vec4(texture(glowMap(64, power)).rgb.mul(tint.rgb), 1);
  const mesh = new THREE.Sprite(m); mesh.count = n; mesh.frustumCulled = false; mesh.renderOrder = 3;
  scene.add(mesh);
  return mesh;
}

/** Collects glowing quads into one mesh: strips, tubes, panels. `phase` runs along the thing, so light can travel down it. */
export class Glow {
  pos = []; uv = []; col = []; ph = []; index = [];
  /** Four corners: bottom left, bottom right, top right, top left. Colours may differ left and right. */
  quad(a, b, c, d, color, { gain = 1, phase = [0, 0], uv: box = [0, 0, 1, 1], color2 = color } = {}) {
    const k = this.pos.length / 3, l = new THREE.Color(color).multiplyScalar(gain), r = new THREE.Color(color2).multiplyScalar(gain);
    this.pos.push(...a, ...b, ...c, ...d);
    this.uv.push(box[0], box[1], box[2], box[1], box[2], box[3], box[0], box[3]);
    for (const q of [l, r, r, l]) this.col.push(q.r, q.g, q.b);
    this.ph.push(phase[0], phase[1], phase[1], phase[0]);
    this.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** map: a texture (its colour times the quad's). speed: light runs along phase. scroll: the map slides along u. */
  build(scene, { map = null, speed = 0, floor = 0.35, width = 0.35, scroll = 0, fog = true } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('phase', new THREE.Float32BufferAttribute(this.ph, 1));
    g.setIndex(this.index);
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog }), gain = uniform(1);
    let c = attribute('glow', 'vec3').mul(gain);
    if (speed) { const w = fract(attribute('phase', 'float').sub(time.mul(speed))); c = c.mul(mix(float(floor), float(1), smoothstep(1 - width, 1, w))); }
    if (map) { const t = texture(map, scroll ? uv().sub(vec2(time.mul(scroll), 0)) : uv()); c = c.mul(t.rgb); m.alphaTest = 0.4; m.opacityNode = t.a; }
    m.colorNode = c;
    const mesh = new THREE.Mesh(g, m);
    mesh.gain = gain; mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }
}

/** Paints several upright neon signs into one texture. words: [{ text, color, second }]; returns { map, box(i) }. */
export function neonSigns(words, { w = 128, h = 512 } = {}) {
  const c = document.createElement('canvas'), cols = words.length; c.width = w * cols; c.height = h;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  words.forEach(({ text, color, second = '#ffffff' }, i) => {
    g.save(); g.translate(i * w, 0); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    const back = g.createLinearGradient(0, 0, 0, h); back.addColorStop(0, '#0a0b12'); back.addColorStop(1, '#15101c');
    g.fillStyle = back; g.fillRect(0, 0, w, h);
    const tube = (draw, col, width) => { // a glass tube: a wide soft glow, then a nearly white core
      g.shadowColor = col; g.shadowBlur = 16; g.strokeStyle = col; g.lineWidth = width; draw(); draw();
      g.shadowBlur = 0; g.globalAlpha = 0.75; g.strokeStyle = '#fff'; g.lineWidth = width * 0.3; draw(); g.globalAlpha = 1;
    };
    tube(() => { g.beginPath(); g.roundRect(11, 11, w - 22, h - 22, 18); g.stroke(); }, second, 5);
    const step = Math.min(92, (h - 60) / text.length), size = Math.min(84, step * 1.02);
    g.font = `700 ${size}px "Avenir Next Condensed", "Arial Narrow", Arial, sans-serif`;
    [...text].forEach((ch, k) => tube(() => g.strokeText(ch, w / 2, h / 2 + (k - (text.length - 1) / 2) * step + 3), color, 5));
    g.restore();
  });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.generateMipmaps = true;
  return { map, box: (i) => [i / cols, 0, (i + 1) / cols, 1] };
}

/** Searchlights that sweep the sky. list: [{ at, color, gain, height, spread }]; call update(time). */
export function createSearchlights(scene, list) {
  const lights = list.map(({ at, color = '#9fc4ff', gain = 0.16, height = 260, spread = 13 }, i) => {
    const geo = new THREE.CylinderGeometry(spread, 0.7, height, 20, 1, true).translate(0, height / 2, 0);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    const up = positionLocal.y.div(height), c = new THREE.Color(color).multiplyScalar(gain);
    m.colorNode = vec4(c.r, c.g, c.b, 1).mul(up.oneMinus().pow(1.7)).mul(step(0.001, up)).mul(normalView.normalize().dot(positionViewDirection).abs().pow(2.5));
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(...at); mesh.renderOrder = 1; scene.add(mesh);
    return { mesh, a: i * 1.9 };
  });
  return { update(t) { for (const { mesh, a } of lights) { mesh.rotation.x = Math.sin(t * 0.23 + a) * 0.5; mesh.rotation.z = Math.cos(t * 0.31 + a * 1.7) * 0.5; } } };
}
