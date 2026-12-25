// Procedural stepping for any number of legs (pure math, safe in sim.js). Feet stay planted in the world
// until they fall behind their resting spot, then swing there in an arc. Legs in one group move together,
// and never while another group is in the air.
export function createGait({ legs, stepHeight = 0.3, stepTime = 0.18, threshold = 0.35, ground = () => 0 }) {
  const feet = legs.map(() => ({ x: 0, y: 0, z: 0, swing: -1, from: null, to: null }));
  let started = false;
  const spot = (leg, b) => {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), [hx, hz] = leg.home; // home: [left, forward]
    return { x: b.x + hx * c + hz * s, z: b.z - hx * s + hz * c };
  };
  function place(b) {
    legs.forEach((l, i) => {
      const p = spot(l, b);
      Object.assign(feet[i], { x: p.x, z: p.z, y: ground(p.x, p.z), swing: -1 });
    });
    started = true;
  }
  /** body = { x, z, yaw, vx, vz } */
  function update(dt, body) {
    if (!started) place(body);
    const vx = body.vx || 0, vz = body.vz || 0;
    const speed = Math.hypot(vx, vz);
    const time = stepTime / Math.max(1, speed * stepTime / (threshold * 1.2)); // quicker steps when running
    for (let i = 0; i < legs.length; i++) {
      const f = feet[i];
      if (f.swing < 0) continue;
      f.swing = Math.min(1, f.swing + dt / time);
      const t = f.swing, k = t * t * (3 - 2 * t);
      f.x = f.from.x + (f.to.x - f.from.x) * k;
      f.z = f.from.z + (f.to.z - f.from.z) * k;
      f.y = f.from.y + (f.to.y - f.from.y) * k + Math.sin(Math.PI * t) * stepHeight;
      if (t >= 1) { f.swing = -1; f.y = f.to.y; }
    }
    // most overdue legs first
    const due = legs.map((l, i) => {
      const p = spot(l, body), f = feet[i];
      return { i, d: Math.hypot(p.x - f.x, p.z - f.z), p };
    }).sort((a, b) => b.d - a.d);
    for (const { i, d, p } of due) {
      const f = feet[i];
      if (f.swing >= 0) continue;
      if (d > threshold * 4) { Object.assign(f, { x: p.x, z: p.z, y: ground(p.x, p.z) }); continue; } // teleported
      if (d <= (speed < 0.05 ? threshold * 0.3 : threshold)) continue;
      const group = legs[i].group ?? i;
      if (legs.some((l, j) => feet[j].swing >= 0 && (l.group ?? j) !== group)) continue;
      const tx = p.x + vx * time * 1.2, tz = p.z + vz * time * 1.2;
      f.from = { x: f.x, y: f.y, z: f.z };
      f.to = { x: tx, y: ground(tx, tz), z: tz };
      f.swing = 0;
    }
    return feet;
  }
  return { feet, update, place };
}
