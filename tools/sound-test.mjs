// Render a game's sound bank offline in headless Chrome and report level, length and brightness:
// node tools/sound-test.mjs <game>. Numbers catch silent, clipping or far-too-long sounds; they are not ears.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gameDir } from './common.mjs';

const CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const name = process.argv[2];
if (!name) throw new Error('usage: node tools/sound-test.mjs <game>');
const strip = async (f) => (await readFile(f, 'utf8')).replace(/^export /gm, '');
const code = await strip(new URL('../engine/sfx.js', import.meta.url)) + await strip(path.join(gameDir(name), 'sounds.js'));
// evaluated in a blank page over DevTools: --dump-dom would not wait for offline rendering to finish
const measure = async () => {
  const rows = {};
  for (const [id, s] of Object.entries(SOUNDS)) {
    const rate = 44100, ctx = new OfflineAudioContext(1, rate * 5, rate);
    voice(ctx, ctx.destination, typeof s.layers === 'function' ? s.layers() : s.layers, 0);
    const d = (await ctx.startRendering()).getChannelData(0);
    let peak = 0, sum = 0, end = 0, cross = 0;
    for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); peak = Math.max(peak, v); if (v > 0.003) end = i; }
    for (let i = 1; i <= end; i++) { sum += d[i] * d[i]; if ((d[i] > 0) !== (d[i - 1] > 0)) cross++; }
    rows[id] = { peak: +peak.toFixed(2), rms: +Math.sqrt(sum / (end || 1)).toFixed(3), seconds: +(end / rate).toFixed(2), hz: Math.round(cross / 2 / ((end || 1) / rate)) };
  }
  return rows;
};

const profile = await mkdtemp(path.join(tmpdir(), 'kiln-sound-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
try {
  let port;
  for (let i = 0; i < 100 && !port; i++) { await sleep(100); port = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0]; }
  if (!port) throw new Error('Chrome did not start');
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const answer = new Promise((r) => { ws.onmessage = ({ data }) => r(JSON.parse(data)); });
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `${code}\n;(${measure})()`, returnByValue: true, awaitPromise: true } }));
  const { result, error } = await answer;
  if (error || result.exceptionDetails) throw new Error(error?.message || result.exceptionDetails.exception?.description);
  const rows = result.result.value;
  console.table(rows);
  const silent = Object.keys(rows).filter((k) => rows[k].peak < 0.03);
  if (silent.length) { console.error('silent: ' + silent.join(', ')); process.exitCode = 1; }
  ws.close();
} finally {
  chrome.kill();
  await sleep(300);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
