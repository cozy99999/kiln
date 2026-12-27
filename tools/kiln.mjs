#!/usr/bin/env node
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ROOT, gameDir } from './common.mjs';

const [cmd, name, ...rest] = process.argv.slice(2);
const usage = `kiln new <game>            copy games/template
kiln test <game>           headless: invariants, determinism, goals, sim speed
kiln shot <game> [query]   build, run in headless Chrome, save screenshots, report errors/fps
                            (query e.g. quality=low or gpu=webgl to check the fallback;
                            only=tv,racing takes just those shots: 'off=wet&only=tv')
kiln film <game> <takes.json> [take...]   frame-exact 60 fps mp4 masters with sound into ../promo/footage/
kiln build <game>          single self-contained dist/<game>.html
kiln check <game>          test + shot
kiln export <game> <web|mac|android> [--debug-sign]   double-click Mac .app or Android .apk in dist/
kiln textures [name...]      list / download CC0 PBR texture sets into assets/library/
kiln hdri [polyhaven id...]  list / download a sky HDRI (game.json "hdri")
kiln leaves [name=LeafSetNN] list / download leaf atlases (game.json "leaves")
kiln refs <game> [subject "search" [count]]   list / download reference photos into games/<game>/refs/
kiln bob <game> [file.pipe]  bake bob scripts (default: all of assets/src) to games/<game>/assets/*.glb`;

const print = (o) => console.log(JSON.stringify(o, null, 1));
const done = (r) => { print(r); if (r.ok === false) process.exitCode = 1; };

if (cmd === 'textures') await (await import('./textures.mjs')).textures([name, ...rest].filter(Boolean));
else if (cmd === 'hdri' || cmd === 'leaves') await (await import('./assets.mjs'))[cmd]([name, ...rest].filter(Boolean));
else if (cmd === 'refs') await (await import('./refs.mjs')).refs([name, ...rest].filter(Boolean));
else if (!cmd || !name) console.log(usage);
else if (cmd === 'new') {
  if (existsSync(gameDir(name))) throw new Error('already exists: ' + gameDir(name));
  await cp(gameDir('template'), gameDir(name), { recursive: true, filter: (s) => !s.endsWith('shots') });
  console.log('created games/' + name);
} else if (cmd === 'test') done(await (await import('./test.mjs')).test(name));
else if (cmd === 'export') done(await (await import('./export.mjs')).exportGame(name, rest[0], rest.slice(1)));
else if (cmd === 'film') done(await (await import('./film.mjs')).film(name, rest[0], rest.slice(1)));
else if (cmd === 'build') print(await (await import('./build.mjs')).build(name));
else if (cmd === 'shot') done(await (await import('./shot.mjs')).shot(name, { query: rest[0] }));
else if (cmd === 'check') {
  const t = await (await import('./test.mjs')).test(name);
  print(t);
  if (!t.ok) process.exitCode = 1; else done(await (await import('./shot.mjs')).shot(name));
} else if (cmd === 'bob') {
  const bin = process.env.BOB_BIN || path.resolve(ROOT, '../../bob-eval/bob/target/bob-metal');
  if (!existsSync(bin)) throw new Error('bob not found; set BOB_BIN or use engine/forge.js instead');
  const out = path.join(gameDir(name), 'assets'), srcDir = path.join(out, 'src');
  await mkdir(out, { recursive: true });
  const files = rest[0] ? [path.resolve(rest[0])]
    : (await readdir(srcDir)).filter((f) => f.endsWith('.pipe') && !f.startsWith('_')).sort().map((f) => path.join(srcDir, f));
  const tmp = await mkdtemp(path.join(tmpdir(), 'kiln-bob-'));
  for (const src of files) {
    // A _lib.pipe beside a script is its shared prelude.
    const lib = path.join(path.dirname(src), '_lib.pipe');
    const text = (existsSync(lib) ? await readFile(lib, 'utf8') + '\n' : '') + await readFile(src, 'utf8');
    const full = path.join(tmp, path.basename(src)), glb = path.join(out, path.basename(src, '.pipe') + '.glb');
    await writeFile(full, text);
    execFileSync(bin, ['eval', '--strict', '--scene', '--out', glb, full], { encoding: 'utf8' });
    console.log(path.relative(ROOT, glb));
  }
  await rm(tmp, { recursive: true, force: true });
} else console.log(usage);
