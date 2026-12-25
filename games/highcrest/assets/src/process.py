
import bpy, sys, math, numpy as np
from mathutils import Matrix, Vector
src, out, plate, hero = sys.argv[sys.argv.index('--')+1:]
hero = hero == 'hero'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
D = bpy.data
# --- no third-party logos: tyre lettering, plate, steering emblem
def px(i):
    a = np.empty(len(i.pixels), dtype=np.float32); i.pixels.foreach_get(a); return a.reshape(i.size[1], i.size[0], 4)
def put(i, a):
    i.pixels.foreach_set(a.ravel()); i.update(); i.pack()
def users(img):
    return [m.name for m in D.materials if m.use_nodes for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and n.image==img]
for i in list(D.images):
    if i.size[0] == 0: continue
    u = users(i); print('USE', i.name, tuple(i.size), sorted(set(u)))
    if 'Tireside' in u and i.size[0] == 1024:
        a = px(i); h, w, _ = a.shape
        yy, xx = np.mgrid[0:h, 0:w]; dx = xx-(w-1)/2; dy = yy-(h-1)/2; r = np.hypot(dx, dy); ri = r.astype(int)
        if a[..., 2].mean() > .8:
            n = a[..., :2]*2-1; ur = dx/np.maximum(r, 1); vr = dy/np.maximum(r, 1); rad = n[..., 0]*ur+n[..., 1]*vr
            prof = np.array([np.median(rad[ri == k]) if (ri == k).any() else 0 for k in range(ri.max()+1)])
            p = prof[ri]; a[..., 0] = p*ur*.5+.5; a[..., 1] = p*vr*.5+.5; a[..., 2] = np.sqrt(np.maximum(0, 1-p*p))*.5+.5
        else:
            a[..., :3] = .115
            ring = (r > w*.452) & (r < w*.462); a[ring, :3] = (.9, .72, .1)
        put(i, a)
    if 'License' in u and tuple(i.size) == (512, 128):
        p = D.images.load(plate); q = px(p); assert q.shape == px(i).shape, q.shape; put(i, q); D.images.remove(p)
for n in ['InteriorSteeringEmblem']:
    if n in D.objects: D.objects.remove(D.objects[n], do_unlink=True)
sc = bpy.context.scene; vl = bpy.context.view_layer
wheels = [o for o in D.objects if o.type=='EMPTY' and o.name.startswith('Wheel')]
for w in wheels:
    print('ROT', w.name, w.rotation_mode, [round(v, 2) for v in w.matrix_world.to_euler()], [round(v, 3) for v in w.matrix_world.translation])
vl.update()
# straighten the steered front wheels
for w in wheels:
    t = w.matrix_world.translation.copy()
    for c in w.children_recursive:
        if c.type=='MESH' and 'Mesh' in c.name:
            pts=[c.matrix_local @ v.co for v in c.data.vertices]
            print('LOCAL', w.name, [round(max(p[k] for p in pts)-min(p[k] for p in pts), 3) for k in range(3)], [round((max(p[k] for p in pts)+min(p[k] for p in pts))/2, 3) for k in range(3)])
    w.rotation_mode = 'QUATERNION'
    w.matrix_world = Matrix.Translation(t)
vl.update()
turn = Matrix.Rotation(math.radians(90), 4, 'Z')
groups = {}
ratio = {'BodyWindshieldWipers': .12}
KEEPSEP = {'Headlight': 'headlights', 'Brakelight': 'brakelights', 'Signallight': 'signals', 'Glass': 'glass'}
for o in [o for o in D.objects if o.type=='MESH']:
    n = o.name; top = o
    while top.parent and not (top.type=='EMPTY' and top.name.startswith('Wheel')): top = top.parent
    wheel = top.name if top.name.startswith('Wheel') and top.type=='EMPTY' else None
    pad = 'BrakePad' in n
    if wheel: r = .3 if pad else (.55 if 'Rim' in n else 1)
    else: r = .12 if n=='BodyWindshieldWipers' else 1
    if not hero:
        inside = n.startswith('Interior') or n in ('Engine', 'BodyHoodInterior01')
        if n.startswith(('InteriorPedal', 'InteriorDoor', 'InteriorSteeringH', 'BodyWindshieldWipers', 'BodyDoorLHandle', 'BodyDoorRHandle', 'InteriorPillar','InteriorCage','InteriorRear')) or pad:
            D.objects.remove(o, do_unlink=True); continue
        r = .12 if (wheel and 'Rim' in n) else (.18 if inside else (.34 if len(o.data.polygons) > 1500 else (.6 if len(o.data.polygons) > 400 else 1)))
    g = KEEPSEP.get(o.data.materials[0].name if len(o.data.materials)==1 else '', None) or (wheel if wheel and not pad else 'body')
    vl.objects.active = o
    if r < 1:
        me = o.data; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = r; m.use_collapse_triangulate = True
    groups.setdefault(g, []).append(o)
dg = bpy.context.evaluated_depsgraph_get()
centres = {w.name: w.matrix_world.translation.copy() for w in wheels}
made = {}
for g, obs in groups.items():
    nobs = []
    for o in obs:
        me = D.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0: me.flip_normals()
        nobs.append(D.objects.new('tmp_'+o.name, me)); sc.collection.objects.link(nobs[-1])
        # the same uv layer names, so the join keeps them all
        for k, l in enumerate(me.uv_layers): l.name = 'UV%d' % k
    made[g] = nobs
for o in list(D.objects):
    if not o.name.startswith('tmp_'): D.objects.remove(o, do_unlink=True)
ground = 1e9
final = {}
for g, nobs in made.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in nobs: o.select_set(True)
    vl.objects.active = nobs[0]
    if len(nobs) > 1: bpy.ops.object.join()
    o = vl.objects.active; o.name = g; final[g] = o
    o.data.transform(turn)
    if g.startswith('Wheel'): ground = min(ground, min(v.co.z for v in o.data.vertices))
for g, o in final.items():
    if g in centres:
        c = turn @ centres[g]; o.data.transform(Matrix.Translation(-c)); o.location = c - Vector((0, 0, ground))
    else: o.data.transform(Matrix.Translation((0, 0, -ground)))
    while len(o.data.uv_layers) > 2: o.data.uv_layers.remove(o.data.uv_layers[-1])
    o.data.calc_loop_triangles()
    bb=[[round(f(v.co[k] for v in o.data.vertices),2) for k in range(3)] for f in (min,max)]
    print('OUT', g, len(o.data.loop_triangles), [round(v, 3) for v in o.location], bb, [m.name for m in o.data.materials], [l.name for l in o.data.uv_layers])
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=82, export_yup=True, export_apply=False)
