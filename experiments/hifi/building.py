# blender -b -P building.py -- out.glb   : a textured apartment block, Z up, front faces -y.
import bpy, bmesh, math, os, sys, random, tempfile
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import textures

OUT = sys.argv[sys.argv.index('--') + 1]
TMP = tempfile.mkdtemp(prefix='kiln-tex-')
R = random.Random(3)
bpy.ops.wm.read_factory_settings(use_empty=True)

geo = {}   # material -> (verts, faces, uvs)
TILE = {'brick': 0.6, 'stone': 1.1, 'plaster': 1.6, 'concrete': 1.4, 'gravel': 1.0, 'wood': 0.5}

def quad(mat, pts, n):
    pts = [Vector(p) for p in pts]; n = Vector(n)
    if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(n) < 0: pts.reverse()
    V, F, U = geo.setdefault(mat, ([], [], []))
    t = TILE.get(mat, 1.0)
    def uv(p):
        if abs(n.z) > 0.7: return (p.x / t, p.y / t)
        if abs(n.x) > abs(n.y): return (p.y * (1 if n.x > 0 else -1) / t, p.z / t)
        return (p.x * (-1 if n.y > 0 else 1) / t, p.z / t)
    k = len(V); V.extend(pts); F.append(list(range(k, k + len(pts)))); U.extend(uv(p) for p in pts)

def box(mat, x0, x1, y0, y1, z0, z1, skip=''):
    c = lambda x, y, z: (x, y, z)
    faces = {'-x': [c(x0,y0,z0),c(x0,y1,z0),c(x0,y1,z1),c(x0,y0,z1)], '+x': [c(x1,y0,z0),c(x1,y1,z0),c(x1,y1,z1),c(x1,y0,z1)],
             '-y': [c(x0,y0,z0),c(x1,y0,z0),c(x1,y0,z1),c(x0,y0,z1)], '+y': [c(x0,y1,z0),c(x1,y1,z0),c(x1,y1,z1),c(x0,y1,z1)],
             '-z': [c(x0,y0,z0),c(x1,y0,z0),c(x1,y1,z0),c(x0,y1,z0)], '+z': [c(x0,y0,z1),c(x1,y0,z1),c(x1,y1,z1),c(x0,y1,z1)]}
    nrm = {'-x':(-1,0,0),'+x':(1,0,0),'-y':(0,-1,0),'+y':(0,1,0),'-z':(0,0,-1),'+z':(0,0,1)}
    for k, p in faces.items():
        if k not in skip: quad(mat, p, nrm[k])

def cyl(mat, x, y, z0, z1, r, seg=12, r1=None):
    r1 = r if r1 is None else r1
    ring = lambda z, rr: [(x + math.cos(a) * rr, y + math.sin(a) * rr, z) for a in (i / seg * math.tau for i in range(seg))]
    a, b = ring(z0, r), ring(z1, r1)
    for i in range(seg):
        j = (i + 1) % seg; m = (i + 0.5) / seg * math.tau
        quad(mat, [a[i], a[j], b[j], b[i]], (math.cos(m), math.sin(m), 0))
    if r1 > 0: quad(mat, b, (0, 0, 1))

