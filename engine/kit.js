// Theme-independent building kit: photo-matched coordinates, curves, lettering, foliage.
import * as THREE from 'three';

/**
 * A camera matched to a reference photo, so layout can be read straight off the picture.
 * width, height: photo size in pixels. f: focal length in pixels. cx: pixel column straight ahead.
 * horizon: pixel row of eye level. z: camera distance (m) from the plane z = 0. y: eye height (m).
 * P(px, py, depth) is the world point seen at that pixel; M(px, depth) converts a pixel length to metres;
 * shot is a Director shot reproducing the photo's viewpoint.
 */
export function photoCamera({ f, cx, horizon, width, height, z, y }) {
  const M = (px, depth = 0) => px * (z - depth) / f;
  const P = (px, py, depth = 0) => [M(px - cx, depth), y - M(py - horizon, depth), depth];
  const shot = {
    pos: [0, y, z], look: [0, y, 0], fov: 2 * Math.atan(height / 2 / f) * 180 / Math.PI,
    shift: [(cx - width / 2) / height, (horizon - height / 2) / height], // keeps verticals vertical
  };
  return { P, M, shot };
}

/** Piecewise-linear y(x) from [[x, y], ...] sorted by x. */
export function line(pts) {
  return (x) => {
    let i = 0;
    while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    return ay + (by - ay) * Math.min(1, Math.max(0, (x - ax) / (bx - ax)));
  };
}

export function tube(F, pts, r, color, { seg, sides = 6, taper = 0, ...o } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const n = seg || Math.max(4, pts.length * 4);
  const g = new THREE.TubeGeometry(curve, n, r, sides, false);
  if (taper) {
    const p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      curve.getPointAt(i / n, c);
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j;
        v.fromBufferAttribute(p, k).sub(c).multiplyScalar(1 - taper * i / n).add(c);
        p.setXYZ(k, v.x, v.y, v.z);
      }
    }
  }
  F.add(g, color, o);
}

/** A sheet through rows of points (all rows the same length). */
export function sheet(F, rows, color, o) {
  const pos = [];
  for (let r = 0; r < rows.length - 1; r++)
    for (let i = 0; i < rows[r].length - 1; i++) {
      const a = rows[r][i], b = rows[r][i + 1], c = rows[r + 1][i + 1], d = rows[r + 1][i];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  F.add(g, color, o);
}

/** A flat textured panel drawn with canvas 2D: signs, plaques, carved or painted panels. */
export function panel(scene, w, h, at, draw, { px = 128, rough = 0.6, metal = 0 } = {}) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * px); c.height = Math.round(h * px);
  draw(c.getContext('2d'), c.width, c.height);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: metal, transparent: true, alphaTest: 0.5 }));
  m.position.set(...at); m.receiveShadow = true;
  scene.add(m);
  return m;
}

/** A clipped cushion of foliage made of many small leaves. */
export function foliage(F, at, [rx, ry, rz], R, { count = 700, size = 0.11, colors = ['#3f6b24', '#54822c', '#6b9a36', '#2f541f'] } = {}) {
  const leaf = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, 0, 0.55, 1, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, -0.55], 3));
  leaf.computeVertexNormals();
  for (let i = 0; i < count; i++) {
    const a = R() * 6.283, u = R() * 2 - 1, s = Math.sqrt(1 - u * u), k = 0.72 + R() * 0.34;
    const y = u < 0 ? u * 0.45 : u;
    F.add(leaf, colors[Math.min(3, Math.floor(y > 0.3 ? R() * 3 : 1 + R() * 3))], {
      at: [at[0] + Math.cos(a) * s * rx * k, at[1] + y * ry * k, at[2] + Math.sin(a) * s * rz * k],
      rot: [(R() - 0.5) * 1.2, R() * 6.283, (R() - 0.5) * 1.2], scale: size * (0.7 + R() * 0.6),
    });
  }
}
