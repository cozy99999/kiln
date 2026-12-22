// Print a game's metrics over time: node tools/probe.mjs <game> [seed] [ticks]
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { gameDir } from './common.mjs';
const [name, seed = 7, ticks = 8000] = process.argv.slice(2);
const sim = (await import(pathToFileURL(path.join(gameDir(name), 'sim.js')).href)).createSim(+seed);
for (let i = 1; i <= ticks; i++) { sim.step(); sim.events.length = 0; if (i % (ticks / 10) === 0) console.log(i, JSON.stringify(sim.metrics())); }
