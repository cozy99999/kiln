// Looks only: reads the sim, never changes it.
import * as THREE from 'three';
import { forgeMaterial, night } from '../../engine/forge.js';
import { orbit } from '../../engine/camera.js';
import { rng } from '../../engine/rng.js';
import { waveHeight } from './waves.js';
import { HZ, ISLE, LIGHT, CAPACITY } from './sim.js';
import * as M from './models.js';

const tmp = new THREE.Color(), grey = new THREE.Color();

export async function createView(engine, sim) {
  const { scene } = engine, mat = forgeMaterial(), R = rng(99);
  const add = (geo, x = 0, y = 0, z = 0, parent = scene, material = mat) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m);
    return m;
  };

  // ---- sea: a grid displaced on the CPU, coloured by crest height
  const seaGeo = new THREE.PlaneGeometry(520, 520, 210, 210).rotateX(-Math.PI / 2).toNonIndexed();
  const seaPos = seaGeo.attributes.position, seaCol = new Float32Array(seaPos.count * 3);
  seaGeo.setAttribute('color', new THREE.BufferAttribute(seaCol, 3));
  const sea = add(seaGeo, 0, 0, 0, scene, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.38, metalness: 0.05 }));
  sea.castShadow = false; sea.frustumCulled = false;
  const deep = new THREE.Color('#0f5266'), mid = new THREE.Color('#1c8590'), crest = new THREE.Color('#62bdb2'), foam = new THREE.Color('#e8f6f2');
  const shore = [...sim.rocks, ISLE];
  const near = new Float32Array(seaPos.count); // surf around rocks
  for (let i = 0; i < seaPos.count; i++)
    for (const o of shore) near[i] = Math.max(near[i], 1 - Math.abs(Math.hypot(seaPos.getX(i) - o.x, seaPos.getZ(i) - o.z) - o.r * 1.15) / 2.6);
  const paintSea = (time, storm) => {
    // colour per vertex, so foam fades softly instead of checkering whole triangles
    for (let j = 0; j < seaPos.count; j++) {
      const avg = waveHeight(seaPos.getX(j), seaPos.getZ(j), time, storm), surf = near[j];
      seaPos.setY(j, avg);
      const k = avg / (0.35 + storm * 0.85); // -1..1
      tmp.copy(deep).lerp(mid, Math.min(1, Math.max(0, k + 0.8)));
      if (k > 0.3) tmp.lerp(crest, Math.min(1, (k - 0.3) * 1.8));
      if (k > 0.78 - storm * 0.12) tmp.lerp(foam, Math.min(1, (k - 0.66) * 2) * storm);
      if (surf > 0) tmp.lerp(foam, surf * (0.34 + 0.18 * Math.sin(time * 2 + seaPos.getX(j) * 1.3 + seaPos.getZ(j) * 0.9)));
      tmp.toArray(seaCol, j * 3);
    }
    seaPos.needsUpdate = true; seaGeo.attributes.color.needsUpdate = true;
  };

  // ---- shore: headland ring open to the south, sea stacks, islet and lighthouse
  const cliffs = [1, 2, 3, 4].map(M.cliff);
  for (let i = 0; i < 27; i++) {
    const a = Math.PI * 0.78 + i / 26 * Math.PI * 1.44, rad = 68 + R.range(-3, 5);
    const c = add(cliffs[i % 4], Math.cos(a) * rad, 0, 2 + Math.sin(a) * rad);
    c.rotation.y = R() * 6.28; c.scale.setScalar(R.range(0.8, 1.15));
  }
  sim.rocks.forEach((r, i) => add(M.rock(20 + i, r.r, i % 2 === 0), r.x, 0, r.z));
  add(M.islet(ISLE.r), ISLE.x, 0, ISLE.z);
  add(M.lighthouse(), LIGHT.x, 3, LIGHT.z);

  // beam: an additive cone from the lamp down to the sea, plus its pool of light
  const LAMP = 18.9, REACH = 46;
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffe9a0', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Group(); beam.position.set(LIGHT.x, LAMP, LIGHT.z); scene.add(beam);
  const length = Math.hypot(REACH, LAMP);
  const coneGeo = new THREE.ConeGeometry(3.6, length, 20, 8, true).translate(0, -length / 2, 0).rotateZ(Math.PI / 2);
  const fade = new Float32Array(coneGeo.attributes.position.count * 3);
  for (let i = 0; i < fade.length; i += 3) fade.fill(Math.max(0, 1 - Math.abs(coneGeo.attributes.position.getX(i / 3)) / length) ** 1.3, i, i + 3);
  coneGeo.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  beamMat.vertexColors = true;
  const cone = new THREE.Mesh(coneGeo, beamMat);
  cone.rotation.z = -Math.atan2(LAMP, REACH); beam.add(cone);

  // ---- boat, people
  const boat = new THREE.Group(); scene.add(boat);
  const hull = add(M.boat(), 0, 0, 0, boat);
  boat.scale.setScalar(1.35);
  const pGeo = M.passenger();
  const seats = Array.from({ length: CAPACITY }, (_, i) => add(pGeo, 1.35 - (i % 2) * 0.55, 0.8, i < 2 ? -0.42 : 0.42, boat));
  const lantern = new THREE.PointLight('#ffc978', 0, 16, 1.6); lantern.position.set(0, 3, 0); boat.add(lantern);
  const survivors = Array.from({ length: 36 }, (_, i) => {
    const ring = Math.floor(i / 12), a = i * 0.5236 + ring * 0.26, rr = 2 + ring * 1.1;
    const s = add(pGeo, ISLE.x + 0.5 + Math.cos(a) * rr, 2.9, ISLE.z + 6 + Math.sin(a) * rr * 0.8);
    s.visible = false;
    return s;
  });

  const bodies = ['#4a2f23', '#d9a441', '#2b2b35'].map(M.swimmerBody), armGeo = M.arm();
  const ringGeo = new THREE.TorusGeometry(1.7, 0.14, 6, 28).rotateX(Math.PI / 2);
  const pinGeo = new THREE.OctahedronGeometry(0.34).scale(1, 1.5, 1);
  const okMat = new THREE.MeshBasicMaterial({ color: '#ffe14d' }), hurryMat = new THREE.MeshBasicMaterial({ color: '#ff4b3a' });
  const people = new Map();
  const person = (s) => {
    const g = new THREE.Group(); scene.add(g);
    add(bodies[s.id % 3], 0, 0, 0, g);
    const arms = [-1, 1].map((side) => add(armGeo, 0, 0.05, side * 0.5, g));
    const ring = add(ringGeo, 0, 0.1, 0, g, okMat), pin = add(pinGeo, 0, 4, 0, g, okMat);
    ring.castShadow = pin.castShadow = false;
    return { g, arms, ring, pin };
  };

  const wreckGeo = M.wreck(), wrecks = []; // the capsized dinghy each group came from
  const fill = new THREE.HemisphereLight('#7f9fd8', '#1a2230', 0); scene.add(fill); // moonlight, so night cliffs keep their shape

  // ---- spray, rain, gulls, wreckage
  const drops = 260, spray = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 0), new THREE.MeshStandardMaterial({ color: '#f2fbff', roughness: 0.6, transparent: true, opacity: 0.75 }), drops);
  spray.frustumCulled = false; scene.add(spray);
  const parts = Array.from({ length: drops }, () => ({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), life: 0 }));
  let next = 0, carry = 0;
  const splash = (x, y, z, n, power) => {
    for (let i = 0; i < n; i++) {
      const d = parts[next++ % drops];
      d.p.set(x, y, z); d.v.set((R() - 0.5) * power, R() * power * 0.9 + 1, (R() - 0.5) * power); d.life = 0.5 + R() * 0.6;
    }
  };
  const N = 1400, rainPos = new Float32Array(N * 6), rainGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#cfe3f5', transparent: true, opacity: 0.3, depthWrite: false }));
  rain.frustumCulled = false; scene.add(rain);
  const seeds = Array.from({ length: N }, () => [R.range(-60, 60), R(), R.range(-60, 60)]);
  const gullGeo = M.gull(), gulls = Array.from({ length: 9 }, () => ({ m: add(gullGeo), r: R.range(7, 26), h: R.range(14, 30), s: R.range(0.25, 0.5), a: R() * 6.28 }));
  const plank = new THREE.BoxGeometry(1.8, 0.18, 0.45), plankMat = new THREE.MeshStandardMaterial({ color: '#b98556', roughness: 0.8 });
  const flotsam = Array.from({ length: 18 }, (_, i) => ({ m: add(plank, 0, 0, 0, scene, plankMat), o: sim.rocks[i % sim.rocks.length], a: R() * 6.28, d: R.range(1.3, 2.2) }));

  // ---- camera
  const boatAt = new THREE.Vector3(sim.boat.x, 0, sim.boat.z), focus = new THREE.Vector3();
  let heading = sim.boat.heading;
  const shots = [
    orbit({ center: () => [0, 2, -4], radius: 82, height: 43, speed: 0.012, start: 1.45, fov: 46 }),
    // chase: behind and above the boat, seen from the open-sea side so the shore frames it
    () => ({ pos: [boatAt.x * 0.9 + 8, 11, boatAt.z + 21], look: [boatAt.x, 1.5, boatAt.z - 2], fov: 44 }),
    orbit({ center: () => [0, 8, -29], radius: 42, height: 12, speed: 0.04, start: 1.15, fov: 42 }),
    // the rescue: side-on to the boat and whoever it is heading for, from the open-bay side
    () => {
      const s = sim.swimmers.filter((w) => w.spotted).sort((a, b) => Math.hypot(a.x - boatAt.x, a.z - boatAt.z) - Math.hypot(b.x - boatAt.x, b.z - boatAt.z))[0] || ISLE;
      const dx = s.x - boatAt.x, dz = s.z - boatAt.z, d = Math.hypot(dx, dz) || 1;
      let px = -dz / d, pz = dx / d;
      if (pz < 0) { px = -px; pz = -pz; }
      const span = Math.min(24, d), out = 12 + span * 0.8;
      focus.set(boatAt.x + dx / d * span / 2, 1, boatAt.z + dz / d * span / 2);
      return { pos: [focus.x + px * out * 0.6, 6 + span * 0.3, focus.z + pz * out * 0.6 + out * 0.5], look: [focus.x, 0.6, focus.z], fov: 44 };
    },
  ];

  const q = new THREE.Matrix4(), one = new THREE.Vector3();
  let bell = 0;
  return {
    shots,
    onEvent(e) {
      const { hud, audio } = engine;
      if (e.type === 'squall') { hud.news(e.n > 1 ? 'A dinghy capsizes: ' + e.n + ' in the water!' : 'Swimmer in the water!'); audio.sfx('alarm'); }
      else if (e.type === 'spotted') audio.sfx('click');
      else if (e.type === 'aboard') { audio.sfx('build'); splash(sim.boat.x, 0.8, sim.boat.z, 24, 6); }
      else if (e.type === 'saved') { audio.sfx('good'); if (e.total >= bell + 10) { bell = e.total - (e.total % 10); hud.news(bell + ' souls brought home.'); } }
      else if (e.type === 'lost') hud.news('The sea took one. The keeper rings the bell.');
    },
    update(dt, time) {
      const { storm, boat: b } = sim;
      const k = 1 - Math.exp(-dt * 12);
      paintSea(time, storm);

      // overcast on top of the engine's day/night sky (runs after sky.setHour)
      const sky = engine.sky, gloom = storm * 0.8, dim = 1 - night.value * 0.75;
      grey.set('#54677a').multiplyScalar(dim); sky.uniforms.top.value.lerp(grey, gloom);
      grey.set('#aebcc4').multiplyScalar(dim); sky.uniforms.horizon.value.lerp(grey, gloom);
      sky.fog.color.copy(sky.uniforms.horizon.value);
      sky.fog.near = 150 - storm * 50; sky.fog.far = 520 - storm * 200;
      sky.sun.intensity *= 1 - storm * 0.45;
      sky.uniforms.sunColor.value.multiplyScalar(1 - storm * 0.8);

      // boat
      const jump = Math.hypot(b.x - boatAt.x, b.z - boatAt.z) > 8;
      boatAt.x += (b.x - boatAt.x) * (jump ? 1 : k); boatAt.z += (b.z - boatAt.z) * (jump ? 1 : k);
      heading += Math.atan2(Math.sin(b.heading - heading), Math.cos(b.heading - heading)) * (jump ? 1 : k);
      const cx = Math.cos(heading), cz = Math.sin(heading);
      const h = (dx, dz) => waveHeight(boatAt.x + dx, boatAt.z + dz, time, storm);
      const bow = h(cx * 2.5, cz * 2.5), stern = h(-cx * 2.5, -cz * 2.5);
      boat.position.set(boatAt.x, (bow + stern) / 2 + 0.15, boatAt.z);
      boat.rotation.set(Math.atan2(h(-cz * 2, cx * 2) - h(cz * 2, -cx * 2), 4) * -0.5, -heading, Math.atan2(bow - stern, 5) * 0.8, 'YXZ');
      seats.forEach((s, i) => { s.visible = i < b.load; });
      lantern.intensity = 4 + night.value * 30;
      carry += dt * b.speed * 5;
      for (; carry >= 1; carry--) {
        const side = R() < 0.5 ? -1 : 1, back = R.range(-3.4, 2.6);
        splash(boatAt.x + cx * back - cz * side * 1.3, boat.position.y + 0.1, boatAt.z + cz * back + cx * side * 1.3, 1, 2.6);
      }
      if (R() < dt * 25 * storm) { const o = R.pick(sim.rocks), a = R() * 6.28; splash(o.x + Math.cos(a) * o.r, 0.4, o.z + Math.sin(a) * o.r, 7, 5 * storm + 2); }

      survivors.forEach((s, i) => { s.visible = i < Math.min(sim.saved, survivors.length); s.rotation.y = i; });

      // swimmers
      const live = new Set();
      for (const s of sim.swimmers) {
        live.add(s.id);
        let p = people.get(s.id);
        if (!p) {
          p = person(s); people.set(s.id, p); p.g.position.set(s.x, 0, s.z); splash(s.x, 0.5, s.z, 14, 5);
          if (!wrecks.some((w) => Math.hypot(w.x - s.x, w.z - s.z) < 10)) wrecks.push({ x: s.x, z: s.z, a: s.phase, m: add(wreckGeo, s.x, 0, s.z) });
        }
        const g = p.g;
        g.position.x += (s.x - g.position.x) * k; g.position.z += (s.z - g.position.z) * k;
        g.position.y = waveHeight(s.x, s.z, time, storm) + 0.25;
        g.rotation.y = s.phase + Math.sin(time * 0.7 + s.phase) * 0.6;
        p.arms.forEach((arm, i) => { arm.rotation.x = (i ? 1 : -1) * (0.55 + 0.4 * Math.sin(time * 7 + s.phase + i * 2)); });
        const m = s.life < 12 ? hurryMat : okMat;
        p.ring.material = p.pin.material = m;
        p.ring.visible = p.pin.visible = s.spotted;
        p.ring.scale.setScalar(1 + 0.1 * Math.sin(time * 4));
        p.pin.position.y = 2.7 + Math.sin(time * 3 + s.phase) * 0.3; p.pin.rotation.y = time * 2;
      }
      for (const [id, p] of people) if (!live.has(id)) { scene.remove(p.g); people.delete(id); }

      fill.intensity = night.value * 0.7;
      for (let i = wrecks.length - 1; i >= 0; i--) {
        const w = wrecks[i];
        if (!sim.swimmers.some((s) => Math.hypot(w.x - s.x, w.z - s.z) < 10)) { scene.remove(w.m); wrecks.splice(i, 1); continue; }
        let x = w.x + Math.cos(w.a) * 2.6, z = w.z + Math.sin(w.a) * 2.6;
        const gap = Math.hypot(x - boatAt.x, z - boatAt.z) || 1; // the boat shoulders it aside
        if (gap < 7) { x = boatAt.x + (x - boatAt.x) / gap * 7; z = boatAt.z + (z - boatAt.z) / gap * 7; }
        w.m.position.set(x, waveHeight(x, z, time, storm) + 0.1, z);
        w.m.rotation.set(Math.sin(time * 1.4 + w.a) * 0.25, w.a, 0.12 + Math.cos(time + w.a) * 0.15);
      }

      parts.forEach((d, i) => {
        d.life -= dt;
        if (d.life > 0) { d.v.y -= 12 * dt; d.p.addScaledVector(d.v, dt); }
        q.makeTranslation(d.p.x, d.p.y, d.p.z).scale(one.setScalar(d.life > 0 ? Math.min(1, d.life * 2) : 0));
        spray.setMatrixAt(i, q);
      });
      spray.instanceMatrix.needsUpdate = true;

      beam.rotation.y = -sim.beam;
      beamMat.opacity = 0.14 + night.value * 0.16 + storm * 0.03;
      // moonlit water, so the night sea keeps its shape
      sea.material.emissive.set('#123a52').multiplyScalar(night.value * 0.35);

      const c = engine.camera.position, wet = Math.max(0, storm - 0.3) / 0.7;
      rainGeo.setDrawRange(0, Math.floor(N * wet) * 2);
      seeds.forEach(([x, ph, z], i) => {
        const y = 45 - ((time * 1.3 + ph) % 1) * 45;
        const px = x + c.x * 0.5, pz = z + c.z * 0.5;
        rainPos.set([px, y, pz, px + 0.5 * storm, y + 1.6, pz], i * 6);
      });
      rainGeo.attributes.position.needsUpdate = true;

      for (const u of gulls) {
        const a = u.a + time * u.s;
        u.m.position.set(LIGHT.x + Math.cos(a) * u.r, u.h + Math.sin(time * 1.7 + u.a) * 1.5, LIGHT.z + Math.sin(a) * u.r);
        u.m.rotation.set(Math.sin(time * 6 + u.a) * 0.25, -a - Math.PI / 2, 0);
      }
      for (const f of flotsam) {
        const x = f.o.x + Math.cos(f.a) * f.o.r * f.d, z = f.o.z + Math.sin(f.a) * f.o.r * f.d;
        f.m.position.set(x, waveHeight(x, z, time, storm), z);
        f.m.rotation.set(Math.sin(time + f.a) * 0.3, f.a, Math.cos(time * 1.3 + f.a) * 0.25);
      }

      engine.hud.stats({ Saved: sim.saved, Aboard: b.load + ' / ' + CAPACITY, 'In the water': sim.swimmers.length, Lost: sim.lost, Sea: storm > 0.75 ? 'Gale' : storm > 0.45 ? 'Rough' : 'Choppy' });
    },
  };
}
