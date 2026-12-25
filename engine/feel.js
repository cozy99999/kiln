// The small answers a player's hands and eyes expect: recoil, a lens that breathes, red edges when hurt, streaks.
//   const feel = createFeel(camera, { onStreak: (n, own) => hud.call(...) });
//   on a shot: feel.kick(0.006)      on damage: feel.hurt(dmg / 100)      on a kill: feel.kill()
//   feel.hurt(k, { x, z }) also shows a red arc round the sights that keeps pointing at the attacker
//   each frame, after the camera has been placed: feel.update(dt, { fov: 58, health: hp / 100, live: true })
// Purely cosmetic: aim is read before update(), so recoil never moves where a round goes.

const MARKS = [[4, 'Multi kill'], [8, 'Rampage'], [14, 'Exterminator'], [24, 'Annihilation']];

export function createFeel(camera, { marks = MARKS, gap = 1.6, onStreak = () => {} } = {}) {
  const veil = document.createElement('div');
  veil.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;z-index:1;background:radial-gradient(ellipse at center,transparent 52%,rgba(190,12,4,.42) 84%,rgba(120,0,0,.78) 100%)';
  document.body.prepend(veil);
  // a pool of arcs: each remembers where the blow came from and turns as the player turns
  const arcs = [0, 1, 2, 3].map(() => {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:50%;top:50%;width:34vh;height:34vh;margin:-17vh 0 0 -17vh;pointer-events:none;opacity:0;z-index:2;border-radius:50%;'
      + 'background:conic-gradient(from -24deg,transparent 0deg,rgba(255,48,24,.95) 24deg,transparent 48deg);'
      + '-webkit-mask:radial-gradient(closest-side,transparent 88%,#000 90%);mask:radial-gradient(closest-side,transparent 88%,#000 90%)';
    document.body.append(el);
    return { el, x: 0, z: 0, life: 0 };
  });
  let pitch = 0, yaw = 0, roll = 0, vp = 0, pain = 0, lens = 0, beat = 0;
  let count = 0, since = 99, rank = -1;
  return {
    /** Recoil in radians of climb; sideways and roll follow by chance (looks only, so Math.random is fine). */
    kick(k = 0.006) { vp += k * 26; yaw += (Math.random() - 0.5) * k * 0.9; roll += (Math.random() - 0.5) * k * 1.6; },
    hurt(k, from) {
      if (from) {
        const near = arcs.find((a) => a.life > 0 && Math.hypot(a.x - from.x, a.z - from.z) < 2.5) ?? arcs.reduce((a, b) => (b.life < a.life ? b : a));
        near.x = from.x; near.z = from.z; near.life = 1;
      }
      pain = Math.min(1, pain + 0.25 + k * 1.6); roll += (Math.random() - 0.5) * 0.05 * Math.min(1, k * 4);
    },
    kill(n = 1) {
      count = since < gap ? count + n : n; since = 0;
      if (count === n) rank = -1;
      let at = -1; while (at + 1 < marks.length && count >= marks[at + 1][0]) at++;
      if (at > rank) { rank = at; onStreak(marks[at][1], count, at); }
    },
    get streak() { return since < gap ? count : 0; },
    update(dt, { fov, health = 1, live = true } = {}) {
      const d = Math.min(dt, 0.05);
      since += d; beat += d;
      vp += (-pitch * 420 - vp * 30) * d; pitch += vp * d;
      yaw *= Math.exp(-d * 14); roll *= Math.exp(-d * 11); pain *= Math.exp(-d * 2.6);
      const low = live && health > 0 ? Math.max(0, 1 - health / 0.4) : 0;
      veil.style.opacity = live ? Math.min(1, pain + low * (0.45 + 0.25 * Math.sin(beat * 7))).toFixed(3) : 0;
      const m = camera.matrixWorld.elements, px = camera.position.x, pz = camera.position.z;
      for (const a of arcs) {
        if (a.life <= 0) continue;
        a.life = live ? Math.max(0, a.life - d * 1.1) : 0;
        const dx = a.x - px, dz = a.z - pz;
        a.el.style.opacity = Math.min(1, a.life * 1.8).toFixed(2);
        a.el.style.transform = `rotate(${Math.atan2(dx * m[0] + dz * m[2], -(dx * m[8] + dz * m[10])).toFixed(3)}rad)`;
      }
      if (!live) { lens = 0; return; }
      if (fov) {
        lens = lens ? lens + (fov - lens) * (1 - Math.exp(-d * 14)) : fov;
        if (Math.abs(camera.fov - lens) > 0.01) { camera.fov = lens; camera.updateProjectionMatrix(); }
      }
      camera.rotateX(pitch); camera.rotateY(yaw); camera.rotateZ(roll);
    },
  };
}
