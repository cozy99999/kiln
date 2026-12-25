// Day/night cycle: gradient sky dome, stars, sun/moon light with soft shadows, matching fog.
import * as THREE from 'three';
import { equirectUV, normalWorldGeometry, texture, cameraPosition, clamp, cross, dot, exp, float, fog, max, positionWorld, reference, mix as blend, mx_fractal_noise_float, normalize, positionLocal, pow, smoothstep, step, time, uniform, varying, vec3 } from 'three/tsl';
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
  /** Air with depth, for outdoor games that want more than flat linear fog: a haze that lies in the low ground and
   * turns warm toward the sun. Keeps using `sky.fog` (color, near, far), so day cycles and game overrides still work.
   * `height`: metres over which the ground haze thins out; `density`: how thick it gets; `reach`: distance to build up. */
  heightFog({ base = 0, height = 5, density = 0.4, reach = 60, glow = 0.6 } = {}) {
    const near = reference('near', 'float', this.fog), far = reference('far', 'float', this.fog);
    const toPoint = positionWorld.sub(cameraPosition), dist = toPoint.length(), ray = toPoint.normalize();
    const air = smoothstep(near, far, dist);
    const low = exp(max(positionWorld.y.sub(base), 0).div(height).negate()).mul(float(1).sub(exp(dist.div(reach).negate()))).mul(density);
    const toSun = max(dot(ray, this.uniforms.sunDir), 0);
    const color = reference('color', 'color', this.fog).add(this.uniforms.sunColor.mul(pow(toSun, 6).mul(glow)));
    this.scene.fogNode = fog(color, float(1).sub(float(1).sub(air).mul(float(1).sub(low))));
  }
  /** Use a loaded HDRI (engine/hdri.js) as sky and soft light. The sun then stands where the photo has it. */
  useHdri(env) {
    this.hdri = env;
    this.scene.environment = this.scene.background = env.texture;
    this.dome.visible = false;
    this.setHour(this.hour);
  }
  /** Turn a photographed sky so that its sun stands over the direction (x, z): walk the player into the light.
   * Call it once in createView, before the first frame. The pixels themselves are turned, so sky, reflections and light agree. */
  sunTo(x, z) {
    const { texture: map, sunDir } = this.hdri, { data, width: w, height: h } = map.image;
    const turn = Math.atan2(z, x) - Math.atan2(sunDir.z, sunDir.x);
    const by = ((Math.round(turn / (2 * Math.PI) * w) % w) + w) % w;
    for (let r = 0; r < h; r++) {
      const row = data.slice(r * w * 4, (r + 1) * w * 4);
      data.set(row.subarray(0, (w - by) * 4), (r * w + by) * 4);
      data.set(row.subarray((w - by) * 4), r * w * 4);
    }
    map.needsUpdate = true;
    const flat = Math.hypot(sunDir.x, sunDir.z), k = flat / Math.hypot(x, z);
    sunDir.set(x * k, sunDir.y, z * k);
    this.setHour(this.hour);
  }
  /**
   * Hold one light: an HDRI of a dusk is already dark, and the hour would dim it again.
   * { night 0..1 (window glow), background, environment (strengths), sun: [color, strength], dir, hemi: [sky, ground, strength], fog, stars, tint: [horizon, zenith] colours laid over the photograph, haze: { away: horizon colour opposite the sun, depth } }
   */
  fix(light) {
    this.fixed = light;
    if (light.tint && this.hdri) {
      const [low, high] = light.tint.map((s) => { const c = new THREE.Color(s); return vec3(c.r, c.g, c.b); }), d = normalWorldGeometry;
      let sky = texture(this.hdri.texture, equirectUV(d)).rgb;
      if (light.haze) {
        // the warm band belongs to the sun's side only, and the far ground must melt into the air
        const c = new THREE.Color(light.haze.away), s = this.hdri.sunDir, flat = normalize(vec3(s.x, 0, s.z));
        const warm = smoothstep(-0.2, 0.75, dot(normalize(vec3(d.x, 0.0001, d.z)), flat));
        sky = sky.mul(blend(blend(vec3(c.r, c.g, c.b), low, warm), high, smoothstep(0, 0.45, d.y)));
        const air = reference('color', 'color', this.fog).div(max(light.background ?? 1, 0.01));
        this.scene.backgroundNode = blend(air, sky, smoothstep(-0.01, light.haze.depth ?? 0.14, d.y));
      } else this.scene.backgroundNode = sky.mul(blend(low, high, smoothstep(0, 0.45, d.y)));
    }
    this.setHour(this.hour); }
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
  /**
   * Weather for an alien or stormy world, drawn over the gradient dome: drifting cloud or dust bands,
   * and optionally a huge planet. Colours still follow uniforms.top / horizon / sunDir.
   * planet: { dir: [x, y, z], size (angular radius, radians), color, dark }
   */
  atmosphere({ cover = 0.5, cloud = '#d8cfc2', shade = '#6e625e', wind = 0.008, planet } = {}) {
    const u = this.uniforms, m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false });
    const d = normalize(positionLocal), up = clamp(d.y, 0, 1);
    const s = max(dot(d, u.sunDir), 0);
    let col = blend(u.horizon, u.top, pow(up, 0.55));
    if (planet) {
      const P = normalize(vec3(...planet.dir)), R = float(planet.size);
      const right = normalize(cross(P, vec3(0, 1, 0))), top = cross(right, P);
      const px = dot(d, right).div(R), py = dot(d, top).div(R);
      const r2 = px.mul(px).add(py.mul(py));
      const front = step(0, dot(d, P));
      const n = vec3(px, py, max(float(1).sub(r2), 0).sqrt()); // surface normal, facing the viewer
      const bands = mx_fractal_noise_float(vec3(n.x.mul(1.6), n.y.mul(5.5).add(n.x.mul(1.2)), n.z.mul(1.6)), 5, 2.1, 0.6);
      const rgb = (c) => { const k = new THREE.Color(c); return vec3(k.r, k.g, k.b); };
      const surface = blend(rgb(planet.dark ?? '#3d3540'), rgb(planet.color ?? '#b59a86'), smoothstep(-0.22, 0.22, bands))
        .mul(mx_fractal_noise_float(n.mul(9), 4, 2.1, 0.55).mul(0.3).add(1));
      const phase = smoothstep(-0.25, 0.65, dot(n, normalize(vec3(-0.7, 0.35, 0.45))));
      const disc = smoothstep(1.0, 0.985, r2).mul(front);
      const limb = smoothstep(1.16, 0.98, r2).mul(smoothstep(0.7, 1.0, r2)).mul(front).mul(phase);
      // the air in front of it: the unlit side takes the sky's own colour
      // a daytime body: its lit side adds onto the sky, the night side almost vanishes into it
      col = blend(col, col.mul(0.55).add(surface.mul(phase).mul(1.3)), disc.mul(smoothstep(-0.02, 0.22, d.y)));
      col = col.add(u.horizon.mul(limb).mul(0.08));
    }
    col = col.add(u.sunColor.mul(pow(s, 900).mul(3).add(pow(s, 12).mul(0.22)).add(pow(s, 3).mul(0.1))));
    // cloud sheet on a flattened dome, so it recedes toward the horizon
    const q = vec3(d.x, 0, d.z).div(up.add(0.16)).add(vec3(time.mul(wind), 0, 0));
    const big = mx_fractal_noise_float(q.mul(vec3(0.7, 1, 1.5)), 6, 2.15, 0.58);
    const thick = smoothstep(float(0.55).sub(cover), float(1.05).sub(cover), big);
    const lit = mx_fractal_noise_float(q.mul(vec3(0.7, 1, 1.5)).add(u.sunDir.mul(0.09)), 5, 2.15, 0.58);
    const edge = clamp(big.sub(lit).mul(5).add(0.45), 0, 1);
    const lin = (c) => { const k = new THREE.Color(c); return vec3(k.r, k.g, k.b); };
    const cloudColor = blend(lin(shade), lin(cloud), edge)
      .add(u.sunColor.mul(pow(s, 6).mul(0.5)));
    col = blend(col, cloudColor.mul(this.cloudLight), thick.mul(smoothstep(0.0, 0.14, d.y)).mul(0.7));
    // dust haze lies along the horizon and matches the fog, so far ground melts into the sky
    m.colorNode = blend(col, u.horizon.add(u.sunColor.mul(pow(s, 5).mul(0.25))), smoothstep(0.16, -0.01, d.y));
    this.dome.material = m;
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
    if (this.fixed) { // the game's own light for a photographed dusk or night, whatever the hour says
      const f = this.fixed;
      if (f.night != null) night.value = f.night;
      this.scene.backgroundIntensity = f.background ?? 1;
      this.scene.environmentIntensity = f.environment ?? 0.9;
      this.stars.material.opacity = f.stars ?? 0;
      if (f.sun) { this.sun.color.set(f.sun[0]); this.sun.intensity = f.sun[1]; this.uniforms.sunColor.value.copy(this.sun.color); }
      if (f.hemi) { this.hemi.color.set(f.hemi[0]); this.hemi.groundColor.set(f.hemi[1]); this.hemi.intensity = f.hemi[2]; }
      if (f.fog) this.fog.color.set(f.fog);
      if (f.dir) { dir.set(...f.dir).normalize(); this.uniforms.sunDir.value.copy(dir); }
    }
    this.sun.position.copy(dir).multiplyScalar(this.radius * 2);
  }
}
