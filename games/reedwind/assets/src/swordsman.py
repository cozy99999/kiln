
# Blender: swordsman.py -- base_bundle.blend ual.glb variant(hero|bandit|boss) out_dir [preview]
import bpy, sys, os
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _common as C
import fit
import outfit as O
import gear as G
import anim
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../tools/blender'))
import kit
import garment

args = sys.argv[sys.argv.index('--') + 1:]
blend_file, ual, variant, out = args[:4]
rig, body, eyes, K = fit.fit(blend_file, ual)
C.reset()

PAL = {
    'hero':   dict(kimono='#3c4554', haori='#27303f', hakama='#34343a', obi='#6e1f1c', trim='#8c8069', guard='#2c241f', lacquer='#1d1b1c', lace='#8e2a22'),
    'bandit': dict(kimono='#6b5a40', haori='#4a3b2a', hakama='#3d362c', obi='#3a2f22', trim='#8a7c62', guard='#3a2c20', lacquer='#2b221b', lace='#6d5a3a'),
    'boss':   dict(kimono='#5a1a17', haori='#181416', hakama='#1c1a1d', obi='#b59a4c', trim='#b59a4c', guard='#1f1a18', lacquer='#3a0f0d', lace='#c2a250'),
}[variant]
for k, c in PAL.items():
    C.material(k, c, 0.35 if k == 'lacquer' else 0.85)
C.material('tabi', '#24211f', 0.9)
C.material('skin', '#b98868', 0.55)
C.material('lip', '#97594c', 0.45)
C.material('brow', '#2a1f19', 0.8)
C.material('stubble', '#ac7a60', 0.7)
C.material('hair', '#15110f', 0.45)
C.material('straw', '#b39a63', 0.8)
C.material('strand_hair', '#17110d', 0.42)
C.material('sheen_hair', '#3a2a1f', 0.38)

G.face(body)
O.cloth(body, variant)
O.collar()
O.hakama()
O.obi_tails()
if variant == 'hero':
    O.sleeves(False); G.vest(body); G.haori(0.56); G.kote()
    G.hair(body, knot=True, band=None)
elif variant == 'bandit':
    O.sleeves(False); G.vest(body)
    G.hair(body, knot=False, band=None); G.kasa()
else:
    O.sleeves(True); G.haori(0.48); G.armor(body); G.sode((1, -1), 5); G.kote()
    G.hair(body, knot=True, band='obi')
# creases first, then tuck every layer under what is worn over it
def named(*names): return [o for o in C.PARTS if o.name.split('.')[0] in names]
for i, (names, amp, freq) in enumerate((
        (('kimono',), .009, (9, 9, 26)), (('vest',), .009, (10, 10, 18)), (('obi',), .0035, (5, 5, 70)),
        (('hips',), .006, (14, 14, 12)), (('hakamaL', 'hakamaR'), .016, (15, 15, 7)),
        (('sleeveL', 'sleeveR'), .013, (24, 9, 9)), (('flaps',), .010, (13, 13, 6)))):
    for o in named(*names): garment.fold(o, amp, freq, seed=i * 3.1)
garment.tuck([named('kimono', 'tabi'), named('hips', 'shin'), named('hakamaL', 'hakamaR'), named('obi'),
              named('vest', 'flaps', 'haori', 'sleeveL', 'sleeveR'), named('do', 'lace', 'tasset', 'tassetlace', 'sode', 'sodelace')], gap=.012, body=body)
# loose outer pieces stand further off than the usual search finds
garment.tuck([named('hips', 'hakamaL', 'hakamaR'), named('flaps', 'haori')], back=.13, reach=.18, max_push=.12, gap=.014, body=body)
garment.tuck([named('kimono'), named('sleeveL', 'sleeveR')], back=.075, reach=.12, max_push=.07, gap=.014, body=body)
G.trim_body(body)
C.PARTS.append(body)
body.parent = None
body.modifiers.clear()
for o in C.PARTS:
    o.parent = None
    o.modifiers.clear()
