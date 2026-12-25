// Close-up surface detail for hero models. A baked texture runs out of pixels when the camera gets near and
// the model reads as moulded plastic. This adds grain, pits and mottling from 3D noise in the model's rest
// pose, so it needs no UVs, never swims on a skinned mesh, and costs no texture memory.
import * as THREE from 'three/webgpu';
import { positionGeometry, positionView, normalView, normalMap, texture, float, vec2, mx_noise_float, mx_worley_noise_float, smoothstep, mix, materialColor, materialRoughness } from 'three/tsl';

const PASSED = ['name', 'color', 'map', 'normalMap', 'normalScale', 'roughness', 'roughnessMap', 'metalness', 'metalnessMap', 'aoMap', 'emissive', 'emissiveMap', 'emissiveIntensity', 'vertexColors', 'side', 'transparent', 'alphaTest'];

/** size: width of a pit in metres. bump: relief depth in metres. mottle, rough: 0..1 variation. */
export function detailed(source, { size = 0.035, bump = 0.004, mottle = 0.45, rough = 0.3, fade = 22, pitting = 1 } = {}) {
  const m = new THREE.MeshStandardNodeMaterial();
  for (const k of PASSED) {
    if (source[k] == null) continue;
    if (source[k].isColor || source[k].isVector2) m[k].copy(source[k]); else m[k] = source[k];
  }
  const p = positionGeometry;
  const near = smoothstep(fade, fade * 0.3, positionView.length()); // fades out before it can shimmer
  const pits = smoothstep(0.05, 0.55, mx_worley_noise_float(p.div(size))); // 0 in a pit, 1 on the shell
  const grain = mx_noise_float(p.div(size * 0.28));
  const blotch = mx_noise_float(p.div(size * 6)).add(mx_noise_float(p.div(size * 2.2)).mul(0.5));
  const height = pits.mul(pitting).add(grain.mul(0.35)).mul(bump).mul(near);
  // pitting 0 is for cloth: round pits read as polka dots on fabric, which only wants fine, even grain
  const shade = mix(float(1).add(grain.mul(0.22)), pits.mul(0.5).add(0.6), pitting);
  m.colorNode = materialColor.mul(float(1).add(blotch.mul(mottle)).mul(mix(float(1), shade, near)));
  m.roughnessNode = materialRoughness.add(blotch.mul(rough).add(float(1).sub(pits).mul(0.25 * pitting))).clamp(0.12, 1);
  // bump from screen-space derivatives of the height, on top of the normal map if there is one
  const base = m.normalMap ? normalMap(texture(m.normalMap), vec2(m.normalScale.x, m.normalScale.y)) : normalView;
  const sx = positionView.dFdx(), sy = positionView.dFdy();
  const r1 = sy.cross(base), r2 = base.cross(sx), det = sx.dot(r1);
  const slope = r1.mul(height.dFdx()).add(r2.mul(height.dFdy())).mul(det.sign());
  m.normalNode = base.mul(det.abs()).sub(slope).normalize();
  return m;
}
