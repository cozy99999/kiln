// A town in tiles. One merged mesh per street draws every lap board in the shadow map, the prepass and the colour pass, at any distance.
// Chunks sorts Forge parts by size instead: 'bulk' (walls, roofs) casts shadows; 'mid' (window panes, posts) casts none; 'fine' (boards,
// sills, glazing bars, wires) casts none and is drawn only near the camera, where it can be seen.
//   const town = new Chunks({ skin: SKIN });
//   town.at(x, z).box(3, 2, 1, 'brick', { at: [x, 0, z] });      // a Forge; { tier: 'bulk' | 'mid' | 'fine' } overrides the sorting
//   town.finish(scene, forgeMaterial());
//   town.update(camera);                                          // every frame
import * as THREE from 'three';
import { Forge } from './forge.js';

const TIERS = ['bulk', 'mid', 'fine'];

/** size = the part's own dimensions, largest first, before it was turned (a turned board has a big world box). */
function tierOf([long, wide, thick]) {
  if (wide >= 2 || (wide >= 0.6 && thick >= 0.3)) return 'bulk';
  return wide >= 0.5 || thick >= 0.15 || long === 0 ? 'mid' : 'fine';
}

export class Chunks {
  constructor({ skin = {}, size = 80, near = 110 } = {}) { this.skin = skin; this.size = size; this.near = near; this.tiles = new Map(); this.fine = []; }

  /** The Forge of the tile under (x, z). Extra geometry can be pushed on its .parts with userData.tier set. */
  at(x, z) {
    const key = Math.floor(x / this.size) + ':' + Math.floor(z / this.size);
    if (!this.tiles.has(key)) this.tiles.set(key, new Forge(this.skin));
    return this.tiles.get(key);
  }

  finish(scene, material) {
    for (const f of this.tiles.values()) {
      const all = f.parts;
      for (const tier of TIERS) {
        f.parts = all.filter((g) => (g.userData.tier ?? (g.userData.size ? tierOf(g.userData.size) : 'bulk')) === tier);
        if (!f.parts.length) continue;
        const mesh = new THREE.Mesh(f.build(), material);
        mesh.castShadow = tier === 'bulk'; mesh.receiveShadow = true;
        mesh.name = 'chunk-' + tier;
        scene.add(mesh);
        if (tier === 'fine') this.fine.push(mesh);
      }
    }
    this.tiles.clear();
    return this;
  }

  /** Hides trim out of reach. A narrow lens reaches further, so a long shot keeps its detail. */
  update(camera) {
    const reach = this.near * Math.min(3, 0.6 / Math.tan((camera.fov ?? 60) * Math.PI / 360));
    for (const m of this.fine) { const s = m.geometry.boundingSphere; m.visible = s.center.distanceTo(camera.position) - s.radius < reach; }
  }
}
