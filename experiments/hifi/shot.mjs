// node shot.mjs : bundle viewer.js into side-by-side.html and screenshot it in headless Chrome.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = await esbuild.build({ entryPoints: [path.join(here, 'viewer.js')], bundle: true, format: 'esm', minify: true, write: false,
  loader: { '.glb': 'binary' }, nodePaths: [path.join(here, '../../node_modules')] });
const html = path.join(here, 'side-by-side.html');
await writeFile(html, '<!doctype html><meta charset="utf-8"><title>Side by side</title><style>body{margin:0;overflow:hidden}</style><body><script type="module">'
  + out.outputFiles[0].text.replaceAll('</script', '<\\/script') + '</script>');

const profile = await mkdtemp(path.join(tmpdir(), 'kiln-chrome-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0',
  '--user-data-dir=' + profile, '--no-first-run', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let port;
  for (let i = 0; i < 100 && !port; i++) { await sleep(100); port = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0]; }
  const target = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pending = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { pending.get(m.id)?.(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') console.log('ERR', m.params.exceptionDetails.exception?.description?.slice(0, 600));
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) console.log(m.params.type, m.params.args.map((a) => a.value || a.description).join(' ').slice(0, 300));
  };
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result.value;
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  for (const [name, hash] of [['wide', ''], ['close', '#close'], ['fallback', '#webgl']]) {
    await send('Page.navigate', { url: 'about:blank' });
    await send('Page.navigate', { url: pathToFileURL(html).href + hash });
    let done;
    for (let i = 0; i < 100 && !done; i++) { await sleep(200); done = await js('window.__done || null'); }
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile(path.join(here, name + '.png'), Buffer.from(shot.data, 'base64'));
    console.log(name, done ? done.backend : 'NEVER FINISHED');
  }
  ws.close();
} finally {
  const gone = new Promise((r) => chrome.once('exit', r));
  chrome.kill();
  await Promise.race([gone, sleep(3000)]);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
