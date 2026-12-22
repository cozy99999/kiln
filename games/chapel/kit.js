import { photoCamera } from '../../engine/kit.js';
export const CAM = { f: 1500, cx: 800, horizon: 918, width: 1600, height: 1200, z: 17.6, y: -0.19 };
export const { P, M, shot: PHOTO } = photoCamera(CAM);
// The other two photos, fitted to landmarks: yaw in radians (0 looks to -z), f and horizon in photo pixels.
export const VIEWS = {
  porch: { pos: [12.31, -8.42, 39.66], yaw: -0.349, f: 3605, h: 1967, w: 2231, ht: 1638 },
  distant: { pos: [-71.72, -3.46, 32.41], yaw: 1.122, f: 1846, h: 653, w: 1600, ht: 1200 },
};
/** World point seen at pixel (px, py) of a view, at distance d along the view direction. */
export function at(v, px, py, d) {
  const xc = (px - v.w / 2) * d / v.f, s = Math.sin(v.yaw), c = Math.cos(v.yaw);
  return [v.pos[0] + d * s + xc * c, v.pos[1] + (v.h - py) * d / v.f, v.pos[2] - d * c + xc * s];
}
/** First point of a view's ray through (px, py) that reaches the ground. */
export function onGround(v, px, py, height) {
  for (let d = 4; d < 250; d += 0.1) { const p = at(v, px, py, d); if (p[1] <= height(p[0], p[2])) return p; }
  return at(v, px, py, 60);
}
