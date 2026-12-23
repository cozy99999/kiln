// Fetch CC0 sky HDRIs (polyhaven.com) and leaf atlases (ambientCG.com) into assets/library/.
// Usage: node tools/kiln.mjs hdri <polyhaven id>       e.g. kloofendal_48d_partly_cloudy_puresky
//        node tools/kiln.mjs leaves name=LeafSet024 ...
import { mkdir, mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LIBRARY } from './textures.mjs';

export const HDRI = join(LIBRARY, 'hdri');
export const LEAVES = join(LIBRARY, 'leaves');
const UA = { 'User-Agent': 'kiln-asset-fetcher' };

// one row per downloaded file in <folder>/SOURCES.md, so licences travel with the assets
async function record(folder, file, licence, page) {
  const f = join(folder, 'SOURCES.md');
  const old = existsSync(f) ? await readFile(f, 'utf8') : '| file | licence | page |\n|---|---|---|\n';
  const rows = old.split('\n').filter((r) => r && !r.startsWith(`| ${file} |`));
  await writeFile(f, [...rows, `| ${file} | ${licence} | ${page} |`].join('\n') + '\n');
}

async function get(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

export async function hdri(args) {
  if (!args.length) {
    const have = existsSync(HDRI) ? (await readdir(HDRI)).filter((f) => f.endsWith('.hdr')) : [];
    console.log(have.join('\n') || 'none yet. Browse https://polyhaven.com/hdris (e.g. "puresky" ones) and run: hdri <id>');
    return;
  }
  await mkdir(HDRI, { recursive: true });
  for (const id of args) {
    if (!/^[a-z0-9_]+$/.test(id)) throw new Error(`bad HDRI id "${id}"`);
    const files = await (await get(`https://api.polyhaven.com/files/${id}`)).json();
    const url = files.hdri?.['1k']?.hdr?.url;
    if (!url || !url.startsWith('https://dl.polyhaven.org/')) throw new Error(`${id}: no 1k .hdr`);
    const data = Buffer.from(await (await get(url)).arrayBuffer());
    if (data.subarray(0, 2).toString() !== '#?') throw new Error(`${id}: not a Radiance HDR file`);
    await writeFile(join(HDRI, id + '.hdr'), data);
    await record(HDRI, id + '.hdr', 'CC0-1.0', `https://polyhaven.com/a/${id}`);
    console.log(`${id}: ${(data.length / 1e6).toFixed(1)} MB, CC0, https://polyhaven.com/a/${id}`);
  }
}

export async function leaves(args) {
  if (!args.length) {
    const have = existsSync(LEAVES) ? (await readdir(LEAVES, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name) : [];
    console.log(have.join('\n') || 'none yet. Run: leaves oak=LeafSet016 (ids on ambientcg.com, type Atlas)');
    return;
  }
  for (const arg of args) {
    const [name, id] = arg.split('=');
    if (!/^[a-z][a-z0-9_-]*$/.test(name) || !/^[A-Za-z0-9]+$/.test(id ?? '')) throw new Error(`use name=LeafSetNNN, got "${arg}"`);
    const dir = await mkdtemp(join(tmpdir(), 'kiln-leaf-'));
    try {
      const zip = join(dir, 'set.zip');
      await writeFile(zip, Buffer.from(await (await get(`https://ambientcg.com/get?file=${id}_1K-JPG.zip`)).arrayBuffer()));
      const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n');
      const out = join(LEAVES, name);
      await mkdir(out, { recursive: true });
      for (const [file, suffix] of [['color.jpg', 'Color'], ['opacity.jpg', 'Opacity']]) {
        const entry = `${id}_1K-JPG_${suffix}.jpg`;
        if (!names.includes(entry)) throw new Error(`${id}: no ${suffix} map`);
        // -p streams just this one expected file, so archive paths never touch the disk
        await writeFile(join(out, file), execFileSync('unzip', ['-p', zip, entry], { maxBuffer: 64e6 }));
      }
      await record(LEAVES, name, 'CC0-1.0', `https://ambientcg.com/view?id=${id}`);
      console.log(`${name}: ${id}, CC0, https://ambientcg.com/view?id=${id}`);
    } finally { await rm(dir, { recursive: true, force: true }); }
  }
}
