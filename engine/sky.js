// Day/night cycle: gradient sky dome, stars, sun/moon light with soft shadows, matching fog.
import * as THREE from 'three';
import { clamp, dot, max, mix as blend, mx_fractal_noise_float, normalize, positionLocal, pow, smoothstep, uniform, varying, vec3 } from 'three/tsl';
import { night } from './forge.js';

// [hour, zenith, horizon, sunColor, sunIntensity, hemiSky, hemiGround, hemiIntensity, night]
const KEYS = [
  [0, '#0a1230', '#1b2a52', '#9fb4ff', 0.55, '#33467a', '#141a26', 0.55, 1],
  [5, '#1c2450', '#5b4a72', '#ffb08a', 0.3, '#5b5f8c', '#2a2430', 0.6, 0.85],
  [7, '#4a84d6', '#ffb48c', '#ffc08a', 2.0, '#b8c8ee', '#6a5848', 0.8, 0.15],
  [12, '#1f68d0', '#86c4f5', '#fff3df', 2.9, '#cfe4ff', '#7a6f58', 0.9, 0],
  [16.5, '#2a6cc4', '#a8cdf0', '#ffe6bd', 2.6, '#c6dbf7', '#776650', 0.85, 0],
  [18.5, '#3f4596', '#ff8450', '#ff9a52', 2.3, '#c0a8d0', '#6a4a40', 1.0, 0.35],
  [20, '#17204a', '#4c3c6a', '#a9b8ff', 0.5, '#465590', '#1c1c2c', 0.6, 0.9],
  [24, '#0a1230', '#1b2a52', '#9fb4ff', 0.55, '#33467a', '#141a26', 0.55, 1],
];
const a = new THREE.Color(), b = new THREE.Color();
const mix = (out, x, y, t) => out.copy(a.set(x)).lerp(b.set(y), t);

function environment() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
  for (const [at, col] of [[0, '#6f9fe0'], [0.45, '#dbe9f7'], [0.55, '#9a9284'], [1, '#4a443a']]) g.addColorStop(at, col);
  x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Sky {
  constructor(scene, { radius = 120, fogNear = 180, fogFar = 620, shadowSize = 4096 } = {}) {
    this.scene = scene;
    this.radius = radius;
    const u = this.uniforms = { top: uniform(new THREE.Color()), horizon: uniform(new THREE.Color()), sunDir: uniform(new THREE.Vector3(0, 1, 0)), sunColor: uniform(new THREE.Color()) };
    const d = varying(positionLocal.normalize()), s = max(dot(normalize(d), u.sunDir), 0);
    const sky = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
    sky.colorNode = blend(u.horizon, u.top, pow(clamp(d.y, 0, 1), 0.55)).add(u.sunColor.mul(pow(s, 900).mul(3).add(pow(s, 12).mul(0.18))));
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), sky);
    // soft image-based light, so roughness and metal maps have something to reflect
    scene.environment = environment();
    const pts = new Float32Array(1500);
    for (let i = 0; i < 500; i++) {
      const u = (i * 0.6180339) % 1, v = (i * 0.7548777) % 1;
      const r = 800, y = 0.08 + v * 0.9, k = Math.sqrt(1 - y * y);
      pts.set([Math.cos(u * 6.283) * k * r, y * r, Math.sin(u * 6.283) * k * r], i * 3);
    }
    const sg = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#dfe8ff', size: 1.6, sizeAttenuation: false, transparent: true, fog: false }));
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -radius; c.right = c.top = radius; c.near = 1; c.far = radius * 4;
    this.sun.shadow.bias = -0.0002; this.sun.shadow.normalBias = 0.6;
    this.hemi = new THREE.HemisphereLight();
    scene.add(this.dome, this.stars, this.sun, this.sun.target, this.hemi);
    scene.fog = this.fog = new THREE.Fog('#bfe0f5', fogNear, fogFar);
    this.hour = 10;
    this.haze = 0; // 0 clear .. 1 washed-out city air
    this.cloudLight = uniform(1);
  }
  /** Use a loaded HDRI (engine/hdri.js) as sky and soft light. The sun then stands where the photo has it. */
  useHdri(env) {
    this.hdri = env;
    this.scene.environment = this.scene.background = env.texture;
    this.dome.visible = false;
    this.setHour(this.hour);
  }
  /** Swap the clear gradient for a blue sky with broken cloud (a daylight look; it dims at night). */
  clouds() {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false });
    const d = positionLocal.normalize();
    const blue = blend(vec3(0.55, 0.72, 0.9), vec3(0.12, 0.3, 0.68), d.y.max(0).mul(1.8).min(1));
    const q = vec3(d.x.mul(5), d.y.mul(9), d.z.mul(5));
    const cover = smoothstep(-0.05, 0.55, mx_fractal_noise_float(q, 6, 2.1, 0.62));
    m.colorNode = blend(blue, vec3(1.02, 1.02, 1.04), cover).mul(this.cloudLight);
    this.dome.visible = false;
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(850, 48, 24), m));
  }
  setHour(h) {
    this.hour = ((h % 24) + 24) % 24;
    let i = 0;
    while (this.hour >= KEYS[i + 1][0]) i++;
    const k = KEYS[i], n = KEYS[i + 1], t = (this.hour - k[0]) / (n[0] - k[0]);
    const lerp = (j) => k[j] + (n[j] - k[j]) * t;
    mix(this.uniforms.top.value, k[1], n[1], t);
    mix(this.uniforms.horizon.value, k[2], n[2], t);
    if (this.haze) {
      for (const [c, amount] of [[this.uniforms.top.value, 0.45], [this.uniforms.horizon.value, 0.7]]) {
        const grey = c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
        c.lerp(a.setRGB(grey * 1.04, grey, grey * 0.95), this.haze * amount);
      }
    }
    mix(this.sun.color, k[3], n[3], t);
    this.uniforms.sunColor.value.copy(this.sun.color);
    this.sun.intensity = lerp(4);
    mix(this.hemi.color, k[5], n[5], t);
    mix(this.hemi.groundColor, k[6], n[6], t);
    this.hemi.intensity = lerp(7) * 0.55;
    this.scene.environmentIntensity = lerp(7) * 0.6;
    night.value = lerp(8);
    this.cloudLight.value = 1 - Math.max(0, night.value - 0.2);
    this.stars.material.opacity = Math.max(0, night.value - 0.3) / 0.7;
    this.fog.color.copy(this.uniforms.horizon.value);
    // Sun arcs 6h..18h; the moon takes over for the other half.
    const day = this.hour > 6 && this.hour < 18.8;
    const ang = day ? (this.hour - 6) / 12.8 * Math.PI : ((this.hour - 18.8 + 24) % 24) / 11.2 * Math.PI;
    const dir = new THREE.Vector3(Math.cos(ang), Math.max(0.16, Math.sin(ang) * 0.95), 0.45).normalize();
    this.uniforms.sunDir.value.copy(dir);
    if (this.hdri) { // a fixed photographed sky: the hour only tints the sun and dims everything at night
      const lit = 1 - night.value * 0.85;
      dir.copy(this.hdri.sunDir);
      this.scene.backgroundIntensity = lit;
      this.scene.environmentIntensity = lit * 0.9;
      this.hemi.intensity *= 0.3;
      this.fog.color.copy(this.hdri.horizon).multiplyScalar(lit);
      this.uniforms.sunDir.value.copy(dir);
    }
    this.sun.position.copy(dir).multiplyScalar(this.radius * 2);
  }
}
