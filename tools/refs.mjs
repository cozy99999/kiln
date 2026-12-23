// Real photographs to build from, out of Wikimedia Commons. They are looked at and measured, never shipped.
// Usage: node tools/kiln.mjs refs <game>                               (list what the game has)
//        node tools/kiln.mjs refs <game> <subject> "<search>" [count]  (fetch into games/<game>/refs/<subject>/)
//        ...  <search> may be "Category:<Commons category>"; count is up to 40 (default 8)
// Photos the user supplies go in games/<game>/refs/user/ and come first.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { gameDir } from './common.mjs';

const AGENT = 'kiln-asset-fetcher/1.0';
const API = 'https://commons.wikimedia.org/w/api.php';
const HOSTS = ['upload.wikimedia.org', 'thumb.wikimedia.org'];
const FREE = /^(cc0|cc[ -]by([ -]sa)?\b|public domain|pd\b)/i;
const IMAGE = /\.(jpe?g|png|webp|heic)$/i;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/[|\r\n\s]+/g, ' ').trim().slice(0, 80);

// Commons answers "too busy" or 429 now and then; pace the calls, back off and try again.
let last = 0;
async function get(url) {
  for (let i = 0; ; i++) {
    await wait(Math.max(0, last + 1500 - Date.now()));
    last = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': AGENT } });
    const body = Buffer.from(await res.arrayBuffer());
    const busy = res.status === 429 || res.status >= 500 || (body.length < 4000 && /too-busy|ratelimit|maxlag/.test(body.toString()));
    if (res.ok && !busy) return body;
    if (i === 5) throw new Error(`Wikimedia is busy or refused (HTTP ${res.status}); try again in a minute`);
    await wait(Math.max(Number(res.headers.get('retry-after')) * 1000 || 0, Math.min(10000 * 2 ** i, 60000)));
  }
}

// One page of results (the API gives anonymous callers at most 50). "Category:..." lists that Commons category,
// which needs no search engine, so it still answers when search is overloaded.
async function search(query, from = {}) {
  const category = query.startsWith('Category:');
  const q = new URLSearchParams({
    action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime', iiurlwidth: '1280',
    ...(category
      ? { generator: 'categorymembers', gcmtitle: query, gcmtype: 'file', gcmlimit: '50' }
      : { generator: 'search', gsrsearch: `filetype:bitmap ${query}`, gsrnamespace: '6', gsrlimit: '50' }),
    ...from,
  });
  const data = JSON.parse(await get(`${API}?${q}`));
  if (data.error) throw new Error(data.error.info);
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return { pages, next: data.continue };
}

async function list(root) {
  if (!existsSync(root)) return console.log('no reference photos yet');
  for (const d of await readdir(root, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const files = (await readdir(join(root, d.name))).filter((f) => IMAGE.test(f)).sort();
    console.log(`${d.name}${d.name === 'user' ? ' (supplied by the user: use these first)' : ''}: ${files.map((f) => join(root, d.name, f)).join('  ') || '(empty)'}`);
  }
}

export async function refs([game, subject, query, count = '5']) {
  if (!game) throw new Error('usage: refs <game> [subject "search words" [count]]');
  const root = join(gameDir(game), 'refs');
  if (!subject) return list(root);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(subject) || subject === 'user') throw new Error('subject must be lowercase letters, digits, dashes (and not "user")');
  if (!query) throw new Error('give the search words, e.g.  refs ' + game + ' ' + subject + ' "san francisco victorian house"');
  const want = Math.min(Math.max(Number(count) || 8, 1), 40);
  const dir = join(root, subject);
  await mkdir(dir, { recursive: true });
  const sources = join(dir, 'SOURCES.md');
  let log = existsSync(sources) ? await readFile(sources, 'utf8') : '| file | title | author | licence | page |\n|---|---|---|---|---|\n';
  let n = (await readdir(dir)).filter((f) => IMAGE.test(f)).length, got = 0;
  // Commons wants every word to match, so a long query often finds nothing: drop words from the end until it does.
  const words = query.trim().split(/\s+/);
  let used = query.trim(), result = await search(used);
  while (!used.startsWith('Category:') && !result.pages.length && words.length > 2) { words.pop(); used = words.join(' '); result = await search(used); }
  if (used !== query.trim()) console.log(`nothing for "${query}"; searching "${used}" (check these photos show the right thing)`);
  for (let turn = 0; got < want && turn < 4; turn++, result = got < want && result.next ? await search(used, result.next) : { pages: [] }) for (const page of result.pages) {
    if (got === want) break;
    const info = page.imageinfo?.[0], meta = info?.extmetadata ?? {};
    const licence = clean(meta.LicenseShortName?.value);
    if (!info || info.width < 1000 || !['image/jpeg', 'image/png'].includes(info.mime) || !FREE.test(licence)) continue;
    if (log.includes(info.descriptionurl)) continue;
    const src = new URL(info.thumburl || info.url);
    if (src.protocol !== 'https:' || !HOSTS.includes(src.hostname)) continue;
    let body;
    try { body = await get(src.href); } catch (e) { console.log(`skipped one photo: ${e.message}`); continue; }
    const ext = body[0] === 0xff && body[1] === 0xd8 ? 'jpg' : body.subarray(1, 4).toString() === 'PNG' ? 'png' : null;
    if (!ext) continue;
    const file = String(++n).padStart(2, '0') + '.' + ext;
    await writeFile(join(dir, file), body);
    log += `| ${file} | ${clean(page.title.replace(/^File:/, ''))} | ${clean(meta.Artist?.value)} | ${licence} | ${info.descriptionurl} |\n`;
    await writeFile(sources, log);
    console.log(join(dir, file), '-', clean(page.title.replace(/^File:/, '')));
    got++;
  }
  if (!got) console.log('nothing usable found; try other words (a place or model name works better than adjectives)');
}
