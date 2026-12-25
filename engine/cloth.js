// Verlet cloth for capes and banners: the top row is pinned to two anchors, the rest hangs, swings and
// is pushed out of capsules (torso, legs) and the ground.
import * as THREE from 'three';

export function createCape({ bend = 0.12, spread = 0.7, cols = 9, rows = 12, width = 0.55, flare = 1.25, length = 1.0, folds = 0.05, material, ground = () => 0, drag = 1.6, lift = 1 } = {}) {
  const geometry = new THREE.PlaneGeometry(1, 1, cols - 1, rows - 1);
  const mesh = new THREE.Mesh(geometry, material || new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.9 }));
  mesh.material.side = THREE.DoubleSide;
  // Fold shading lives in vertex colour: in flat ambient or backlight the normals alone barely show a pleat.
  const shade = new THREE.BufferAttribute(new Float32Array(cols * rows * 3).fill(1), 3);
  geometry.setAttribute('color', shade);
  mesh.material.vertexColors = true;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const n = cols * rows;
  const p = Array.from({ length: n }, () => new THREE.Vector3()), o = p.map(() => new THREE.Vector3());
  const links = [];
  const restW = (r) => width * (1 + (flare - 1) * r / (rows - 1)) / (cols - 1), restH = length / (rows - 1);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (c < cols - 1) links.push([i, i + 1, restW(r)]);
    if (r < rows - 1) links.push([i, i + cols, restH]);
    // Bend links are soft: at full strength the sheet behaves like a board and streams out stiff.
    if (r < rows - 2) links.push([i, i + 2 * cols, restH * 2, bend]);
    if (c < cols - 2) links.push([i, i + 2, restW(r) * 2, spread]); // holds the width; too weak and it wrings into a strap
  }
  let placed = false, time = 0;
  const d = new THREE.Vector3(), ab = new THREE.Vector3(), near = new THREE.Vector3(), a = new THREE.Vector3();
  const pos = geometry.attributes.position;

  // Drapery: a Verlet sheet settles flat as a board, so pleats and flutter are added to the drawn surface only.
  // The simulation keeps its own smooth points, which keeps it stable and cheap.
  const tu = new THREE.Vector3(), tv = new THREE.Vector3(), nrm = new THREE.Vector3(), mid = new THREE.Vector3();
  const lastAnchor = new THREE.Vector3();
  let speed = 0, lastYaw = null;
  const UP = new THREE.Vector3(0, 1, 0);
  const vel = new THREE.Vector3(), step = new THREE.Vector3(), air = new THREE.Vector3(), face = new THREE.Vector3(), rel = new THREE.Vector3();
  function normalAt(r, c, out) {
    tu.subVectors(p[r * cols + Math.min(c + 1, cols - 1)], p[r * cols + Math.max(c - 1, 0)]);
    tv.subVectors(p[Math.min(r + 1, rows - 1) * cols + c], p[Math.max(r - 1, 0) * cols + c]);
    return out.crossVectors(tu, tv).normalize();
  }
  function dress(back) {
    const sign = back && normalAt(rows >> 1, cols >> 1, mid).dot(back) < 0 ? -1 : 1;
    const flutter = 0.008 + 0.011 * Math.min(speed, 5);
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1), amp = folds * Math.min(1, 0.18 + v * 1.3);
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, u = c / (cols - 1);
        const phase = u * Math.PI * 4.6 + 0.6 + 1.3 * Math.sin(v * 2.6 + u * 2);
        const pleat = 0.45 + 0.55 * Math.sin(phase) + 0.2 * Math.sin(phase * 2.1 + v * 4);
        const wave = flutter * v * v * Math.sin(v * 8 - time * 10 + u * 3.5);
        const wrap = 0.035 * (2 * u - 1) ** 2 * v; // the free edges hang a little forward
        // gathered at the waist and uneven at the hem, so the outline reads as cloth too, not only the shading
        mid.addVectors(p[r * cols], p[r * cols + cols - 1]).multiplyScalar(0.5).sub(p[i]);
        const pinch = 0.07 * Math.sin(Math.PI * Math.min(1, v * 1.15)) + 0.05 * Math.sin(v * 11 + u * 9) * Math.abs(2 * u - 1);
        const lift = 0.045 * v * v * v * (pleat - 0.4);
        normalAt(r, c, nrm).multiplyScalar(sign * (amp * pleat + wave - wrap)).addScaledVector(mid, pinch);
        nrm.y += lift;
        const sag = 0.035 * Math.sin(u * Math.PI) * Math.max(0, 1 - v * 3); // neckline droops between the pins
        pos.setXYZ(i, p[i].x + nrm.x, p[i].y + nrm.y - sag, p[i].z + nrm.z);
        const deep = Math.min(1, v * 2.2 + 0.25), lit = THREE.MathUtils.clamp((pleat + 0.25) / 1.3, 0, 1);
        const k = 1 + deep * (0.75 * lit * lit * (3 - 2 * lit) - 0.5); // valleys darker, ridges catch light; too much and each pleat reads as a separate rod
        shade.setXYZ(i, k, k, k);
      }
    }
  }

  /** left/right: world positions of the shoulder anchors; back: world unit vector behind the wearer. */
  function update(dt, left, right, { back, wind = null, capsules = [], keep = 0.55 } = {}) {
    time += dt;
    if (!placed || p[0].distanceTo(left) > 2) {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        p[i].lerpVectors(left, right, c / (cols - 1)).addScaledVector(back, 0.04 * r);
        p[i].y -= restH * r;
        o[i].copy(p[i]);
      }
      placed = true;
      lastAnchor.copy(left);
      vel.set(0, 0, 0);
    }
    if (dt > 0) {
      step.subVectors(left, lastAnchor).divideScalar(dt).clampLength(0, 8);
      vel.lerp(step, Math.min(1, dt * 5));
      speed = vel.length();
    }
    // A wearer can turn faster than cloth can follow, which whips the sheet round the body and wrings it.
    // So most of each turn carries the whole cape with it (positions and previous positions alike).
    const yaw = Math.atan2(left.x - right.x, left.z - right.z);
    if (lastYaw !== null && keep) {
      const turn = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)) * 0.85;
      if (turn) {
        near.addVectors(left, right).multiplyScalar(0.5);
        for (const q of [p, o]) for (let i = cols; i < n; i++) q[i].sub(near).applyAxisAngle(UP, turn).add(near);
      }
    }
    lastYaw = yaw;
    lastAnchor.copy(left);
    const h = Math.min(dt, 1 / 30) / 2;
    for (let sub = 0; sub < 2; sub++) {
      for (let i = cols; i < n; i++) {
        d.subVectors(p[i], o[i]).multiplyScalar(0.97);
        o[i].copy(p[i]); p[i].add(d);
        p[i].y -= 9.81 * h * h;
        if (back) p[i].addScaledVector(back, 0.25 * h * h);
        // Air pushes on the face of the cloth, not its edge: the wind the wearer feels (breeze minus own
        // motion), resolved along the surface normal. This is what makes a cape stream when running.
        if (h > 0) {
          const r = (i / cols) | 0, c = i % cols;
          const gust = 0.65 + 0.45 * Math.sin(time * 1.7 + r * 0.33) * Math.sin(time * 0.9 + c * 0.21 + 1.3);
          if (wind) air.copy(wind).multiplyScalar(gust); else air.set(0, 0, 0);
          rel.copy(air).sub(vel).addScaledVector(d, -1 / h);
          normalAt(r, c, face);
          const push = face.dot(rel) * drag * h * h;
          p[i].x += face.x * push; p[i].z += face.z * push;
          p[i].y += face.y * push * (push * face.y > 0 ? lift : 1); // lift < 1: heavy cloth that trails low instead of standing out level
        }
      }
      for (let c = 0; c < cols; c++) { p[c].lerpVectors(left, right, c / (cols - 1)); o[c].copy(p[c]); }
      for (let it = 0; it < 4; it++) {
        for (const [i, j, rest, k = 1] of links) {
          d.subVectors(p[j], p[i]);
          const len = d.length() || 1e-6;
          d.multiplyScalar(k * (len - rest) / len);
          const wi = i < cols ? 0 : 1, wj = j < cols ? 0 : 1;
          if (!(wi + wj)) continue;
          p[i].addScaledVector(d, wi / (wi + wj)); p[j].addScaledVector(d, -wj / (wi + wj));
        }
        // Keep the sheet spread across the shoulders. Distance links alone let it fold over itself on a
        // quick turn and wring into a rope, where it then stays.
        if (keep) {
          ab.subVectors(right, left).normalize();
          for (let r = 1; r < rows; r++) {
            const min = restW(r) * keep;
            for (let c = 1; c < cols; c++) {
              const i = r * cols + c, gap = d.subVectors(p[i], p[i - 1]).dot(ab);
              // (the previous position moves too, so the correction adds no speed)
              if (gap < min) { const f = (min - gap) / 2; p[i].addScaledVector(ab, f); o[i].addScaledVector(ab, f); p[i - 1].addScaledVector(ab, -f); o[i - 1].addScaledVector(ab, -f); }
            }
          }
        }
        for (let i = cols; i < n; i++) {
          // Never round to the front of the wearer: stay behind the line of the shoulders.
          if (keep && back) {
            const s = d.subVectors(p[i], left).dot(back);
            if (s < -0.02) { p[i].addScaledVector(back, -0.02 - s); o[i].addScaledVector(back, -0.02 - s); }
          }
          for (const k of capsules) { // { a, b, r }
            ab.subVectors(k.b, k.a);
            const t = THREE.MathUtils.clamp(a.subVectors(p[i], k.a).dot(ab) / (ab.lengthSq() || 1e-6), 0, 1);
            near.copy(k.a).addScaledVector(ab, t);
            d.subVectors(p[i], near);
            const len = d.length();
            if (len < k.r && len > 1e-6) p[i].copy(near).addScaledVector(d, k.r / len);
          }
          const floor = ground(p[i].x, p[i].z) + 0.02;
          if (p[i].y < floor) p[i].y = floor;
        }
      }
    }
    dress(back);
    pos.needsUpdate = shade.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  return { mesh, update, points: p };
}