class Face:
    """A wall face in its own coordinates: u along the wall, v up, o outward."""
    def __init__(s, origin, U, N): s.o, s.U, s.N = Vector(origin), Vector(U), Vector(N)
    def p(s, u, v, o=0): return s.o + s.U * u + s.N * o + Vector((0, 0, v))
    def box(s, mat, u0, u1, v0, v1, o0, o1):
        a, b = s.p(u0, v0, o0), s.p(u1, v1, o1)
        box(mat, min(a.x,b.x), max(a.x,b.x), min(a.y,b.y), max(a.y,b.y), min(a.z,b.z), max(a.z,b.z))
    def wall(s, mat, w, v0, v1, holes, depth=0.11):
        us = sorted({-w/2, w/2, *[h[0] for h in holes], *[h[1] for h in holes]})
        vs = sorted({v0, v1, *[h[2] for h in holes], *[h[3] for h in holes]})
        for a, b in zip(us, us[1:]):
            for c, d in zip(vs, vs[1:]):
                m, n = (a+b)/2, (c+d)/2
                if any(h[0] < m < h[1] and h[2] < n < h[3] for h in holes): continue
                quad(mat, [s.p(a,c), s.p(b,c), s.p(b,d), s.p(a,d)], s.N)
        for u0, u1, a, b in holes:   # reveals give the wall its thickness
            quad(mat, [s.p(u0,a), s.p(u0,b), s.p(u0,b,-depth), s.p(u0,a,-depth)], s.U)
            quad(mat, [s.p(u1,a), s.p(u1,b), s.p(u1,b,-depth), s.p(u1,a,-depth)], -s.U)
            quad('stone', [s.p(u0,a), s.p(u1,a), s.p(u1,a,-depth), s.p(u0,a,-depth)], (0,0,1))
            quad(mat, [s.p(u0,b), s.p(u1,b), s.p(u1,b,-depth), s.p(u0,b,-depth)], (0,0,-1))
    def glazing(s, u0, u1, a, b, mullions=1, transom=True):
        o, f = -0.10, 0.028
        lit = R.random() < 0.45
        quad('glass_lit' if lit else 'glass', [s.p(u0,a,o), s.p(u1,a,o), s.p(u1,b,o), s.p(u0,b,o)], s.N)
        for x0, x1 in [(u0, u0+f), (u1-f, u1)] + [(u0+(u1-u0)*(i+1)/(mullions+1)-f/3, u0+(u1-u0)*(i+1)/(mullions+1)+f/3) for i in range(mullions)]:
            s.box('frame', x0, x1, a, b, o, o+0.035)
        for y0, y1 in [(a, a+f), (b-f, b)] + ([(a+(b-a)*0.68, a+(b-a)*0.68+f*0.7)] if transom else []):
            s.box('frame', u0+f, u1-f, y0, y1, o, o+0.033)
        drop = R.choice([0, 0, 0.25, 0.45, 0.7])
        if drop: quad('blind', [s.p(u0+f,b-(b-a)*drop,o+0.004), s.p(u1-f,b-(b-a)*drop,o+0.004), s.p(u1-f,b-f,o+0.004), s.p(u0+f,b-f,o+0.004)], s.N)

W, D, G, FH, NF = 2.9, 2.7, 1.12, 0.9, 4
TOP = G + FH * NF
faces = [(Face((0,-D/2,0), (1,0,0), (0,-1,0)), W, 4, True), (Face((0,D/2,0), (-1,0,0), (0,1,0)), W, 4, False),
         (Face((W/2,0,0), (0,1,0), (1,0,0)), D, 3, False), (Face((-W/2,0,0), (0,-1,0), (-1,0,0)), D, 3, False)]

