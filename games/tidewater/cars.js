// Road vehicles, built from side profiles so they read as real cars rather than toys. All face +z.
import * as THREE from 'three';
import { Forge } from '../../engine/forge.js';

// points are [along, up]; the outline is extruded across the car's width
function slab(f, points, width, color, o = {}) {
  const shape = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
  const bevel = o.bevel ?? 0.018;
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2 });
  g.translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2);
  f.add(g, color, o);
}

const wheels = (f, half, front, back, r = 0.062) => {
  for (const x of [-half, half]) for (const z of [front, back]) {
    f.cyl(r, r, 0.052, '#121213', { seg: 14, at: [x, r - 0.026, z], rot: [0, 0, Math.PI / 2] });
    f.cyl(r * 0.55, r * 0.55, 0.058, '#8d9196', { seg: 10, at: [x, r - 0.029, z], rot: [0, 0, Math.PI / 2], gloss: 0.8 });
  }
};
const lamps = (f, half, nose, tail, y) => {
  for (const x of [-half, half]) {
    f.box(0.07, 0.03, 0.012, '#f4ecd2', { at: [x, y, nose], glow: 0.9, gloss: 0.9 });
    f.box(0.07, 0.032, 0.012, '#9c1712', { at: [x, y + 0.01, tail], glow: 0.5, gloss: 0.7 });
  }
};
const GLASS = '#141b22', TRIM = '#1a1b1d';

function car(paint, { suv = false, taxi = false } = {}) {
  const f = new Forge(), top = suv ? 0.335 : 0.29, rear = suv ? -0.4 : -0.25;
  slab(f, [[-0.45, 0.07], [0.45, 0.07], [0.465, 0.13], [0.43, 0.175], [0.17, 0.2], [-0.32, 0.205], [-0.455, 0.18]], 0.38, paint, { gloss: 0.75 });
  slab(f, [[rear - 0.05, 0.19], [0.18, 0.19], [0.05, top], [rear + 0.04, top]], 0.335, GLASS, { gloss: 0.95 });
  slab(f, [[rear + 0.035, top - 0.008], [0.055, top - 0.008], [0.02, top + 0.022], [rear + 0.07, top + 0.022]], 0.34, paint, { gloss: 0.75, bevel: 0.012 });
  f.box(0.342, top - 0.2, 0.025, paint, { at: [0, 0.195, -0.08], gloss: 0.75 });
  f.box(0.385, 0.03, 0.9, TRIM, { at: [0, 0.066, 0] });
  wheels(f, 0.165, 0.29, -0.3);
  lamps(f, 0.12, 0.458, -0.458, 0.13);
  if (taxi) {
    f.box(0.13, 0.04, 0.06, '#f3efe0', { at: [0, top + 0.022, -0.09], glow: 0.7 });
    for (let k = -5; k <= 5; k++) f.box(0.384, 0.018, 0.022, TRIM, { at: [0, 0.135 + (k & 1) * 0.018, k * 0.022 - 0.05] });
  }
  return f.build();
}

function van(paint) {
  const f = new Forge();
  slab(f, [[-0.46, 0.07], [0.46, 0.07], [0.47, 0.18], [0.36, 0.23], [0.25, 0.39], [-0.45, 0.4], [-0.465, 0.36]], 0.4, paint, { gloss: 0.55 });
  slab(f, [[0.13, 0.25], [0.34, 0.24], [0.26, 0.36], [0.13, 0.36]], 0.405, GLASS, { gloss: 0.95, bevel: 0.006 });
  f.box(0.405, 0.03, 0.92, TRIM, { at: [0, 0.066, 0] });
  wheels(f, 0.175, 0.3, -0.31, 0.066);
  lamps(f, 0.13, 0.468, -0.468, 0.13);
  return f.build();
}

function bus() {
  const f = new Forge();
  slab(f, [[-0.95, 0.08], [0.95, 0.08], [0.965, 0.2], [0.93, 0.5], [-0.93, 0.5], [-0.965, 0.44]], 0.47, '#c4c5c1', { gloss: 0.55, bevel: 0.03 });
  for (let k = 0; k < 9; k++) f.box(0.476, 0.13, 0.15, GLASS, { at: [0, 0.27, -0.72 + k * 0.175], gloss: 0.95 });
  f.box(0.4, 0.17, 0.02, GLASS, { at: [0, 0.25, 0.955], gloss: 0.95 });
  f.box(0.478, 0.045, 1.86, '#1d4a80', { at: [0, 0.19, 0] });
  f.box(0.34, 0.05, 0.7, '#8d908f', { at: [0, 0.5, -0.25] });
  f.box(0.24, 0.035, 0.012, '#ffb545', { at: [0, 0.435, 0.95], glow: 0.9 });
  wheels(f, 0.205, 0.62, -0.6, 0.085);
  lamps(f, 0.16, 0.968, -0.968, 0.13);
  return f.build();
}

function truck(paint, box) {
  const f = new Forge();
  slab(f, [[0.28, 0.09], [0.72, 0.09], [0.735, 0.24], [0.67, 0.27], [0.6, 0.42], [0.28, 0.43]], 0.42, paint, { gloss: 0.55 });
  slab(f, [[0.42, 0.28], [0.65, 0.28], [0.59, 0.39], [0.42, 0.39]], 0.425, GLASS, { gloss: 0.95, bevel: 0.006 });
  f.box(0.48, 0.45, 0.93, box, { at: [0, 0.15, -0.23], gloss: 0.25 });
  f.box(0.34, 0.06, 1.35, TRIM, { at: [0, 0.075, 0] });
  wheels(f, 0.2, 0.52, -0.45, 0.085);
  lamps(f, 0.14, 0.736, -0.7, 0.15);
  return f.build();
}

/** { common: [...], big: [...] }; yellow cabs are repeated so they turn up often. */
export function buildVehicles() {
  const cab = () => car('#d79b06', { taxi: true });
  return {
    common: [cab(), cab(), cab(), car('#111316'), car('#c9c9c5'), car('#5c6167'), car('#4d1414'), car('#182844'),
      car('#111316', { suv: true }), car('#8e9296', { suv: true }), car('#d4d3ce', { suv: true }), van('#d8d7d1'), van('#2c3138')],
    big: [bus(), truck('#7c2a22', '#b9b6ad'), truck('#20466b', '#cfccc2'), truck('#3a3d42', '#8a6a4a')],
  };
}
