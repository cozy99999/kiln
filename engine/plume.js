// Standing smoke columns for battlefields and industry: one camera-facing strip each, animated noise, no textures.
import * as THREE from 'three';
import { abs, cameraPosition, clamp, dot, float, mix, modelWorldMatrix, mx_fractal_noise_float, normalView, positionLocal, positionViewDirection, smoothstep, time, uv, vec3, vec4 } from 'three/tsl';

/** A column rising from y = 0 of the returned mesh. lean = how far the wind carries the top, along +x. */
export function plume({ height = 40, width = 6, color = '#4a423e', light = '#8d8078', speed = 0.12, lean = 12, density = 0.85, seed = 0 } = {}) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const t = uv().y;
  // turn about the vertical toward the camera, widen with height and drift downwind
  const origin = modelWorldMatrix.mul(vec4(0, 0, 0, 1)).xyz;
  const to = cameraPosition.sub(origin);
  const len = to.x.mul(to.x).add(to.z.mul(to.z)).sqrt().max(0.001);
  const right = vec3(to.z.div(len), 0, to.x.div(len).negate());
  const spread = float(0.25).add(positionLocal.y.div(height).pow(0.7).mul(1.6));
  const drift = positionLocal.y.div(height).pow(2).mul(lean);
  m.positionNode = right.mul(positionLocal.x.mul(spread)).add(vec3(drift, positionLocal.y, 0));
  const p = vec3(uv().x.mul(2.4), t.mul(height / width * 1.3).sub(time.mul(speed * height / width)), float(seed));
  const n = mx_fractal_noise_float(p, 5, 2.1, 0.62);
  const side = uv().x.sub(0.5).abs().mul(2).add(n.mul(0.75));
  const body = smoothstep(1.0, 0.35, side);
  const lin = (c) => { const k = new THREE.Color(c); return vec3(k.r, k.g, k.b); };
  m.colorNode = mix(lin(color), lin(light), clamp(n.add(uv().x.oneMinus().mul(0.6)).sub(0.1), 0, 1));
  m.opacityNode = body.mul(smoothstep(0, 0.04, t)).mul(smoothstep(1, 0.55, t)).mul(density);
  const g = new THREE.PlaneGeometry(width, height, 1, 24).translate(0, height / 2, 0);
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; // the shader moves it
  mesh.renderOrder = 2;
  return mesh;
}

/**
 * Flame streaming behind something fast (re-entry, rocket): an open cone rising from y = 0 along +y, additive.
 * Noise tears it apart more toward the tail and the silhouette fades out, so it never reads as a glass cone.
 */
export function flame({ radius = 0.6, length = 16, head = [5, 3.6, 2.2], rush = 18, seed = 0 } = {}) {
  const geo = new THREE.CylinderGeometry(radius * 0.12, radius, length, 20, 24, true).translate(0, length / 2, 0);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const f = positionLocal.y.div(length);
  const q = vec3(positionLocal.x.mul(1.7 / radius), positionLocal.y.mul(0.55).sub(time.mul(rush)), positionLocal.z.mul(1.7 / radius).add(seed));
  const n = mx_fractal_noise_float(q, 3, 2.2, 0.6);
  const torn = smoothstep(f.mul(0.9).sub(0.65), f.mul(0.6).add(0.25), n);
  const soft = abs(dot(normalView, positionViewDirection)).pow(1.6);
  // white-hot at the head, orange then deep red down the tail
  const k = f.oneMinus().max(0);
  m.colorNode = vec3(head[0], head[1], head[2]).mul(vec3(k.pow(1.6), k.pow(2.8), k.pow(4.5))).mul(n.mul(0.8).add(1).max(0.2));
  m.opacityNode = torn.mul(soft).mul(smoothstep(0, 0.03, f));
  const mesh = new THREE.Mesh(geo, m);
  mesh.renderOrder = 3;
  return mesh;
}
