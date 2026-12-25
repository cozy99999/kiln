# Shared helpers for the Reedwind models. All positions are glTF coordinates (x = character left, y = up, z = forward).
import bpy, bmesh, math, os, sys
from mathutils import Vector
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..', 'tools', 'blender'))
import kit

def V(x, y, z): return Vector((x, -z, y))
def lerp(a, b, t): return a + (b - a) * t

def hexlin(h):
    c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]

MATS = {}
def material(name, color, rough=0.6, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    n.inputs['Base Color'].default_value = hexlin(color) + [1]
    n.inputs['Roughness'].default_value = rough
    n.inputs['Metallic'].default_value = metal
    MATS[name] = m
    return m

def reset():
    MATS.clear(); PARTS.clear()

PARTS = []
def obj(name, verts, faces, mat, weights, bevel=0.0, segments=2, smooth=40):
    """weights: bone name for rigid parts, or a list (per vertex) of {bone: w}."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    me.materials.append(MATS[mat])
    if weights:
        if isinstance(weights, str): weights = [{weights: 1.0}] * len(verts)
        groups = {}
        for i, w in enumerate(weights):
            for bone, k in w.items():
                if bone not in groups: groups[bone] = o.vertex_groups.new(name=bone)
                groups[bone].add([i], k, 'REPLACE')
    if bevel:
        mod = o.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel; mod.segments = segments; mod.limit_method = 'ANGLE'; mod.angle_limit = math.radians(35)
        mod.harden_normals = False
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier='bevel')
    o.data.shade_smooth()
    o.data.set_sharp_from_angle(angle=math.radians(smooth))
    PARTS.append(o)
    return o

def frame(d):
    """side (+x-ish) and forward (+z-ish) axes perpendicular to d, in Blender space."""
    d = d.normalized()
    f = V(0, 0, 1) - d * V(0, 0, 1).dot(d)
    if f.length < 0.2: f = V(0, 1, 0) - d * V(0, 1, 0).dot(d)
    f.normalize()
    s = V(1, 0, 0) - d * V(1, 0, 0).dot(d) - f * V(1, 0, 0).dot(f)
    s.normalize()
    return s, f

def loft(name, rings, mat, n=20, **kw):
    """rings: [(centre(x,y,z), rx, rz, weights)] ; tube along them, capped."""
    pts = [V(*r[0]) for r in rings]
    verts, weights, faces = [], [], []
    for i, (c, rx, rz, w) in enumerate(rings):
        d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        s, f = frame(d)
        for k in range(n):
            a = 2 * math.pi * k / n
            verts.append(pts[i] + s * math.sin(a) * rx + f * math.cos(a) * rz)
            weights.append(w)
    for i in range(len(rings) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    faces.append(tuple(range(n - 1, -1, -1)))
    faces.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    return obj(name, verts, faces, mat, weights if rings[0][3] else None, smooth=60, **kw)

def plate(name, A, B, r0, r1, th0, th1, mat, bone, thick=0.016, chamfer=0.22, bulge=0.0, nu=14, nv=8, bevel=0.005, squash=1.0):
    """Curved armour shell around the axis A->B. th in degrees: 0 = front, +90 = left (+x). squash scales the front/back radius."""
    a, b = V(*A), V(*B)
    s, f = frame(b - a)
    full = th1 - th0 >= 359
    mid = (th0 + th1) / 2
    cols = nu if not full else nu + 0
    verts = []
    for layer in (0, 1):
        for j in range(nv + 1):
            v = j / nv
            r = lerp(r0, r1, v) + bulge * math.sin(math.pi * v) - (thick if layer else 0)
            k = 1 - (0 if full else chamfer * max(0, 1 - min(v, 1 - v) / 0.22))
            for i in range(cols + 1):
                th = math.radians(mid + (lerp(th0, th1, i / cols) - mid) * k)
                verts.append(a.lerp(b, v) + s * math.sin(th) * r + f * math.cos(th) * r * squash)
    w = cols + 1
    idx = lambda l, j, i: l * w * (nv + 1) + j * w + i
    faces = []
    for l in (0, 1):
        for j in range(nv):
            for i in range(cols):
                q = (idx(l, j, i), idx(l, j, i + 1), idx(l, j + 1, i + 1), idx(l, j + 1, i))
                faces.append(q if l == 0 else q[::-1])
    for i in range(cols):
        faces.append((idx(1, 0, i), idx(1, 0, i + 1), idx(0, 0, i + 1), idx(0, 0, i)))
        faces.append((idx(0, nv, i), idx(0, nv, i + 1), idx(1, nv, i + 1), idx(1, nv, i)))
    if not full:
        for j in range(nv):
            faces.append((idx(0, j, 0), idx(0, j + 1, 0), idx(1, j + 1, 0), idx(1, j, 0)))
            faces.append((idx(1, j, cols), idx(1, j + 1, cols), idx(0, j + 1, cols), idx(0, j, cols)))
    return obj(name, verts, faces, mat, bone, bevel=bevel, smooth=35)

def box(name, c, size, mat, bone, bevel=0.008, rot=(0, 0, 0), taper=1.0):
    """size = (x, y, z) in glTF axes; rot = euler in Blender axes; taper scales the top in x and z."""
    from mathutils import Euler
    e = Euler(rot).to_matrix()
    verts = []
    for y in (-0.5, 0.5):
        k = taper if y > 0 else 1
        for x, z in ((-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)):
            verts.append(V(*c) + e @ V(x * size[0] * k, y * size[1], z * size[2] * k))
    faces = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    return obj(name, verts, faces, mat, bone, bevel=bevel, smooth=40)

def prism(name, outline, x0, x1, mat, bone=None, bevel=0.006):
    """Side profile [(z, y)] extruded from x0 to x1."""
    n = len(outline)
    verts = [V(x, y, z) for x in (x0, x1) for z, y in outline]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    for i in range(n): faces.append((i, i + n, (i + 1) % n + n, (i + 1) % n))
    return obj(name, verts, faces, mat, bone, bevel=bevel)

def rod(name, A, B, r, mat, bone=None, n=14, r1=None, bevel=0.002):
    r1 = r if r1 is None else r1
    o = loft(name, [(A, r, r, None), (B, r1, r1, None)], mat, n=n)
    if bone:
        g = o.vertex_groups.new(name=bone); g.add(list(range(len(o.data.vertices))), 1, 'REPLACE')
    return o

def finish(name, ao=True):
    """Join the parts, add metre-scale box UVs and ambient occlusion in vertex colours."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in PARTS: o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    me = o.data
    uv = me.uv_layers.new(name='UVMap') if not me.uv_layers else me.uv_layers[0]
    for p in me.polygons:
        nx, ny, nz = map(abs, p.normal)
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (co.y, co.z) if nx >= max(ny, nz) else (co.x, co.z) if ny >= nz else (co.x, co.y)
    col = me.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='POINT')
    me.color_attributes.active_color = col
    if ao:
        sc = bpy.context.scene
        sc.render.engine = 'CYCLES'
        sc.cycles.samples = 48
        sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 0.12
        sc.render.bake.target = 'VERTEX_COLORS'
        bpy.ops.object.bake(type='AO')
        # soften: keep some light in creases
        for d in col.data:
            k = 0.35 + 0.65 * d.color[0]
            d.color = (k, k, k, 1)
    PARTS.clear()
    print('built', name, len(me.vertices), 'verts', len(me.polygons), 'faces')
    return o

def export(path, objects, anim=False):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
        if o.type == 'MESH' and o.data.validate(clean_customdata=False): print('mesh repaired', o.name)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False,
        export_animations=anim, export_animation_mode='ACTIONS', export_vertex_color='ACTIVE', export_yup=True,
        export_image_format='JPEG', export_image_quality=85)

def preview(path, target, dist, views=(0, 90, 180, 35), size=(500, 800)):
    """Render a few turntable views side by side for checking (yaw 0 = from the front)."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24
    sc.render.resolution_x, sc.render.resolution_y = size
    w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (0.35, 0.37, 0.4, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 4; sun.rotation_euler = (math.radians(50), 0, math.radians(30)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.lens = 85; sc.collection.objects.link(cam); sc.camera = cam
    t = V(*target)
    for i, yaw in enumerate(views):
        a = math.radians(yaw)
        cam.location = t + V(math.sin(a) * dist, dist * 0.08, math.cos(a) * dist)
        cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = path + str(i) + '.png'
        bpy.ops.render.render(write_still=True)
