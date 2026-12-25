// Drive the built game in headless Chrome (DevTools protocol, no extra deps): screenshots, errors, fps.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gameDir, config } from './common.mjs';
import { build } from './build.mjs';

const CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function shot(name, { width, height, query = '' } = {}) {
  // "only=tv,racing" shoots just those, for quick comparisons; it can sit beside other flags ("off=wet&only=tv")
  const only = /(?:^|&)only=([^&]*)/.exec(query)?.[1].split(',');
  query = query.replace(/(^|&)only=[^&]*/, '').replace(/^&/, '');
  const cfg = await config(name), { file, bytes } = await build(name);
  width ??= cfg.shotSize?.[0] ?? 1280;
  height ??= cfg.shotSize?.[1] ?? 720;
  const profile = await mkdtemp(path.join(tmpdir(), 'kiln-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run',
    '--use-angle=' + (process.platform === 'darwin' ? 'metal' : 'default'), '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', 'about:blank'], { stdio: 'ignore' });
  const errors = [], shots = [];
  let backend, quality;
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
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 400) || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' ').slice(0, 400));
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      pending.set(++id, (m) => (m.error ? reject(new Error(method + ': ' + m.error.message)) : resolve(m.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
    const js = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
    await send('Runtime.enable'); await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const load = async () => {
      await send('Page.navigate', { url: 'about:blank' });
      await send('Page.navigate', { url: pathToFileURL(file).href + (query ? '?' + query : '') });
      for (let i = 0; i < 100; i++) { await sleep(150); if (await js('!!window.__kiln?.ready')) break; }
      if (!(await js('!!window.__kiln?.ready'))) throw new Error('game never became ready: ' + errors.join(' / '));
    };
    await load();
    const gpu = await js("(()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'unknown'})()");
    // a query ("quality=low", "gpu=webgl") shoots into shots/<query>/ so the default set stays put
    const out = path.join(gameDir(name), 'shots', query.replace(/[^a-z0-9=]+/gi, '_'));
    await mkdir(out, { recursive: true });
    await js('__kiln.setSpeed(0)');
    let last = 0;
    for (const s of only ? cfg.shots.filter((s) => only.includes(s.name)) : cfg.shots) {
      // the sim only runs forwards: a shot at an earlier tick starts the game again
      if ((s.ticks ?? 1) < last) { errors.push(...(await js('__kiln.errors'))); await load(); await js('__kiln.setSpeed(0)'); }
      last = s.ticks ?? 1;
      // "pos" + "look" give an exact viewpoint; otherwise "cam" picks one of the view's shots
      const camera = s.pos ? `__kiln.view(${JSON.stringify({ pos: s.pos, look: s.look, fov: s.fov, shift: s.shift })})` : `__kiln.shot(${s.cam ?? 0}, ${s.t ?? 0})`;
      await js(`__kiln.advance(Math.max(0, ${s.ticks ?? 1} - __kiln.sim.tick)); __kiln.setHour(${s.hour ?? 11}); ${camera}; __kiln.setSpeed(${s.speed ?? 1})`);
      if (s.sim) await js(`Object.assign(__kiln.sim, ${JSON.stringify(s.sim)})`); // e.g. {"human": true} to photograph the player's HUD
      await js(`document.querySelectorAll('body > :not(canvas):not(script)').forEach((e) => { e.style.visibility = ${(s.hud ?? cfg.hud) === false} ? 'hidden' : ''; })`);
      await sleep(1800);
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      const png = path.join(out, s.name + '.png');
      await writeFile(png, Buffer.from(data, 'base64'));
      const stats = await js('__kiln.stats()');
      backend = stats.backend; quality = stats.quality;
      shots.push({ png, fps: stats.fps, drawCalls: stats.drawCalls, triangles: stats.triangles, tick: stats.tick });
      await js('__kiln.setSpeed(0)');
    }
    errors.push(...(await js('__kiln.errors')));
    const budget = query.includes('budget') ? await js('__kiln.budget()') : undefined;
    ws.close();
    return { ok: errors.length === 0, gpu, backend, quality, bytes, errors: errors.slice(0, 8), shots, budget };
  } finally {
    const exited = new Promise((r) => chrome.once('exit', r));
    chrome.kill();
    await Promise.race([exited, sleep(3000)]);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}
