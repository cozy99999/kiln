import { build as esbuild } from 'esbuild';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, gameDir, config } from './common.mjs';
import { LIBRARY, manifest } from './textures.mjs';
import { HDRI, LEAVES } from './assets.mjs';
import { packGlb, webp } from './pack.mjs';

const dataUrl = async (type, file, hint) => {
  try { return `data:${type};base64,` + (await readFile(file)).toString('base64'); }
  catch { throw new Error(`asset not downloaded: run  node tools/kiln.mjs ${hint}`); }
};

// `import list from 'kiln:materials'`: only the texture sets named in game.json, inlined as data URLs.
// Also points 'three' at the WebGPU build so engine, addons and games share one copy.
const kiln = ({ materials: names = [], hdri = null, leaves = [] }) => ({ name: 'kiln', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(ROOT, 'node_modules', 'three', 'build', 'three.webgpu.js') }));
  b.onResolve({ filter: /^kiln:materials$/ }, () => ({ path: 'materials', namespace: 'kiln' }));
  b.onResolve({ filter: /^kiln:(hdri|leaves)$/ }, (a) => ({ path: a.path.slice(5), namespace: 'kiln' }));
  b.onLoad({ filter: /^hdri$/, namespace: 'kiln' }, async () => ({ loader: 'js',
    contents: `export default ${JSON.stringify(hdri && await dataUrl('application/octet-stream', path.join(HDRI, hdri + '.hdr'), 'hdri ' + hdri))};` }));
  b.onLoad({ filter: /^leaves$/, namespace: 'kiln' }, async () => {
    const list = [];
    for (const n of leaves) list.push({ name: n,
      color: await dataUrl('image/jpeg', path.join(LEAVES, n, 'color.jpg'), `leaves ${n}=<LeafSetId>`),
      opacity: await dataUrl('image/jpeg', path.join(LEAVES, n, 'opacity.jpg'), `leaves ${n}=<LeafSetId>`) });
    return { loader: 'js', contents: `export default ${JSON.stringify(list)};` };
  });
  b.onLoad({ filter: /\.glb$/ }, async (a) => ({ loader: 'binary', contents: await packGlb(a.path) }));
  b.onLoad({ filter: /^materials$/, namespace: 'kiln' }, async () => {
    const have = await manifest();
    const list = [];
    for (const n of names) {
      const set = have[n];
      if (!set) throw new Error(`material "${n}" is not downloaded: run  node tools/kiln.mjs textures ${n}`);
      const item = { name: n, tile: set.tile };
      for (const map of set.maps) {
        const jpg = await readFile(path.join(LIBRARY, n, map + '.jpg')), small = await webp(jpg, map === 'normal' ? 88 : 80);
        item[map] = `data:image/${small ? 'webp' : 'jpeg'};base64,` + (small || jpg).toString('base64');
      }
      list.push(item);
    }
    return { contents: `export default ${JSON.stringify(list)};`, loader: 'js' };
  });
} });

// Shown from the first paint until the game has drawn. Transforms only: they keep moving while the page is busy building.
const LOADING = `#k-load{position:fixed;inset:0;z-index:99;display:grid;place-content:center;justify-items:center;gap:28px;background:radial-gradient(circle at 50% 60%,#1b2550,#070a18 70%);color:#fff;transition:opacity .7s}
#k-load h1{margin:0;font:italic 800 clamp(34px,5vw,96px)/1 'Avenir Next Condensed','Arial Narrow',system-ui,sans-serif;text-transform:uppercase;letter-spacing:.02em}
#k-load i{position:relative;width:clamp(180px,22vw,420px);height:3px;overflow:hidden;background:#ffffff26}
#k-load i::after{content:'';position:absolute;inset:0;width:40%;background:#ff8a3c;animation:k-load 1.3s ease-in-out infinite}
#k-load.gone{opacity:0;pointer-events:none}
@keyframes k-load{from{transform:translateX(-100%)}to{transform:translateX(250%)}}`;

export async function build(name) {
  const dir = gameDir(name), cfg = await config(name);
  const out = await esbuild({
    plugins: [kiln(cfg)],
    entryPoints: [path.join(dir, 'main.js')], bundle: true, format: 'esm', minify: true, write: false,
    nodePaths: [path.join(ROOT, 'node_modules')], logLevel: 'silent',
  });
  const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${cfg.title}</title><link rel="icon" href="data:,"><style>html,body{margin:0;overflow:hidden;background:#0a1230}canvas{display:block}${LOADING}</style></head>
<body><div id="k-load"><h1>${cfg.title}</h1><i></i></div><script type="module">${js}</script></body></html>`;
  const file = path.join(ROOT, 'dist', name + '.html');
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, html);
  return { file, bytes: Buffer.byteLength(html) };
}
