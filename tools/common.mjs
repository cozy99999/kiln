import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function gameDir(name) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name || '')) throw new Error('game name must be lowercase letters, digits, dashes: ' + name);
  return path.join(ROOT, 'games', name);
}
export const config = async (name) => JSON.parse(await readFile(path.join(gameDir(name), 'game.json'), 'utf8'));
