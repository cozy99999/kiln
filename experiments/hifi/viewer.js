// Side by side: today's Bob apartments (left) and the textured block (right).
import * as THREE from 'three/webgpu';
import { pass, mrt, output, normalView, screenUV, builtinAOContext } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { parseModel, buildModel } from '../../engine/assets.js';
import bobGlb from '../../games/tidewater/assets/apartments.glb';
import hiGlb from './apartments_hi.glb';

const q = location.hash.slice(1);
const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: q.includes('webgl') });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);
await renderer.init();

const scene = new THREE.Scene();
const sky = document.createElement('canvas'); sky.width = 512; sky.height = 256;
const g = sky.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
for (const [at, c] of [[0, '#4a7fc4'], [0.38, '#8fb6e0'], [0.5, '#e8ddc8'], [0.53, '#77705f'], [1, '#4b463d']]) grad.addColorStop(at, c);
g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
const env = new THREE.CanvasTexture(sky);
env.mapping = THREE.EquirectangularReflectionMapping; env.colorSpace = THREE.SRGBColorSpace;
scene.background = env; scene.environment = env; scene.environmentIntensity = 0.75;

const sun = new THREE.DirectionalLight('#fff0d6', 3.4);
sun.position.set(-7, 11, 9);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.012;
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 35 });
scene.add(sun);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#77746d', roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const bytes = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
const bob = new THREE.Mesh(
  buildModel(await parseModel(bobGlb, { srgb: true }), { paint: { wall: '#cf8f6e', trim: '#8c4a3a' } }),
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
const hi = (await new GLTFLoader().parseAsync(bytes(hiGlb), '')).scene;
hi.traverse((o) => {
  if (!o.isMesh) return;
  const m = o.material;
  if (m.name === 'glass_lit') { m.emissive.set('#ffb45a'); m.emissiveIntensity = 0.22; }
  if (m.name.startsWith('glass')) m.envMapIntensity = 1.8;
  for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 8;
});
bob.position.x = -2.5; hi.position.x = 2.0;
for (const root of [bob, hi]) { root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(root); }

const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 500);
if (q.includes('close')) { camera.position.set(5.2, 2.6, 7.2); camera.lookAt(1.9, 2.0, 0); }
else { camera.position.set(3.2, 6.2, 17.5); camera.lookAt(-0.2, 2.7, 0); }

const pre = pass(scene, camera);
pre.transparent = false;
pre.setMRT(mrt({ output: normalView }));
const occ = ao(pre.getTextureNode('depth'), pre.getTextureNode(), camera);
occ.radius.value = 0.35; occ.scale.value = 1.3; occ.samples.value = 16;
const main = pass(scene, camera, { samples: 4 });
main.contextNode = builtinAOContext(occ.getTextureNode().sample(screenUV).r);
const colour = main.getTextureNode();
const pipeline = new THREE.RenderPipeline(renderer);
pipeline.outputNode = colour.add(bloom(colour, 0.25, 0.4, 1.0));

let frames = 0;
renderer.setAnimationLoop(() => {
  pipeline.render();
  if (++frames === 90) {
    const count = (root) => { let n = 0, d = 0; root.traverse((o) => { if (o.isMesh) { d++; n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } }); return n + ' triangles, ' + d + ' meshes'; };
    window.__done = { backend: (renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2 fallback') + ' | bob: ' + count(bob) + ' | textured: ' + count(hi) };
  }
});
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
