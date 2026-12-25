
# Costume pieces for Reedwind swordsmen, built on the T-posed fitted body (Blender coords: faces -y, left=+x, z up).
from mathutils.bvhtree import BVHTree
import bpy, bmesh, math
from mathutils import Vector
import _common as C

def _drape(bm, skin, inflate, rounds):
    """Let a skin-tight shell hang like cloth: smoothing bridges the hollows between muscles,
    and any vertex that sinks closer to the body than `inflate` is pushed back out."""
    inner = [v for v in bm.verts if not v.is_boundary]
    for _ in range(rounds):
        new = [sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges) for v in inner]
        for v, co in zip(inner, new):
            v.co = v.co.lerp(co, 0.7)
            hit, n, _i, _d = skin.find_nearest(v.co)
            gap = (v.co - hit).dot(n)
            if gap < inflate: v.co += n * (inflate - gap)

def shell(body, name, keep, inflate, mat, wrinkle=0.0, drape=0):
    skin = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get()) if drape else None
    """Copy the body faces where keep(centre) is true and push them out; skin weights come along."""
    o = body.copy(); o.data = body.data.copy(); o.name = name
    bpy.context.scene.collection.objects.link(o)
    o.parent = None; o.modifiers.clear()
    bm = bmesh.new(); bm.from_mesh(o.data)
    bm.normal_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES')
    # the face selection leaves a sawtooth edge: relax the open boundary along itself
    for _ in range(12):
        new = {}
        for v in bm.verts:
            nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(nb) == 2: new[v] = v.co * 0.4 + (nb[0].co + nb[1].co) * 0.3
        for v, co in new.items(): v.co = co
    bm.normal_update()
    for v in bm.verts:
        w = math.sin(v.co.z * 95 + v.co.x * 23) * math.sin(v.co.x * 61 - v.co.y * 37)
        v.co += v.normal * (inflate + wrinkle * w)
    if drape:
        _drape(bm, skin, inflate, drape)
        bm.normal_update()
    bm.to_mesh(o.data); bm.free()
    o.data.materials.clear(); o.data.materials.append(C.MATS[mat])
    o.data.shade_smooth()
    C.PARTS.append(o)
    return o

def sweep(name, rings, mat, n=28, pleats=0, depth=0.0, arc=(0, 360), thick=0.0):
    """rings: [(centre Vector, axisA Vector, axisB Vector, weights)]. Open tube; arc < 360 leaves a slit."""
    full = arc[1] - arc[0] >= 359
    cols = n if full else n + 1
    verts, weights, faces = [], [], []
    for i, (c, a, b, w) in enumerate(rings):
        t = i / (len(rings) - 1)
        for k in range(cols):
            th = math.radians(arc[0] + (arc[1] - arc[0]) * k / n)
            r = 1 + depth * (0.3 + t) * abs(math.sin(th * pleats / 2)) if pleats else 1
            p = c + (a * math.sin(th) + b * math.cos(th)) * r
            verts.append(p); weights.append(w(p) if callable(w) else w)
    for i in range(len(rings) - 1):
        for k in range(cols if full else cols - 1):
            a, b = i * cols + k, i * cols + (k + 1) % cols
            faces.append((a, b, b + cols, a + cols))
    o = C.obj(name, verts, faces, mat, weights, smooth=50)
    if thick:
        bpy.context.view_layer.objects.active = o
        m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = thick; m.offset = 0
        bpy.ops.object.modifier_apply(modifier='s')
    return o

def hull(body, z, off, n=56, xmax=0.19):
    """Convex outline of the torso at height z (support-function hull), pushed out by off."""
    vs = [v.co for v in body.data.vertices if abs(v.co.z - z) < 0.02 and abs(v.co.x) < xmax]
    cy = (min(v.y for v in vs) + max(v.y for v in vs)) / 2
    dirs = [(math.sin(2*math.pi*k/n), -math.cos(2*math.pi*k/n)) for k in range(n)]
    h = [max(v.x*a + (v.y - cy)*b for v in vs) for a, b in dirs]
    out = []
    for a, b in dirs:
        r = min(h[j] / (a*c + b*d) for j, (c, d) in enumerate(dirs) if a*c + b*d > 0.3)
        out.append(Vector((a*(r + off), cy + b*(r + off), z)))
    return out

def band(name, lo, hi, mat, weights, thick=0.006):
    """Closed strip between two outlines of equal length."""
    n = len(lo)
    faces = [(k, (k+1) % n, n + (k+1) % n, n + k) for k in range(n)]
    o = C.obj(name, lo + hi, faces, mat, [weights]*(2*n), smooth=50)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = thick; m.offset = 0
    bpy.ops.object.modifier_apply(modifier='s')
    return o

def ribbon(name, pts, width, mat, weights, thick=0.008):
    """Flat strip along pts, lying against a surface that faces -y."""
    verts = []
    for i, p in enumerate(pts):
        d = pts[min(i+1, len(pts)-1)] - pts[max(i-1, 0)]
        s = d.cross(Vector((0, -1, 0))).normalized() * width / 2
        verts += [p - s, p + s]
    faces = [(2*i, 2*i+1, 2*i+3, 2*i+2) for i in range(len(pts)-1)]
    o = C.obj(name, verts, faces, mat, [weights(p) for p in verts], smooth=50)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = thick; m.offset = 0
    bpy.ops.object.modifier_apply(modifier='s')
    return o

def clamp(t): return max(0.0, min(1.0, t))
def blend(a, b, t):
    t = clamp(t)
    return {a: 1 - t, b: t}

def brod(name, a, b, r, mat, bone, **kw):
    """rod() between two Blender-space points (C.rod takes glTF axes)."""
    g = lambda p: (p.x, p.z, -p.y)
    return C.rod(name, g(a), g(b), r, mat, bone, **kw)
