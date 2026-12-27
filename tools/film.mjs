// kiln film <game> <takes.json> [take names...]: frame-exact 60 fps masters (picture + the game's own sound) in promo/footage/.
// Headless Chrome over CDP as in shot.mjs. A virtual clock (film-inject.js) moves exactly 1/60 s per captured frame,
// and the game's AudioContext is swapped for an OfflineAudioContext rendered one frame at a time.
// takes.json: [{ name, seed, hour, tick, cam, t, camFn, seconds, hud, speed, sound }]
//   camFn: JS source "(t) => ({pos:[x,y,z], look:[x,y,z], fov})", t = seconds into the take; overrides cam.
//   settle: frames stepped before filming (default 30; the first ~20 frames after a cut are hazy). score:false mutes the generative music (effects only).
//   tick: sim tick to skip to before filming; speed: sim speed (default 1 = normal game speed).
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, gameDir } from './common.mjs';
import { build } from './build.mjs';

const CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = path.resolve(ROOT, '../promo/footage');

export async function film(name, takesFile, only = []) {
  gameDir(name);
  const { file } = await build(name);
  const inject = await readFile(path.join(ROOT, 'tools/film-inject.js'), 'utf8');
  const takes = JSON.parse(await readFile(path.resolve(takesFile), 'utf8')).filter((t) => !only.length || only.includes(t.name));
  await mkdir(OUT, { recursive: true });
  const report = [];
  for (const take of takes) report.push(await shoot(name, file, inject, take));
  return { ok: report.every((r) => !r.errors.length), report };
}

async function shoot(name, file, inject, take) {
  const W = take.width ?? 1920, H = take.height ?? 1080, FPS = 60, frames = Math.round(take.seconds * FPS);
  const profile = await mkdtemp(path.join(tmpdir(), 'kiln-film-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run',
    '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--autoplay-policy=no-user-gesture-required', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
  const errors = [];
  try {
    let port;
    for (let i = 0; i < 100 && !port; i++) { await sleep(100); port = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0]; }
    if (!port) throw new Error('Chrome did not start');
    const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pending = new Map();
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 300) || m.params.exceptionDetails.text);
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      pending.set(++id, (m) => (m.error ? reject(new Error(method + ': ' + m.error.message)) : resolve(m.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
    const js = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    await send('Runtime.enable'); await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `${inject}\n;window.__film.length = ${Math.ceil((frames / FPS + 0.5) * 48000)};` });
    await send('Page.navigate', { url: pathToFileURL(file).href + `?seed=${take.seed ?? 7}` });
    for (let i = 0; i < 200; i++) { await sleep(150); if (await js('!!window.__kiln?.ready')) break; }
    if (!(await js('!!window.__kiln?.ready'))) throw new Error('game never became ready: ' + errors.join(' / '));
    await sleep(500);
    await js('__film.start()');
    // set the scene on virtual time: sim skipped ahead, hour fixed, camera placed, HUD as asked
    await js(`__kiln.setSpeed(0); if (__kiln.sim.tick > ${take.tick ?? 0}) throw new Error('sim already past tick ' + __kiln.sim.tick); __kiln.advance(${take.tick ?? 0} - __kiln.sim.tick); __kiln.setHour(${take.hour ?? 11});`);
    if (take.camFn) await js(`window.__camFn = (${take.camFn}); __kiln.view(__camFn(0));`);
    else await js(`__kiln.shot(${take.cam ?? 0}, ${take.t ?? 0})`);
    if (take.sim) await js(`Object.assign(__kiln.sim, ${JSON.stringify(take.sim)})`);
    await js(`document.querySelectorAll('body > :not(canvas):not(script)').forEach((e) => { e.style.visibility = ${take.hud !== true} ? 'hidden' : ''; })`);
    // two frames to settle (the first frame after a cut is only camera and shadows), then sound starts and the clock is zeroed
    for (let i = 0; i < (take.settle ?? 30); i++) await js('__film.step()');
    let audio = false;
    if (take.sound !== false) { if (take.score === false) await js('__kiln.engine.audio.score = false'); await js('__kiln.engine.setSound(true)'); audio = await js('__film.audioBegin()'); }
    await js(`__kiln.setSpeed(${take.speed ?? 1}); window.__f0 = __film.frames`);
    const tmp = path.join(OUT, `${name}-${take.name}`);
    const silent = tmp + '.video.mp4';
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', take.png ? 'png' : 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let f = 0; f < frames; f++) {
      if (take.camFn) await js(`__kiln.engine.director.pin(__camFn(${f / FPS}))`);
      await js('__film.step()');
      const { data } = await send('Page.captureScreenshot', take.png ? { format: 'png' } : { format: 'jpeg', quality: 97 });
      if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end(); await new Promise((r) => ff.once('close', r));
    const wall = (Date.now() - t0) / 1000;
    let wav = null;
    if (audio) {
      const b64 = await js('__film.audioEnd()');
      wav = tmp + '.pcm'; await writeFile(wav, Buffer.from(b64, 'base64'));
    }
    errors.push(...(await js('__kiln.errors')));
    const stats = await js('__kiln.stats()');
    ws.close();
    const out = tmp + '.mp4';
    const args = ['-y', '-loglevel', 'error', '-i', silent];
    if (wav) args.push('-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', wav, '-c:a', 'aac', '-b:a', '256k', '-shortest');
    args.push('-c:v', 'copy', '-movflags', '+faststart', out);
    await new Promise((r, j) => spawn('ffmpeg', args, { stdio: 'inherit' }).once('close', (c) => (c ? j(new Error('mux failed')) : r())));
    // the raw audio is kept beside the master as a wav for checks
    if (wav) await new Promise((r) => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', wav, tmp + '.wav']).once('close', r));
    await rm(silent, { force: true }); if (wav) await rm(wav, { force: true });
    return { take: take.name, out: path.relative(path.resolve(ROOT, '..'), out), frames, seconds: take.seconds, wallSeconds: +wall.toFixed(1), captureSecPerFootageSec: +(wall / take.seconds).toFixed(1), audio, tick: stats.tick, backend: stats.backend, errors };
  } finally {
    const exited = new Promise((r) => chrome.once('exit', r));
    chrome.kill();
    await Promise.race([exited, sleep(3000)]);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}