for F, w, cols, front in faces:
    pitch = (w - 0.3) / cols
    centres = [-w/2 + 0.15 + pitch * (i + 0.5) for i in range(cols)]
    holes = []
    for k in range(NF):
        z = G + FH * k
        for i, u in enumerate(centres):
            balcony = front and i in (1, 2) and k > 0
            holes.append((u - 0.19, u + 0.19, z + (0.05 if balcony else 0.2), z + 0.72, balcony, u, z))
    F.wall('brick', w, G, TOP, [h[:4] for h in holes])
    for u0, u1, a, b, balcony, u, z in holes:
        F.glazing(u0, u1, a, b)
        F.box('stone', u0-0.05, u1+0.05, b, b+0.08, -0.02, 0.022)                  # lintel
        F.box('stone', u-0.035, u+0.035, b, b+0.11, -0.02, 0.035)                  # keystone
        if balcony:
            F.box('concrete', u-0.29, u+0.29, a-0.075, a, 0, 0.27)
            for sx in (-0.24, 0.2): F.box('stone', u+sx, u+sx+0.04, a-0.16, a-0.075, 0, 0.12)
            F.box('iron', u-0.28, u+0.28, a+0.27, a+0.29, 0.235, 0.26)
            for i in range(13):
                x = u - 0.275 + i * 0.0445
                F.box('iron', x, x+0.01, a, a+0.27, 0.243, 0.253)
            for x in (u-0.28, u+0.27):
                F.box('iron', x, x+0.01, a+0.27, a+0.29, 0, 0.25)
                for j in range(5): F.box('iron', x, x+0.01, a, a+0.27, 0.02+j*0.045, 0.03+j*0.045)
        else:
            F.box('stone', u0-0.055, u1+0.055, a-0.05, a, -0.02, 0.075)            # sill
            if not front and R.random() < 0.18:
                F.box('metal', u-0.11, u+0.11, a-0.2, a-0.06, 0, 0.12)             # air conditioner
                F.box('iron', u-0.085, u+0.085, a-0.175, a-0.085, 0.12, 0.125)
    # ground floor: stone, with shopfronts and the entrance
    gh = [(-1.2, -0.42, 0.2, 0.82), (0.42, 1.2, 0.2, 0.82), (-0.24, 0.24, 0.0, 0.84)] if front else [(u-0.19, u+0.19, 0.3, 0.8) for u in centres]
    F.wall('stone', w, 0.0, G, gh, 0.14)
    for n, (u0, u1, a, b) in enumerate(gh):
        if front and n == 2:
            F.box('wood', u0, u1, a, 0.66, -0.13, -0.09)
            for x in (u0+0.04, 0.02):
                for y in (0.08, 0.38): F.box('wood', x, x+0.18, y, y+0.23, -0.09, -0.075)
            F.glazing(u0, u1, 0.66, b, 2, False)
            F.box('brass', 0.14, 0.17, 0.34, 0.37, -0.075, -0.05)
        else:
            F.glazing(u0, u1, a, b, 2 if front else 1)
            F.box('stone', u0-0.04, u1+0.04, a-0.05, a, -0.02, 0.06)
    F.box('concrete', -w/2-0.02, w/2+0.02, 0.0, 0.1, -0.02, 0.035)                 # plinth
    # string courses, cornice with dentils
    for z, t, o in [(G-0.07, 0.09, 0.07), (G+FH-0.02, 0.045, 0.035), (TOP-FH-0.02, 0.045, 0.035), (TOP, 0.07, 0.07), (TOP+0.07, 0.07, 0.13), (TOP+0.14, 0.04, 0.17)]:
        F.box('stone', -w/2-o, w/2+o, z, z+t, -0.03, o)
    for i in range(int(w / 0.12)):
        u = -w/2 + 0.04 + i * 0.12
        F.box('stone', u, u+0.055, TOP-0.065, TOP, 0, 0.06)

# corner quoins
for sx in (-1, 1):
    for sy in (-1, 1):
        for i in range(int((TOP - G) / 0.15)):
            z = G + 0.02 + i * 0.15; a, b = (0.19, 0.11) if i % 2 else (0.11, 0.19)
            x, y = sx * W/2, sy * D/2
            box('stone', *sorted((x + sx*0.022, x - sx*a)), *sorted((y + sy*0.022, y - sy*b)), z, z + 0.135)

# awnings and sign over the shops
front = faces[0][0]
for u0, u1 in [(-1.24, -0.38), (0.38, 1.24)]:
    n = 9
    for i in range(n):
        a, b = u0 + (u1-u0)*i/n, u0 + (u1-u0)*(i+1)/n
        m = 'canvas_a' if i % 2 else 'canvas_b'
        quad(m, [front.p(a,0.94,0.01), front.p(b,0.94,0.01), front.p(b,0.83,0.34), front.p(a,0.83,0.34)], (0,-0.3,1))
        quad(m, [front.p(a,0.83,0.34), front.p(b,0.83,0.34), front.p(b,0.77,0.34), front.p(a,0.77,0.34)], (0,-1,0))
