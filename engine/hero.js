// A textured vehicle from a .glb for the close-up: keeps every photo texture and material, and is cheap enough for a whole grid.
// (assets.js drops image textures; use that for small props.)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { unpack } from './unpack.js';
import { slideGloss } from './gloss.js';

/**
 * data: an imported .glb. Nodes: anything named /wheel/i is a wheel (pivot at the hub), everything else is the body.
 * paint: RegExp of the material names that take each car's colour.
 * lamps: { head: /Headlight/, brake: /Brakelight/ } material names that glow, in the colours of `glows` ({ brake: '#ff1018' }); read them back as car.lamps.head etc.
 * glass: RegExp of see-through materials; their transmission pass is replaced by plain dark reflective glass.
 * gloss: a glossMap() for paint and glass to mirror (engine/gloss.js); call car.shine(metres) each frame to run its lights over the body.
 * -> { spawn({ paint, metal }) -> { root, body, wheels, lamps, radius, spin(angle), steer(angle) } }
 */
export async function loadHero(data, { paint = /paint/i, lamps = {}, glass = /glass/i, tweak, gloss, glows = {} } = {}) {
  const gltf = await new GLTFLoader().parseAsync(await unpack(data), '');
  gltf.scene.updateMatrixWorld(true);
  const wheels = [], groups = new Map();
  const wheelOf = (o) => { for (let n = o; n; n = n.parent) if (/wheel/i.test(n.name)) return n; return null; };
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const hub = wheelOf(o);
    let g = groups.get(hub);
    if (!g) groups.set(hub, g = new Map());
    const geo = o.geometry.clone();
    geo.applyMatrix4(hub ? new THREE.Matrix4().copy(hub.matrixWorld).invert().multiply(o.matrixWorld) : o.matrixWorld);
    if (geo.attributes.uv1) geo.deleteAttribute('uv1');
    if (!g.has(o.material)) g.set(o.material, []);
    g.get(o.material).push(geo);
  });
  // one mesh per material per part, so a car costs a dozen draws and not a hundred
  const merge = (list) => {
    if (list.length === 1) return list[0];
    const shared = Object.keys(list[0].attributes).filter((k) => list.every((g) => g.attributes[k]));
    for (const g of list) for (const k of Object.keys(g.attributes)) if (!shared.includes(k)) g.deleteAttribute(k);
    return mergeGeometries(list) ?? list[0];
  };
  const parts = new Map([...groups].map(([hub, mats]) => [hub, [...mats].map(([m, list]) => [m, merge(list)])]));
  let radius = 0.35;

  const common = new Map(); // materials that no car changes are shared
  const plain = (m) => {
    if (common.has(m)) return common.get(m);
    let out = m;
    if (glass.test(m.name)) out = new THREE.MeshPhysicalMaterial({ name: m.name, color: '#0a0d12', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.62, envMapIntensity: 1.6, depthWrite: false });
    tweak?.(out);
    common.set(m, out);
    return out;
  };
  return {
    spawn({ paint: colour, dark, metal = 0.55 } = {}) {
      const root = new THREE.Group(), body = new THREE.Group(), hubs = [], glow = {}, own = new Map(), shiny = [];
      root.add(body);
      const material = (m) => {
        if (own.has(m)) return own.get(m);
        let out = plain(m);
        if (gloss && glass.test(m.name)) { out = out.clone(); out.envMap = gloss; out.envMapIntensity = 0.8; shiny.push(out); }
        if (colour && paint.test(m.name)) {
          // an occlusion map the author switched off must stay off
          out = new THREE.MeshPhysicalMaterial({ name: m.name, color: colour, metalness: metal, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, normalMap: m.normalMap, aoMap: m.aoMapIntensity > 0 ? m.aoMap : null, aoMapIntensity: m.aoMapIntensity, envMap: gloss ?? null, envMapIntensity: gloss ? 1 : 2.6 });
          if (gloss) shiny.push(out);
          if (m.normalScale) out.normalScale.copy(m.normalScale);
        }
        for (const [k, re] of Object.entries(lamps)) if (re.test(m.name)) {
          out = m.clone(); out.emissive = new THREE.Color(glows[k] ?? '#ffffff'); out.emissiveIntensity = 0;
          glow[k] = out;
        }
        own.set(m, out);
        return out;
      };
      for (const [hub, list] of parts) {
        const parent = hub ? new THREE.Group() : body, turn = hub ? new THREE.Group() : body;
        if (hub) {
          hub.getWorldPosition(parent.position); // the rest pose; rotation is carried by the geometry
          parent.add(turn); root.add(parent);
          turn.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(hub.matrixWorld));
          hubs.push({ pivot: parent, turn, rest: turn.quaternion.clone(), front: parent.position.x > 0 });
          radius = parent.position.y || radius;
        }
        for (const [m, geo] of list) {
          const mesh = new THREE.Mesh(geo, material(m));
          mesh.castShadow = !glass.test(m.name); mesh.receiveShadow = true;
          if (glass.test(m.name)) mesh.renderOrder = 2;
          turn.add(mesh);
        }
      }
      const axle = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();
      let angle = 0;
      return {
        root, body, wheels: hubs, lamps: glow, radius,
        /** rolls the wheels by an angle (radians): distance / radius */
        spin(by) { angle = (angle - by) % (Math.PI * 2); q.setFromAxisAngle(axle, angle); for (const h of hubs) h.turn.quaternion.copy(q).multiply(h.rest); },
        /** slides the gloss map's lights over the body; metres = distance driven */
        shine(metres) { slideGloss(shiny, body, metres); },
        steer(a) { for (const h of hubs) if (h.front) h.pivot.rotation.y = a; },
      };
    },
  };
}
