// Lights for paint to reflect. Outdoors at night the sky is dark, so car paint, chrome and visors turn matt:
// real ones shine because they mirror street lamps, signs and barrier strips. This paints those lights into a small
// environment map, and slides them over the body as the vehicle drives.
import * as THREE from 'three';

/**
 * left, right: colours of the long lights beside the road; hoops: two colours of the lights passed overhead (every 45 degrees)
 * sky, ground: dim fill. Vehicle axes: nose +x, up +y.
 */
export function glossMap({ left = '#16d8ff', right = '#ff2f8e', hoops = ['#fff1dc', '#9fc4ff'], sky = '#141d3c', ground = '#0a0a12', gain = 4 } = {}) {
  const W = 1024, H = 512, data = new Float32Array(W * H * 4), c = (s) => new THREE.Color(s);
  const L = c(left), R = c(right), A = hoops.map(c), S = c(sky), G = c(ground), px = new THREE.Color();
  const band = (x, w, soft) => 1 - THREE.MathUtils.smoothstep(Math.abs(x), w, w + soft);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const lat = (j + 0.5) / H * Math.PI - Math.PI / 2, lon = (i + 0.5) / W * Math.PI * 2 - Math.PI; // three's equirect layout
    const x = Math.cos(lat) * Math.cos(lon), y = Math.sin(lat), z = Math.cos(lat) * Math.sin(lon);
    const a = Math.atan2(y, x), turn = (a / (Math.PI / 4) % 2 + 2) % 2, n = Math.floor(turn); // angle about the axle
    px.copy(G).lerp(S, 0.6);
    const hoop = band(turn - n - 0.5, 0.045, 0.04) * band(z, 0.55, 0.2) * gain;
    const fore = Math.max(0, Math.min(1, (x + 0.4) / 0.35)); // seen from behind, the long lights lie as hard bands across the tail
    const strip = band(Math.abs(z) - 0.86, 0.022, 0.02) * gain * 0.8 * fore, wide = band(Math.abs(z) - 0.78, 0.02, 0.14) * 0.07 * fore, side = z < 0 ? L : R;
    const k = (j * W + i) * 4;
    data[k] = px.r + A[n].r * hoop + side.r * (strip + wide);
    data[k + 1] = px.g + A[n].g * hoop + side.g * (strip + wide);
    data[k + 2] = px.b + A[n].b * hoop + side.b * (strip + wide);
    data[k + 3] = 1;
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.LinearSRGBColorSpace; t.needsUpdate = true;
  return t;
}

const q = new THREE.Quaternion(), pitch = new THREE.Quaternion(), axle = new THREE.Vector3(0, 0, 1);
/** Turns the lights with the vehicle (root's world rotation) and runs the hoops back over it: one passes every `gap` metres. */
export function slideGloss(materials, root, metres, gap = 22) {
  root.getWorldQuaternion(q).multiply(pitch.setFromAxisAngle(axle, (metres / gap * Math.PI / 4) % (Math.PI / 2)));
  for (const m of materials) m.envMapRotation.setFromQuaternion(q);
}