mesh = C.finish('swordsman', ao=False)

# eyes: white, iris, pupil by distance from each eye's forward axis
for n, c, r in (('sclera', '#b9b0a6', 0.25), ('iris', '#2b1a10', 0.15), ('pupil', '#050403', 0.1)):
    C.material(n, c, r)
em = eyes.data
em.materials.clear()
for n in ('sclera', 'iris', 'pupil'): em.materials.append(C.MATS[n])
cents = {}
for s in (1, -1):
    vs = [v.co for v in em.vertices if v.co.x * s > 0]
    lo = Vector([min(v[i] for v in vs) for i in range(3)]); hi = Vector([max(v[i] for v in vs) for i in range(3)])
    cents[s] = ((lo + hi) / 2, (hi - lo).x / 2)
for p in em.polygons:
    cen, rad = cents[1 if p.center.x > 0 else -1]
    d = p.center - cen
    q = (d.x * d.x + d.z * d.z) ** 0.5 / rad
    p.material_index = 0 if d.y > 0 or q > 0.5 else (1 if q > 0.22 else 2)

S = lambda set, tile, **kw: dict(set=set, tile=tile, **kw)
cloth = S('fabric', 0.22, rough=0.9, bump=0.8, wear=0.3, dirt=0.3, mud='#5a4a38', dirtHeight=0.45,
          patch=0.25, crevice=0.45)
SPECS = {
    'kimono': cloth, 'haori': cloth, 'hakama': dict(cloth, tile=0.3), 'obi': dict(cloth, tile=0.14),
    'trim': dict(cloth, tile=0.1), 'lace': dict(cloth, tile=0.06), 'tabi': cloth,
    'guard': S('leather', 0.25, rough=0.7, bump=0.7, wear=0.4, dirt=0.35),
    'lacquer': S('paint', 0.4, rough=0.3, bump=0.3, wear=0.5, dirt=0.2, under='#6a4a34'),
    'skin': S('plaster', 0.12, rough=0.55, bump=0.12, wear=0.0, dirt=0.05, patch=0.15, contrast=0.35),
    'lip': S('plaster', 0.1, rough=0.45, bump=0.1), 'brow': S('fabric', 0.02, rough=0.8, bump=0.8),
    'stubble': S('plaster', 0.03, rough=0.7, bump=0.4), 'hair': S('wood', 0.08, rough=0.45, bump=0.8),
    'straw': S('wood', 0.12, rough=0.8, bump=1.0, wear=0.3),
}
# the base bodies are far denser than a game needs: thin them before the atlas is baked
tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
target = {'hero': 60000, 'bandit': 34000, 'boss': 55000}[variant]
if tris > target:
    dec = mesh.modifiers.new('thin', 'DECIMATE')
    dec.ratio = target / tris
    bpy.ops.object.select_all(action='DESELECT'); mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.modifier_move_to_index(modifier='thin', index=0)
    bpy.ops.object.modifier_apply(modifier='thin')
print('TRIS', tris, '->', sum(len(p.vertices) - 2 for p in mesh.data.polygons))
GROUPS = {n: 'cloth' for n in ('kimono', 'haori', 'hakama', 'obi', 'trim', 'lace', 'tabi')}
GROUPS.update(hakama='striped', guard='leather', lacquer='lacquer', skin='skin', lip='skin', stubble='skin', hair='hair', brow='hair', straw='straw')
kit.texturize(mesh, {n: SPECS[n] for n in [m.name for m in mesh.data.materials] if n in SPECS}, size=2048, groups=GROUPS)

if 'preview' in args:
    C.preview(os.path.join(out, variant), (0, 0.95, 0), 4.2, [0, 35, 90, 180], (600, 900))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, variant + '.blend'))

anim.export(os.path.join(out, variant + '.glb'), rig, [mesh, eyes, *G.STRANDS], K)
print('EXPORTED', variant)
