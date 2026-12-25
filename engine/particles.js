// Batched billboards: one draw call per pool, however many particles are alive.
import * as THREE from 'three';
import { cameraFar, cameraNear, instancedDynamicBufferAttribute, mix, perspectiveDepthToViewZ, positionView, smoothstep, texture, uniform, uv, vec2, vec3, vec4, viewportDepthTexture } from 'three/tsl';

// soft: metres over which a billboard fades into whatever it cuts through (0 = hard edge).
// erode: how much of a puff is eaten away over its life, so it ends as torn wisps and not a fading disc.
// shade: the side of a puff facing the scene's sun (and the sky) is lit, the far side dark, however the sprite is rolled.
// fire: the map's brightness is heat. It glows white-yellow, cools through orange and red, and ends as soot of the particle's colour.
// near: how strongly a billboard fades as it comes close to the camera, in units of its own width (0 = never).
// Per particle: delay (seconds before it appears), stretch (how far it may draw out along its flight).
export function createParticles(scene, { map, capacity, additive = false, soft = 0, erode = 0, shade = 0, fire = false, near = 1 }) {
  const attr = (size) => new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage);
  const pos = attr(3), col = attr(4), spin = attr(4); // spin: width in metres, roll, length over width, share of life gone
  const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const c = instancedDynamicBufferAttribute(col, 'vec4'), s = instancedDynamicBufferAttribute(spin, 'vec4');
  material.positionNode = instancedDynamicBufferAttribute(pos, 'vec3');
  material.scaleNode = vec2(s.x, s.x.mul(s.z));
  material.rotationNode = s.y;
  const t = texture(map);
  const age = s.w;
  let alpha = (erode ? smoothstep(age.mul(erode), age.mul(erode).add(0.45), t.a) : t.a).mul(c.a);
  let rgb = t.rgb.mul(c.rgb);
  const light = uniform(new THREE.Vector2(0, 1)); // toward the light, on screen
  if (shade) { // how far this fragment sits from the sprite's centre toward the light
    const q = uv().sub(0.5), x = q.x.mul(s.y.cos()).sub(q.y.mul(s.y.sin())), y = q.x.mul(s.y.sin()).add(q.y.mul(s.y.cos()));
    rgb = rgb.mul(x.mul(light.x).add(y.mul(light.y)).mul(shade * 1.5).add(1).max(0.25));
  }
  if (fire) {
    // bright all over while young, the folds of the puff cooling first
    const heat = t.r.sub(0.7).mul(1.05).add(0.92).sub(age.mul(1.45));
    let flame = mix(c.rgb, vec3(0.42, 0.035, 0.003), smoothstep(0.0, 0.22, heat));
    flame = mix(flame, vec3(2.3, 0.52, 0.035), smoothstep(0.2, 0.6, heat));
    flame = mix(flame, vec3(4.2, 1.9, 0.3), smoothstep(0.6, 0.98, heat));
    rgb = mix(flame, vec3(6, 4.2, 1.7), smoothstep(1.0, 1.35, heat));
  }
  if (soft) { // how far in front of the solid scene this fragment is
    const behind = perspectiveDepthToViewZ(viewportDepthTexture().x, cameraNear, cameraFar);
    alpha = alpha.mul(positionView.z.sub(behind).div(soft).saturate());
  }
  if (near) { // a puff about to hit the lens would fill the frame with its texture: thin it out first
    alpha = alpha.mul(positionView.z.negate().sub(s.x.mul(0.3 * near)).div(s.x.mul(near).add(0.6)).saturate());
  }
  material.colorNode = vec4(rgb, alpha);
  const mesh = new THREE.Sprite(material);
  mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);

  const list = Array.from({ length: capacity }, () => ({ live: false, color: new THREE.Color() }));
  const hot = new THREE.Color(), toSun = new THREE.Vector3();
  let sun = null;
  let next = 0;
  return {
    mesh,
    emit(x, y, z, o) {
      const q = list[next = (next + 1) % capacity];
      Object.assign(q, { live: true, x, y, z, age: 0, life: o.life, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, g: o.g || 0, drag: o.drag ?? 1, wx: o.wx || 0, wz: o.wz || 0,
        a: o.a ?? 1, s0: o.s0, s1: o.s1 ?? o.s0, c0: o.color, c1: o.to, boost: o.boost || 1, roll: o.roll ?? Math.random() * 6.28, stretch: o.stretch || 0 });
      q.age = -(o.delay || 0);
      q.color.set(o.color);
    },
    update(dt, camera) {
      if (shade && camera) {
        sun ||= scene.getObjectByProperty('isDirectionalLight', true);
        if (sun) {
          toSun.subVectors(sun.position, sun.target.position).transformDirection(camera.matrixWorldInverse);
          light.value.set(toSun.x, toSun.y + 0.45).clampLength(0, 1);
        }
      }
      let n = 0;
      const e = camera?.matrixWorld.elements; // camera right and up, for stretched particles
      for (const q of list) {
        if (!q.live) continue;
        if (q.age < 0) { q.age += dt; continue; }
        // A new particle is drawn once before it can expire, so one-frame flashes show at any frame rate.
        const u = q.age / q.life;
        if (u >= 1) { q.live = false; continue; }
        const d = Math.pow(q.drag, dt);
        q.vx = q.vx * d + q.wx * dt; q.vz = q.vz * d + q.wz * dt; q.vy = q.vy * d - q.g * dt; // wx, wz: wind, a steady push
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        if (q.c1 !== undefined) q.color.set(q.c0).lerp(hot.set(q.c1), Math.min(1, u * 1.3)).multiplyScalar(1 + (q.boost - 1) * (1 - u));
        pos.setXYZ(n, q.x, q.y, q.z);
        col.setXYZW(n, q.color.r, q.color.g, q.color.b, q.a * (1 - u) * Math.min(1, u * 8 + 0.4));
        let roll = q.roll, long = 1;
        if (q.stretch && e) { // lie along the velocity as it appears on screen
          const across = q.vx * e[0] + q.vy * e[1] + q.vz * e[2], rise = q.vx * e[4] + q.vy * e[5] + q.vz * e[6];
          roll = Math.atan2(-across, rise);
          long = 1 + Math.min(q.stretch - 1, Math.hypot(across, rise) * 0.14);
        }
        spin.setXYZW(n, q.s0 + (q.s1 - q.s0) * Math.sqrt(u), roll, long, u);
        q.age += dt; n++;
      }
      mesh.count = n; mesh.visible = n > 0;
      if (n) for (const a of [pos, col, spin]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    },
  };
}