front.box('wood', -0.34, 0.34, 0.87, 0.99, 0, 0.04)
front.box('concrete', -0.34, 0.34, -0.0, 0.035, 0, 0.2)

# roof
R0 = TOP + 0.18
box('gravel', -W/2, W/2, -D/2, D/2, TOP - 0.05, TOP + 0.02, skip='-z')
for F, w, _, _ in faces:
    F.box('brick', -w/2, w/2, TOP+0.02, TOP+0.4, -0.12, -0.0)
    F.box('stone', -w/2-0.035, w/2+0.035, TOP+0.4, TOP+0.46, -0.15, 0.035)
box('brick', -1.05, -0.25, 0.1, 0.9, TOP, TOP+0.68); box('concrete', -1.1, -0.2, 0.05, 0.95, TOP+0.68, TOP+0.74)
box('iron', -0.82, -0.5, 0.085, 0.1, TOP+0.02, TOP+0.52)
for x, y in [(0.45, 0.35), (0.95, 0.35), (0.45, 0.85), (0.95, 0.85)]: box('iron', x, x+0.04, y, y+0.04, TOP, TOP+0.42)
cyl('wood', 0.72, 0.62, TOP+0.42, TOP+0.98, 0.34, 24)
for z in (0.5, 0.68, 0.88): cyl('iron', 0.72, 0.62, TOP+z, TOP+z+0.02, 0.348, 24)
cyl('metal', 0.72, 0.62, TOP+0.98, TOP+1.2, 0.37, 24, 0.0)
for x, y in [(-0.7, -0.7), (0.0, -0.8), (0.7, -0.6)]:
    box('metal', x-0.14, x+0.14, y-0.11, y+0.11, TOP+0.02, TOP+0.2); cyl('iron', x, y, TOP+0.2, TOP+0.215, 0.085, 12)
for x, y in [(1.1, -0.1), (-0.4, -0.45)]:
    cyl('metal', x, y, TOP, TOP+0.26, 0.04); cyl('metal', x, y, TOP+0.27, TOP+0.31, 0.075, 12, 0.02)
for x in (-W/2-0.03, W/2+0.03): cyl('metal', x, D/2-0.2, 0.05, TOP, 0.026)

FLAT = {'frame': ((0.82,0.80,0.74), 0.55, 0), 'iron': ((0.025,0.028,0.032), 0.45, 0.7), 'metal': ((0.42,0.45,0.47), 0.4, 0.8),
        'brass': ((0.7,0.5,0.18), 0.3, 1), 'glass': ((0.03,0.055,0.075), 0.06, 0.55), 'glass_lit': ((0.06,0.08,0.09), 0.1, 0.3),
        'blind': ((0.62,0.55,0.42), 0.9, 0), 'canvas_a': ((0.30,0.035,0.03), 0.85, 0), 'canvas_b': ((0.75,0.68,0.55), 0.85, 0)}
for name, (V, F, U) in geo.items():
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F)
    layer = me.uv_layers.new()
    for i, loop in enumerate(me.loops): layer.data[i].uv = U[loop.vertex_index]
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    nt = mat.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    if name in textures.SETS:
        c, n, r = textures.make(name, TMP)
        def tex(img):
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; return t
        nt.links.new(tex(c).outputs['Color'], bsdf.inputs['Base Color'])
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex(n).outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
        sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tex(r).outputs['Color'], sep.inputs['Color']); nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    else:
        col, rough, metal = FLAT[name]
        bsdf.inputs['Base Color'].default_value = (*col, 1); bsdf.inputs['Roughness'].default_value = rough; bsdf.inputs['Metallic'].default_value = metal
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    if name in ('stone', 'concrete', 'wood', 'metal'):
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
        bev = ob.modifiers.new('bevel', 'BEVEL'); bev.width = 0.007; bev.segments = 1; bev.limit_method = 'ANGLE'

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_image_format='JPEG', export_jpeg_quality=88, export_yup=True)
print('EXPORTED', OUT, 'materials', len(geo))
