// Edge light for characters: a thin glow where a surface turns away from the camera, so dark armour or
// hide separates from the ground behind it. Added on top of the material's own emissive map.
import * as THREE from 'three/webgpu';
import { cameraViewMatrix, color, float, materialColor, materialEmissive, normalViewGeometry, positionViewDirection, smoothstep, vec4 } from 'three/tsl';

const done = new Map(); // one rim material per source material and settings

function rimmed(source, tint, strength, power, fill, sun) {
  const key = [source.uuid, tint, strength, power, fill, sun].join();
  if (done.has(key)) return done.get(key);
  const Node = source.isMeshPhysicalMaterial ? THREE.MeshPhysicalNodeMaterial : THREE.MeshStandardNodeMaterial;
  let m = source;
  if (!source.isNodeMaterial) {
    m = new Node();
    for (const k in source) m[k] = source[k]; // as three's renderer converts them
  } else m = source.clone();
  // abs: the normal is not flipped on the inside face of two-sided cloth, which would otherwise glow flat
  const facing = normalViewGeometry.dot(positionViewDirection).abs().saturate();
  let edge = float(1).sub(facing).pow(power);
  // sun: only the edges turned to the light glow. An edge all round every armour plate reads as a drawn outline.
  if (sun) edge = edge.mul(smoothstep(-0.1, 0.7, normalViewGeometry.dot(cameraViewMatrix.mul(vec4(...sun, 0)).xyz.normalize())));
  const glow = materialEmissive.add(color(tint).mul(edge.mul(strength)));
  // fill: a little of the surface's own colour on the faces turned to the camera, so a backlit figure keeps its detail
  m.emissiveNode = fill ? glow.add((m.colorNode ?? materialColor).rgb.mul(facing.mul(fill))) : glow;
  done.set(key, m);
  return m;
}

/** Call once on a loaded character's scene, before spawning copies: copies share the materials.
 *  sun: [x, y, z] toward a fixed sun keeps the glow on the lit side (best for figures made of many plates). */
export function rimLight(root, { tint = '#ffd2a0', strength = 0.3, power = 3, fill = 0, sun = null } = {}) {
  root.traverse((o) => {
    if (o.isMesh && o.material.isMeshStandardMaterial) o.material = rimmed(o.material, tint, strength, power, fill, sun);
  });
}
