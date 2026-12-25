
# Binds the Blender Studio base body (CC0) to the Quaternius Universal Animation Library rig (CC0).
# fit() leaves a scene with armature 'Rig' (T-pose, joints moved to this body) and objects 'body', 'eyes'.
import bpy, math
from mathutils import Vector, Matrix

SCALE = 1.065
def v(x, y, z): return Vector((x, y, z))
# joints measured on the scaled body (Blender coords, faces -y, left = +x); left side only
J = {'hips': (v(0,.035,.955), v(0,.02,1.06)), 'spine.001': (v(0,.02,1.06), v(0,.01,1.19)),
     'spine.002': (v(0,.01,1.19), v(0,.012,1.33)), 'spine.003': (v(0,.012,1.33), v(0,.005,1.49)),
     'neck': (v(0,.005,1.49), v(0,-.015,1.585)), 'head': (v(0,-.015,1.585), v(0,-.02,1.68)),
     'shoulder.L': (v(.02,-.04,1.45), v(.18,.01,1.44)), 'upper_arm.L': (v(.18,.01,1.44), v(.285,-.012,1.175)),
     'forearm.L': (v(.285,-.012,1.175), v(.39,-.07,.932)), 'hand.L': (v(.39,-.07,.932), v(.41,-.09,.90)),
     'thigh.L': (v(.092,.022,.95), v(.128,.018,.525)), 'shin.L': (v(.128,.018,.525), v(.176,.05,.095)),
     'foot.L': (v(.176,.05,.095), v(.19,-.07,.025)), 'toe.L': (v(.19,-.07,.025), v(.20,-.15,.02))}
FINGERS = {'f_index': ((.428,-.134,.856), (.447,-.178,.793)), 'f_middle': ((.432,-.118,.845), (.456,-.153,.769)),
           'f_ring': ((.432,-.096,.837), (.456,-.120,.763)), 'f_pinky': ((.425,-.073,.833), (.449,-.068,.772))}
THUMB = [(.385,-.090,.919), (.385,-.141,.895), (.388,-.168,.874), (.393,-.188,.860)]
for f,(a,b) in FINGERS.items():
    a, b = Vector(a), Vector(b)
    p = [a, a.lerp(b,.45), a.lerp(b,.73), b]
    for i in range(3): J['%s.0%d.L' % (f,i+1)] = (p[i], p[i+1])
for i in range(3): J['thumb.0%d.L' % (i+1)] = (Vector(THUMB[i]), Vector(THUMB[i+1]))
for k,(a,b) in list(J.items()):
    if k.endswith('.L'): J[k[:-1]+'R'] = (v(-a.x,a.y,a.z), v(-b.x,b.y,b.z))

def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o

def frame(d, across):
    y = d.normalized(); x = (across - y*across.dot(y)).normalized()
    return Matrix((x, y, x.cross(y))).transposed()

