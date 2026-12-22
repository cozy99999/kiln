// Import external GLB (bob, Blender, CC0 packs) into Forge geometry, so it batches like everything else.
//
// Bob models carry no textures, so a model marks the parts a game may repaint with pure colours
// (see games/tidewater/assets/src/_lib.pipe). Parse once, then build as many variants as you like.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Forge } from './forge.js';
import { hasMaterial } from './materials.js';

export const MARKERS = { ff00ff: 'wall', '00ffff': 'trim', ffff00: 'accent', '00ff00': 'lit', '0000ff': 'glass' };
const DEFAULTS = { wall: '#f4e3c8', trim: '#c0533f', accent: '#e8c63d', lit: '#9cc4d6', glass: '#4f7290' };

/**
 * GLB bytes -> [{ geometry, color, marker, glow, mat }].
 * A GLB material named after one of the game's materials ("brick", "brick.001", "brick:roof") is textured
 * with it; give it a white base colour for the texture's own colour. Image textures inside the file are not
 * read: for a model that ships its own, add the GLTFLoader scene to the engine's scene directly.
 * srgb: the file's colour factors were authored as screen (sRGB) values, as bob scripts are.
 */
export async function parseModel(data, { srgb = false, skip = () => false, glowIf = (mat) => mat.transparent || /glass|glow/i.test(mat.name) } = {}) {
  const buffer = data.buffer ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : data;
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  const parts = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld);
    geometry.computeBoundingBox();
    if (skip(o, geometry.boundingBox.getSize(new THREE.Vector3()))) return;
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    const raw = o.material.color, marker = MARKERS[raw.getHexString()];
    const color = srgb ? new THREE.Color().setRGB(raw.r, raw.g, raw.b, THREE.SRGBColorSpace) : raw.clone();
    // Saturated red parts in bob models are warning lamps and tail lights.
    const lamp = srgb && raw.r > 0.95 && raw.g < 0.25 && raw.b < 0.2;
    const name = o.material.name.split(/[.:]/)[0], mat = hasMaterial(name) ? name : null;
    const plain = mat && !marker && raw.r > 0.99 && raw.g > 0.99 && raw.b > 0.99;
    const gloss = marker === 'glass' ? 0.85 : marker === 'lit' ? 0.6 : 0;
    parts.push({ geometry, color: plain ? null : color, marker, mat, gloss, glow: marker === 'lit' ? 0.85 : lamp || glowIf(o.material) ? 0.8 : 0 });
  });
  return parts;
}

/**
 * One merged geometry. paint: { wall, trim, accent, lit, glass }, each a colour or { color, mat, tile, gloss };
 * tweak(color) edits unmarked colours.
 */
export function buildModel(parts, { paint = {}, tweak, scale = 1 } = {}) {
  const forge = new Forge();
  for (const p of parts) {
    let color = p.color, mat = p.mat, tile, gloss = p.gloss;
    if (p.marker) {
      const want = paint[p.marker] ?? DEFAULTS[p.marker];
      if (want.mat || want.color !== undefined) ({ color = null, mat = p.mat, tile, gloss = p.gloss } = want);
      else color = want;
    } else if (tweak && color) color = tweak(color.clone());
    forge.add(p.geometry, color, { glow: p.glow, gloss, mat, tile, scale: [scale, scale, scale] });
  }
  return forge.build();
}

export const loadModel = async (data, opts = {}) => buildModel(await parseModel(data, opts), opts);
