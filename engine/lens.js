// What a lens and a wet road add to the picture. engine/app.js puts these in the high-quality pipeline.
import * as THREE from 'three';
import { Fn, cameraWorldMatrix, clamp, dot, float, interleavedGradientNoise, mix, normalView, normalize, roughness, screenCoordinate, screenUV, select, smoothstep, step, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';

/** Uniforms a game drives every frame (engine.fx.speed.value = 0..1 ...). The defaults change nothing. */
export const lensUniforms = () => ({
  speed: uniform(0), // radial blur away from `centre`: 0.3 = brisk, 1 = boosting
  fringe: uniform(0), // colour split towards the edges, 0..1; needs some speed or jolt to show
  jolt: uniform(0), // the same blur over the whole frame, for an impact
  centre: uniform(new THREE.Vector2(0.5, 0.45)),
  bloom: uniform(0.3), halo: uniform(0.4), glare: uniform(1.05), // bloom strength, radius, threshold
  tint: uniform(new THREE.Color(0, 0, 0)), // added light: a flash
  wet: uniform(1), // how strongly wet ground mirrors
});

/** Blur along the line from the vanishing point, so the road rushes and the car in the middle stays sharp. */
export const rush = (tex, fx, taps = 8) => Fn(() => {
  const away = screenUV.sub(fx.centre), far = away.mul(vec2(1.15, 1)).length();
  const reach = smoothstep(0.16, 0.8, far).mul(fx.speed).mul(0.16).add(fx.jolt.mul(0.05));
  const dither = interleavedGradientNoise(screenCoordinate.xy);
  const sum = vec3(0).toVar();
  for (let i = 0; i < taps; i++) {
    const t = float(i).add(dither).div(taps);
    const c = tex.sample(screenUV.sub(away.mul(reach).mul(t))).rgb;
    sum.addAssign(c.mul(vec3(mix(float(1), t.oneMinus().mul(2), fx.fringe), 1, mix(float(1), t.mul(2), fx.fringe))));
  }
  return sum.div(taps);
})();

/** For the depth/normal pass: 1 where a surface faces up and is smooth enough to be wet (roughness below about 0.3). */
export const wetMask = () => {
  const up = cameraWorldMatrix.mul(vec4(normalView, 0)).y;
  return vec4(smoothstep(0.5, 0.12, roughness).mul(step(0.002, roughness)).mul(smoothstep(0.75, 0.92, up)), 0, 0, 1);
};

/**
 * Mirrored lights and cars in wet ground, from the picture itself: half resolution, traced only where the mask is set,
 * then smeared downwards into the long streaks a rough wet surface makes. Returns the light to blend: rgb + cover.
 */
export function wetReflections({ colour, depth, normals, mask, camera, fx, reach = 14 }) {
  const trace = ssr(colour, depth, normals, { metalnessNode: mask, camera });
  trace.resolutionScale = 0.5;
  trace.maxDistance.value = reach;
  trace.thickness.value = 0.6;
  trace.quality.value = 0.22;
  trace.maxLuminance.value = 6;
  const tex = trace.getTextureNode();
  const tilt = uniform(new THREE.Vector2());
  const node = Fn(() => {
    const wet = mask.sample(screenUV).r;
    const dither = interleavedGradientNoise(screenCoordinate.xy).sub(0.5);
    const sum = vec4(0).toVar();
    for (let i = -3; i <= 3; i++) {
      // the trace leaves not-a-number pixels where a ray grazes a silhouette; smeared, they become black drips
      const s = tex.sample(screenUV.add(vec2(0, float(i).add(dither).mul(0.0085)))).toVar();
      sum.addAssign(select(s.a.greaterThan(0), clamp(s, vec4(0), vec4(8)), vec4(0)).mul(1 - Math.abs(i) * 0.2));
    }
    const light = sum.div(4.6);
    // looking along the ground it is a mirror, looking down it is not
    const ray = normalize(vec3(screenUV.x.mul(2).sub(1).mul(tilt.x), screenUV.y.oneMinus().mul(2).sub(1).mul(tilt.y), -1));
    const facing = clamp(normals.sample(screenUV).xyz.dot(ray).negate(), 0, 1);
    const fresnel = facing.oneMinus().pow(4).mul(0.85).add(0.06);
    const lit = light.mul(fresnel).mul(wet).mul(fx.wet);
    // a ray that ends on a black underbody must not darken the road: only light may cover
    return vec4(lit.rgb, lit.a.mul(smoothstep(0.0, 0.22, dot(light.rgb, vec3(0.3, 0.55, 0.15)))));
  })();
  return { node, update() { tilt.value.y = Math.tan(camera.fov * Math.PI / 360); tilt.value.x = tilt.value.y * camera.aspect; } };
}