def fit(body_blend, ual_glb):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=ual_glb)
    rig = next(o for o in scene.objects if o.type == 'ARMATURE')
    for o in list(scene.objects):
        if o != rig: bpy.data.objects.remove(o)
    rig.name = 'Rig'
    with bpy.data.libraries.load(body_blend) as (s, d):
        d.objects = ['GEO-body_male_realistic'] + [n for n in s.objects if n.startswith('GEO-body_male_realistic.eye')]
    for o in d.objects:
        o.parent = None; scene.collection.objects.link(o)
    body, eyes = d.objects[0], d.objects[1:]
    offset = body.location.copy()
    bpy.context.view_layer.update()
    for o in d.objects:
        m = o.matrix_world.copy(); m.translation -= offset
        o.matrix_world = Matrix.Scale(SCALE, 4) @ m
    bpy.context.view_layer.update()
    active(body)
    mr = next((m for m in body.modifiers if m.type == 'MULTIRES'), None)
    if mr:
        mr.levels = min(1, mr.total_levels); bpy.ops.object.modifier_apply(modifier=mr.name)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    body.name = 'body'; body.data.materials.clear()
    for e in eyes:
        active(e); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # fit armature: same bones, joints on the body
    fa = rig.copy(); fa.data = rig.data.copy(); fa.animation_data_clear(); fa.name = 'fit'; scene.collection.objects.link(fa)
    for p in fa.pose.bones: p.matrix_basis.identity()
    R = rig.matrix_world
    goal = {}   # UAL rest direction and knuckle line, world
    for b in rig.data.bones:
        goal[b.name] = (R @ b.head_local, R @ b.tail_local)
    active(fa); bpy.ops.object.mode_set(mode='EDIT')
    inv = fa.matrix_world.inverted()
    for b in fa.data.edit_bones: b.use_connect = False
    for b in fa.data.edit_bones:
        key = b.name[4:]
        if key in J: b.head, b.tail = inv @ J[key][0], inv @ J[key][1]
    bpy.ops.object.mode_set(mode='OBJECT')
    for b in fa.data.bones: b.use_deform = b.name[4:] in J
    bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); fa.select_set(True)
    bpy.context.view_layer.objects.active = fa
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')

    # pose the fit armature so every bone points the way the UAL bone does
    order = []
    def walk(p): order.append(p); [walk(c) for c in p.children]
    walk(fa.pose.bones['root'])
    M = fa.matrix_world
    for p in order:
        key = p.name[4:]
        if key not in J: continue
        bpy.context.view_layer.update()
        cur = (M @ p.tail) - (M @ p.head)
        want = goal[p.name][1] - goal[p.name][0]
        if key.startswith('hand'):
            s = key[-1]
            now = (M @ fa.pose.bones['DEF-f_index.01.'+s].head) - (M @ fa.pose.bones['DEF-f_pinky.01.'+s].head)
            then = goal['DEF-f_index.01.'+s][0] - goal['DEF-f_pinky.01.'+s][0]
            q = (frame(want, then) @ frame(cur, now).transposed()).to_quaternion()
        else:
            q = cur.rotation_difference(want)
        h = M @ p.head
        p.matrix = M.inverted() @ (Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h) @ M @ p.matrix)
    bpy.context.view_layer.update()
    posed = {p.name: (M @ p.head, (M @ p.tail - M @ p.head).length) for p in fa.pose.bones}
    active(body)
    mod = next(m for m in body.modifiers if m.type == 'ARMATURE')
    bpy.ops.object.modifier_apply(modifier=mod.name)
    body.parent = None
    bpy.data.objects.remove(fa)

    # move the UAL joints to this body, keeping bone directions and rolls (so its clips still apply)
    old_hips = goal['DEF-hips'][0].z
    active(rig); bpy.ops.object.mode_set(mode='EDIT')
    inv = rig.matrix_world.inverted()
    for b in rig.data.edit_bones: b.use_connect = False
    for b in rig.data.edit_bones:
        if b.name[4:] not in J: continue
        d = (b.tail - b.head).normalized(); roll = b.roll
        head, length = posed[b.name]
        b.head = inv @ head; b.tail = b.head + d * (rig.matrix_world.to_scale().x and length / rig.matrix_world.to_scale().x); b.roll = roll
    bpy.ops.object.mode_set(mode='OBJECT')
    body.parent = rig
    body.matrix_parent_inverse = rig.matrix_world.inverted()
    body.modifiers.new('rig', 'ARMATURE').object = rig
    # eyes: one mesh, rigid on the head; they move with the head joint
    active(eyes[0]); eyes[1].select_set(True); bpy.ops.object.join()
    e = eyes[0]; e.name = 'eyes'; e.data.materials.clear()
    for g in list(e.vertex_groups): e.vertex_groups.remove(g)
    e.data.transform(Matrix.Translation(posed['DEF-head'][0] - J['head'][0]))
    e.vertex_groups.new(name='DEF-head').add(range(len(e.data.vertices)), 1.0, 'REPLACE')
    e.parent = rig; e.matrix_parent_inverse = rig.matrix_world.inverted()
    e.modifiers.new('rig', 'ARMATURE').object = rig
    return rig, body, e, posed['DEF-hips'][0].z / old_hips
