// Fetch CC0 PBR texture sets (ambientCG.com) into assets/library/<name>/.
// Usage: node tools/kiln.mjs textures            (list)
//        node tools/kiln.mjs textures brick wood (fetch by name)
//        node tools/kiln.mjs textures marble=Marble006  (any ambientCG material id)
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './common.mjs';

export const LIBRARY = join(ROOT, 'assets', 'library');

// name: [ambientCG id, size of one texture repeat in world units (1 unit = 1 m)]
export const CATALOG = {
  brick: ['Bricks097', 2], stone: ['Bricks075A', 2.5], rock: ['Rock030', 3], cobble: ['PavingStones138', 2],
  rooftile: ['RoofingTiles012A', 2], concrete: ['Concrete034', 3], plaster: ['Plaster001', 2.5],
  wood: ['Wood096', 1.5], planks: ['Planks037A', 2], bark: ['Bark001', 1.5], metal: ['Metal049A', 1.5],
  rust: ['Rust009', 2], asphalt: ['Asphalt031', 4], grass: ['Grass004', 3], ground: ['Ground037', 3],
  sand: ['Ground054', 3], snow: ['Snow010A', 3], fabric: ['Fabric085', 1], tiles: ['Tiles141', 1.5],
};

const MAPS = { color: 'Color', normal: 'NormalGL', rough: 'Roughness', ao: 'AmbientOcclusion', metal: 'Metalness' };

// Keeps game files small: colour and normal stay 1K, the grey maps go to 512. Uses macOS sips; skipped elsewhere.
function shrink(file, key) {
  if (process.platform !== 'darwin') return;
  const size = key === 'color' || key === 'normal' ? [] : ['-Z', '512'];
  execFileSync('sips', [...size, '-s', 'formatOptions', '72', file], { stdio: 'ignore' });
}

export async function manifest() {
  const f = join(LIBRARY, 'manifest.json');
  return existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : {};
}

async function fetchSet(name, id, tile) {
  if (!/^[a-z][a-z0-9_-]*$/.test(name) || !/^[A-Za-z0-9]+$/.test(id)) throw new Error(`bad material "${name}=${id}"`);
  const url = `https://ambientcg.com/get?file=${id}_1K-JPG.zip`;
  const res = await fetch(url, { headers: { 'User-Agent': 'kiln-asset-fetcher' } });
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status}`);
  const dir = await mkdtemp(join(tmpdir(), 'kiln-tex-'));
  try {
    const zip = join(dir, 'set.zip');
    await writeFile(zip, Buffer.from(await res.arrayBuffer()));
    const out = join(LIBRARY, name);
    await mkdir(out, { recursive: true });
    const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n');
    const maps = [];
    for (const [key, suffix] of Object.entries(MAPS)) {
      const entry = `${id}_1K-JPG_${suffix}.jpg`;
      if (!names.includes(entry)) continue;
      // -p streams just this one expected file, so archive paths never touch the disk
      await writeFile(join(out, key + '.jpg'), execFileSync('unzip', ['-p', zip, entry], { maxBuffer: 64e6 }));
      shrink(join(out, key + '.jpg'), key);
      maps.push(key);
    }
    if (!maps.includes('color') || !maps.includes('normal')) throw new Error(`${id}: colour/normal map missing`);
    return { id, tile, maps, source: `https://ambientcg.com/view?id=${id}`, license: 'CC0-1.0' };
  } finally { await rm(dir, { recursive: true, force: true }); }
}

export async function textures(args) {
  const have = await manifest();
  if (!args.length) {
    for (const [n, [id]] of Object.entries(CATALOG)) console.log(`${have[n] ? '*' : ' '} ${n.padEnd(10)} ${id}`);
    console.log('* = downloaded');
    return;
  }
  await mkdir(LIBRARY, { recursive: true });
  for (const arg of args) {
    const [name, custom] = arg.split('=');
    const [id, tile] = custom ? [custom, 2] : CATALOG[name] ?? [];
    if (!id) throw new Error(`unknown material "${name}" (run "textures" to list, or use name=AmbientCgId)`);
    have[name] = await fetchSet(name, id, tile);
    await writeFile(join(LIBRARY, 'manifest.json'), JSON.stringify(have, null, 2) + '\n');
    console.log(`${name}: ${id} (${have[name].maps.join(', ')})`);
  }
}
