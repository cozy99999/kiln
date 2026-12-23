// What a shell does where it lands: damage, craters, broken blocks, collapsing cover, felled trees.
import { crater, blastBlocks, cellCentre, heightAt } from './world.js';
import { tankDistance, SPLASH } from './shell.js';

export function hurt(sim, t, amount, text) {
  if (t.dead || amount < 1) return 0;
  const done = Math.min(t.hp, Math.round(amount));
  t.hp -= done;
  sim.stats.damage += done;
  sim.events.push({ type: 'damage', side: t.side, amount: done, hp: t.hp, text, pos: [t.x, t.y + 2, t.z] });
  if (!t.hp) kill(sim, t, text);
  return done;
}

export function kill(sim, t, cause) {
  if (t.dead) return;
  t.dead = true; t.hp = 0; t.drive = 0; t.speed = 0;
  sim.events.push({ type: 'destroyed', side: t.side, cause, pos: [t.x, t.y + 1.5, t.z] });
}

export function explode(sim, hit, shell) {
  const w = sim.world, { x, y, z, kind } = hit, pos = [x, y, z];
  sim.events.push({ type: 'impact', pos, kind, part: hit.part });
  if (kind === 'out' || kind === 'water') return;
  for (const t of sim.tanks) {
    if (hit.tank === t) {
      const top = -shell.vy > Math.abs(shell.vx), low = hit.part === 'hull' && y - t.y < 0.7;
      const mult = (hit.part === 'turret' ? 1.25 : 1) * (top ? 1.15 : 1);
      if (low) t.tracks = true;
      hurt(sim, t, 60 * mult * sim.R.range(0.9, 1.1), low ? 'Track hit' : top ? 'Top armour hit' : hit.part === 'turret' ? 'Turret hit' : 'Hull hit');
    } else {
      const d = tankDistance(t, x, y, z);
      if (d < SPLASH) hurt(sim, t, 45 * (1 - d / SPLASH) * sim.R.range(0.9, 1.1), 'Blast');
    }
  }
  if (y - heightAt(w, x, z) < 2) {
    crater(w, x, z, 4, 1.7);
    sim.stats.craters++;
    sim.events.push({ type: 'crater', pos, radius: 4 });
  }
  const { broken, fallen } = blastBlocks(w, x, y, z, 3.4, 2);
  const cells = (list) => list.map(({ g, i }) => ({ g: w.grids.indexOf(g), i, pos: cellCentre(g, i), mat: g.mat }));
  if (broken.length || fallen.length) {
    sim.stats.blocks += broken.length + fallen.length;
    sim.events.push({ type: 'blocks', broken: cells(broken), fallen: cells(fallen), pos });
  }
  for (const t of sim.tanks) {
    let n = 0;
    for (const { g, i } of fallen) {
      const [cx, cy, cz] = cellCentre(g, i);
      if (Math.abs(cx - t.x) < 3.8 && Math.abs(cz - t.z) < 2.2 && cy > t.y + 1.5) n++;
    }
    if (n) hurt(sim, t, Math.min(80, 4 * n), 'Crushed by falling masonry');
  }
  w.trees.forEach((tree, index) => {
    if (tree.down || Math.hypot(tree.x - x, tree.z - z) > 6 || y > tree.y + tree.h) return;
    tree.down = true;
    sim.events.push({ type: 'tree', index, from: pos });
  });
}
