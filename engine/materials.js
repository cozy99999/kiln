// Surface materials: the PBR texture sets named in game.json, packed into three texture arrays
// (albedo, normal, ao/rough/metal) so one material can draw every surface. Layer 0 is flat colour.
import * as THREE from 'three';
import library from 'kiln:materials';

const list = new Map(library.map((m, i) => [m.name, { layer: i + 1, tile: [m.tile, m.tile], mean: new THREE.Color(0.5, 0.5, 0.5) }]));
export const arrays = {};

/** { layer, tile: [u, v] in world units, mean: the set's own average colour } */
export function material(name) {
  const m = list.get(name);
  if (!m) throw new Error(`material "${name}" is not listed under "materials" in game.json`);
  return m;
}
export const hasMaterial = (name) => list.has(name);

const toLinear = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const toSrgb = (c) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.min(c, 1) ** (1 / 2.4) - 0.055));

async function decode(url) {
  if (!url) return null;
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
// rows are flipped so v runs up, as the normal maps expect
function pixels(img, size, ctx) {
  ctx.setTransform(1, 0, 0, -1, 0, size);
  ctx.drawImage(img, 0, 0, size, size);
  return ctx.getImageData(0, 0, size, size).data;
}

export async function loadMaterials({ size = 1024, anisotropy = 8 } = {}) {
  if (!library.length) size = 4;
  const depth = library.length + 1, bytes = size * size * 4;
  const albedo = new Uint8Array(bytes * depth), normal = new Uint8Array(bytes * depth), orm = new Uint8Array(bytes * depth);
  const fill = (data, rgba) => { for (let i = 0; i < data.length; i += 4) data.set(rgba, i); }; // every layer: a set may lack a map
  fill(albedo, [toSrgb(0.5), toSrgb(0.5), toSrgb(0.5), 255]);
  fill(normal, [128, 128, 255, 255]);
  fill(orm, [255, 255, 0, 255]);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  for (const [i, set] of library.entries()) {
    const info = list.get(set.name), at = (i + 1) * bytes;
    const [color, nrm, rough, ao, metal] = await Promise.all([set.color, set.normal, set.rough, set.ao, set.metal].map(decode));
    info.tile = [set.tile, set.tile * color.height / color.width];

    // albedo is re-centred on linear 0.5: a vertex colour then IS the surface's average colour
    const px = pixels(color, size, ctx), sum = [0, 0, 0];
    for (let p = 0; p < bytes; p += 4) for (let c = 0; c < 3; c++) sum[c] += toLinear[px[p + c]];
    const mean = sum.map((s) => Math.max(s / (size * size), 0.01));
    info.mean.setRGB(...mean);
    const lut = mean.map((m) => Uint8Array.from({ length: 256 }, (_, v) => toSrgb(toLinear[v] / m * 0.5)));
    // A near-pure colour (red paint) cannot be tinted channel by channel: its grey chips would turn
    // into the tint's complement. Such sets keep only their brightness.
    const neutral = 1 - Math.min(...mean) / Math.max(...mean) > 0.9;
    const luma = (r, g, b) => 0.2126 * toLinear[r] + 0.7152 * toLinear[g] + 0.0722 * toLinear[b];
    const meanLuma = 0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2];
    for (let p = 0; p < bytes; p += 4) {
      const grey = neutral ? toSrgb(luma(px[p], px[p + 1], px[p + 2]) / meanLuma * 0.5) : 0;
      for (let c = 0; c < 3; c++) albedo[at + p + c] = neutral ? grey : lut[c][px[p + c]];
      albedo[at + p + 3] = 255;
    }
    normal.set(pixels(nrm, size, ctx), at);
    [ao, rough, metal].forEach((img, channel) => {
      if (!img) return;
      const data = pixels(img, size, ctx);
      for (let p = 0; p < bytes; p += 4) orm[at + p + channel] = data[p];
    });
  }

  for (const [key, data] of Object.entries({ albedo, normal, orm })) {
    const t = new THREE.DataArrayTexture(data, size, size, depth);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = anisotropy;
    if (key === 'albedo') t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    arrays[key] = t;
  }
}
