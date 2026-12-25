// Shrinks what goes into a game's HTML: textures become WebP (libwebp's cwebp, if installed) and models
// are gzipped. engine/unpack.js undoes the gzip in the browser. Results are cached by content.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import os from 'node:os';
import path from 'node:path';

const CACHE = path.join(os.tmpdir(), 'kiln-pack');
let warned = false;

/** The image as WebP, or null when cwebp is missing or WebP is not smaller. */
export async function webp(bytes, quality = 82) {
  await mkdir(CACHE, { recursive: true });
  const id = path.join(CACHE, createHash('sha1').update(bytes).digest('hex') + '-' + quality);
  let out;
  try { out = await readFile(id + '.webp'); } catch {
    await writeFile(id + '.in', bytes);
    try { execFileSync('cwebp', ['-quiet', '-q', String(quality), '-sharp_yuv', '-m', '6', id + '.in', '-o', id + '.webp']); }
    catch (e) {
      if (e.code === 'ENOENT' && !warned) { warned = true; console.warn('cwebp not found (brew install webp): textures stay as they are'); }
      return null;
    }
    out = await readFile(id + '.webp');
  }
  return out.length < bytes.length ? out : null;
}

/** Re-encodes a GLB's JPEG/PNG textures as WebP (EXT_texture_webp). */
async function webpGlb(glb) {
  if (glb.readUInt32LE(0) !== 0x46546c67) return glb;
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
  if (!json.images?.length || !json.bufferViews || json.buffers.length !== 1) return glb;
  const bin = glb.subarray(28 + jsonLength);
  const views = json.bufferViews.map((v) => bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
  const converted = new Set();
  for (const [i, image] of json.images.entries()) {
    if (image.bufferView === undefined || !/jpeg|png/.test(image.mimeType)) continue;
    const small = await webp(views[image.bufferView], 86);
    if (!small) continue;
    views[image.bufferView] = small;
    image.mimeType = 'image/webp';
    converted.add(i);
  }
  if (!converted.size) return glb;
  for (const texture of json.textures) {
    if (!converted.has(texture.source)) continue;
    texture.extensions = { ...texture.extensions, EXT_texture_webp: { source: texture.source } };
    delete texture.source;
  }
  for (const key of ['extensionsUsed', 'extensionsRequired']) json[key] = [...new Set([...(json[key] || []), 'EXT_texture_webp'])];
  let offset = 0;
  const chunks = views.map((bytes, i) => {
    json.bufferViews[i].byteOffset = offset;
    json.bufferViews[i].byteLength = bytes.length;
    const padded = Buffer.alloc((bytes.length + 3) & ~3);
    bytes.copy(padded);
    offset += padded.length;
    return padded;
  });
  json.buffers[0].byteLength = offset;
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20), binHead = Buffer.alloc(8);
  [0x46546c67, 2, 28 + text.length + offset, text.length, 0x4e4f534a].forEach((n, i) => head.writeUInt32LE(n, i * 4));
  binHead.writeUInt32LE(offset, 0);
  binHead.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, text, binHead, ...chunks]);
}

export const packGlb = async (file) => gzipSync(await webpGlb(await readFile(file)), { level: 9 });
