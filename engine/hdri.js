// The sky HDRI named in game.json "hdri": a real photographed sky for background and soft light.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import url from 'kiln:hdri';

const SUN_CAP = 6; // the sun light already lights the scene, so clip the sun disc out of the sky light

/** -> {texture, sunDir, horizon} or null. */
export async function loadHdri() {
  if (!url) return null;
  const tex = await new HDRLoader().setDataType(THREE.FloatType).loadAsync(url);
  const { data, width: w, height: h } = tex.image;
  const out = new Uint16Array(data.length), horizon = new THREE.Color(0, 0, 0), sunDir = new THREE.Vector3();
  let best = 0, n = 0;
  for (let j = 0; j < h; j++) {
    const lat = (0.5 - (j + 0.5) / h) * Math.PI; // row 0 is the zenith
    for (let i = 0; i < w; i++) {
      const p = (j * w + i) * 4;
      const l = data[p] * 0.21 + data[p + 1] * 0.72 + data[p + 2] * 0.07;
      if (l > best && lat > 0) {
        best = l;
        const phi = ((i + 0.5) / w - 0.5) * 2 * Math.PI;
        sunDir.set(Math.cos(phi) * Math.cos(lat), Math.sin(lat), Math.sin(phi) * Math.cos(lat));
      }
      const k = l > SUN_CAP ? SUN_CAP / l : 1;
      for (let c = 0; c < 3; c++) out[p + c] = THREE.DataUtils.toHalfFloat(data[p + c] * k);
      out[p + 3] = THREE.DataUtils.toHalfFloat(1);
      if (lat > 0.01 && lat < 0.08) { horizon.r += data[p] * k; horizon.g += data[p + 1] * k; horizon.b += data[p + 2] * k; n++; }
    }
  }
  horizon.multiplyScalar(1 / n);
  const texture = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.flipY = true;
  texture.needsUpdate = true;
  tex.dispose();
  return { texture, sunDir: sunDir.normalize(), horizon };
}
