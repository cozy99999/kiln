// The player's eye: over the turret while aiming, after the shell in flight, then on the hit.
import { heightAt } from './world.js';

export function createCamera(engine, sim, effects) {
  const pos = [0, 20, 40], look = [0, 0, 0], last = [0, 0, 0], dir = [1, 0, 0];
  let fov = 52, fresh = true, mode = '', clock = 0;
  const state = { impact: null, zoom: false, eye: 0 };

  function target() {
    const t = sim.tanks[state.eye], o = sim.tanks[1 - state.eye], h = t.heading;
    const c = Math.cos(t.aim.yaw), s = Math.sin(t.aim.yaw), fx = h * c, fz = h * s;
    if (sim.phase === 'flight') {
      const p = sim.shell;
      return { mode: 'shell', pos: [p.x - dir[0] * 11, p.y - dir[1] * 5 + 2.6, p.z - dir[2] * 11 + 2.5], look: [p.x + dir[0] * 4, p.y + dir[1] * 3, p.z + dir[2] * 4], fov: 50, rate: 9 };
    }
    if (sim.phase === 'settle' && state.impact) {
      const p = state.impact, from = Math.sign(t.x - p[0]) || -h;
      return { mode: 'hit', pos: [p[0] + from * 17, p[1] + 8, p[2] + 15], look: [p[0], p[1] + 1, p[2]], fov: 46, rate: 2.5 };
    }
    if (sim.phase === 'over') {
      const d = sim.tanks[sim.winner === 0 ? 1 : 0], a = clock * 0.18;
      return { mode: 'over', pos: [d.x + Math.cos(a) * 15, d.y + 6, d.z + Math.sin(a) * 15], look: [d.x, d.y + 1.6, d.z], fov: 44, rate: 2 };
    }
    if (state.zoom) {
      const from = [t.x + fx * 2, t.y + 4.2, t.z + fz * 2], to = [o.x, o.y + 1.5, o.z];
      // A ridge in the way would fill the glass: lift the eye until the sight line clears it.
      for (let s = 0.05; s < 0.9; s += 0.025) {
        const ground = heightAt(sim.world, from[0] + (to[0] - from[0]) * s, from[2] + (to[2] - from[2]) * s);
        from[1] = Math.max(from[1], (ground + 4 - to[1] * s) / (1 - s));
      }
      return { mode: 'glass', pos: from, look: to, fov: Math.max(5, Math.min(30, 1700 / Math.abs(o.x - t.x))), rate: 8 };
    }
    // The commander's view: head out of the hatch, gun and turret roof below.
    const e = [t.x - fx * 9 + fz * 1.3, t.y + 5.7, t.z - fz * 9 - fx * 1.3];
    e[1] = Math.max(e[1], heightAt(sim.world, e[0], e[2]) + 2.2);
    return { mode: 'aim', pos: e, look: [t.x + fx * 30, e[1] + 30 * Math.tan(0.07 + (t.aim.elev - 0.785) * 0.2), t.z + fz * 30], fov: 58, rate: 5 };
  }

  return {
    state,
    reset() { fresh = true; state.impact = null; },
    update(dt) {
      clock += dt;
      if (sim.phase === 'flight') {
        const p = sim.shell, v = [p.x - last[0], p.y - last[1], p.z - last[2]], n = Math.hypot(...v);
        if (mode !== 'shell') { const t = sim.tanks[sim.turn]; dir[0] = t.heading * Math.cos(t.aim.elev); dir[1] = Math.sin(t.aim.elev); dir[2] = 0; }
        else if (n > 0.01) for (let i = 0; i < 3; i++) dir[i] = v[i] / n;
        last[0] = p.x; last[1] = p.y; last[2] = p.z;
      }
      const g = target();
      // Cut rather than glide between places far apart.
      const cut = fresh || (g.mode !== mode && g.mode !== 'glass' && mode !== 'glass' && g.mode !== 'hit');
      const k = cut ? 1 : 1 - Math.exp(-dt * g.rate), kl = cut || g.mode === 'shell' ? 1 : k;
      for (let i = 0; i < 3; i++) { pos[i] += (g.pos[i] - pos[i]) * (g.mode === 'shell' && !cut ? 1 : k); look[i] += (g.look[i] - look[i]) * kl; }
      fov += (g.fov - fov) * k; mode = state.mode = g.mode; fresh = false;
    },
    shot() {
      const q = effects.shake * 0.5;
      return { pos: [pos[0] + Math.sin(clock * 71) * q, pos[1] + Math.sin(clock * 93) * q, pos[2]], look, fov, snap: true };
    },
  };
}
