
import math, random, bpy, bmesh
from mathutils import Vector
import _common as C
import garment
from mathutils.bvhtree import BVHTree
from clothes import shell, sweep, clamp, blend, brod, hull, band

Vec = Vector

def haori(low=0.56):
    def w(p):
        side = 'L' if p.x > 0 else 'R'
        t = clamp((1.0 - p.z) / 0.3) * clamp(abs(p.x) / 0.1) * 0.75
        if p.z > 1.02: return blend('DEF-hips', 'DEF-spine.001', (p.z - 1.02) / 0.08)
        return blend('DEF-hips', 'DEF-thigh.' + side, t)
    rings = []
    for z, rx, ry, cy in ((1.10, .212, .178, -.028), (0.96, .226, .192, -.022), (0.82, .240, .198, -.01), (0.69, .255, .21, 0), (low, .272, .225, .008)):
        rings.append((Vec((0, cy, z)), Vec((rx, 0, 0)), Vec((0, -ry, 0)), w))
    sweep('flaps', rings, 'haori', n=60, pleats=16, depth=0.035, arc=(34, 326), thick=0.006)

def vest(body):
    def keep(c):
        if not (1.075 < c.z < 1.53 and abs(c.x) < 0.182): return False
        if c.y < -0.02 and abs(c.x) < 0.028 + max(0, c.z - 1.12) * 0.24: return False
        return not (c.z > 1.50 and abs(c.x) < 0.075)
    shell(body, 'vest', keep, 0.033, 'haori', 0.0015, drape=60)

def strip(name, lo, hi, mat, w, thick=0.006):
    """Open curved plate between two polylines of equal length."""
    n = len(lo)
    faces = [(k, k + 1, n + k + 1, n + k) for k in range(n - 1)]
    o = C.obj(name, lo + hi, faces, mat, [w] * (2 * n), smooth=50)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = thick; m.offset = 0
    bpy.ops.object.modifier_apply(modifier='s')
    b = o.modifiers.new('b', 'BEVEL'); b.width = thick * 0.35; b.segments = 2
    bpy.ops.object.modifier_apply(modifier='b')
    return o

def armor(body, lames=4):
    for i in range(lames):
        z = 1.09 + i * 0.052
        w = {'DEF-spine.002': 1} if z > 1.17 else {'DEF-spine.001': 0.5, 'DEF-spine.002': 0.5}
        band('do', hull(body, z, 0.040), hull(body, z + 0.058, 0.035), 'lacquer', w)
        band('lace', hull(body, z + 0.003, 0.0425), hull(body, z + 0.009, 0.042), 'lace', w, 0.003)
    # kusazuri: curved hanging plates around the hips
    for th in (-62, -22, 22, 62, 118, 180, 242):
        side = 'L' if math.sin(math.radians(th)) > 0 else 'R'
        for j in range(3):
            def arc(z, s):
                return [Vec((math.sin(math.radians(a)) * 0.222 * s, -0.02 - math.cos(math.radians(a)) * 0.188 * s, z))
                        for a in (th - 17 + 34 * k / 6 for k in range(7))]
            top, s = 0.995 - j * 0.064, 1.0 + j * 0.07
            w = {'DEF-hips': 1} if j == 0 else blend('DEF-hips', 'DEF-thigh.' + side, 0.35 * j)
            strip('tasset', arc(top - 0.072, s + 0.05), arc(top, s), 'lacquer', w, 0.008)
            strip('tassetlace', arc(top - 0.066, s + 0.072), arc(top - 0.058, s + 0.069), 'lace', w, 0.003)

def arm_arc(s, x, r, spread):
    return [Vec((s * x, 0.035 + math.sin(math.radians(a)) * r, 1.452 + math.cos(math.radians(a)) * r))
            for a in (-spread + 2 * spread * k / 8 for k in range(9))]

def sode(sides=(1, -1), n=5):
    for s in sides:
        w = {'DEF-upper_arm.' + ('L' if s > 0 else 'R'): 1}
        for i in range(n):
            x, r = 0.18 + 0.042 * i, 0.098 + 0.003 * i
            strip('sode', arm_arc(s, x, r, 68), arm_arc(s, x + 0.052, r + 0.009, 68), 'lacquer', w, 0.007)
            strip('sodelace', arm_arc(s, x + 0.041, r + 0.0125, 68), arm_arc(s, x + 0.049, r + 0.0135, 68), 'lace', w, 0.003)

def kote():
    """Splints on the forearm guards."""
    for s, side in ((1, 'L'), (-1, 'R')):
        w = {'DEF-forearm.' + side: 1}
        for a in (-42, 0, 42):
            def line(x, r, d):
                t = math.radians(a + d)
                return Vec((s * x, 0.042 + math.sin(t) * r, 1.45 + math.cos(t) * r))
            for d0, d1 in ((-13, 0), (0, 13)):
                strip('kote', [line(0.49 + 0.05 * k, 0.050 - 0.004 * k, d0) for k in range(5)],
                      [line(0.49 + 0.05 * k, 0.050 - 0.004 * k, d1) for k in range(5)], 'lacquer', w, 0.004)

def face(body):
    me = body.data
    me.materials.clear()
    for m in ('skin', 'lip', 'brow', 'stubble'): me.materials.append(C.MATS[m])
    for p in me.polygons:
        c, k = p.center, 0
        ax = abs(c.x)
        if c.y < -0.105 and 0.012 < ax < 0.062 and abs(c.z - (1.691 - (ax - 0.035)**2 * 7)) < 0.0055: k = 2
        elif c.y < -0.132 and ax < 0.024 and 1.598 < c.z < 1.615 - ax * 0.2: k = 1
        elif c.y < -0.085 and 1.562 < c.z < 1.632 and ax < 0.06 and not (ax < 0.028 and 1.59 < c.z < 1.624): k = 3
        p.material_index = k

STRANDS = []

def fringe(scalp, body):
    """Short hairs over the shell's edge, so the hairline is not a cut line."""
    bm = bmesh.new(); bm.from_mesh(scalp.data)
    edges = [(e.verts[0].co.copy(), e.verts[1].co.copy()) for e in bm.edges if e.is_boundary]
    bm.free()
    R = random.Random(21)
    roots = [a.lerp(b, R.random()) for a, b in R.choices(edges, weights=[(a - b).length for a, b in edges], k=520)]
    skin = BVHTree.FromPolygons([v.co.copy() for v in body.data.vertices], [list(p.vertices) for p in body.data.polygons])
    # at the forehead the hair is pulled back, so the loose ends lie upward and back
    front = [p - Vec((0, 0, .007)) for p in roots if p.y < -.06]
    for name, pts, d, step, sd in (('front', front, Vec((0, .5, 1)), .0042, 31),
                                   ('rest', [p for p in roots if p.y >= -.06], Vec((0, .25, -1)), .0045, 32)):
        STRANDS.append(garment.strands('strand_hair_edge_' + name, skin, pts, lambda p, d=d: d, C.MATS['strand_hair'],
                                       'DEF-head', segments=4, step=step, width=.0013, lift=.0022, seed=sd))

def comb(scalp, knot):
    """Loose strands over the scalp shell: swept up into the topknot, or falling back and down."""
    surface = BVHTree.FromPolygons([v.co.copy() for v in scalp.data.vertices], [list(p.vertices) for p in scalp.data.polygons])
    tie = Vec((0, .075, 1.79))
    def flow(p):
        if knot: return (tie - p).normalized() + Vec((0, .35, .1))
        return Vec((p.x * 2.0, .8, -.55))
    for i, (mat, count) in enumerate((('strand_hair', 650), ('sheen_hair', 220))):
        roots = garment.surface_points(scalp, count, seed=7 + i)
        STRANDS.append(garment.strands(mat, surface, roots, flow, C.MATS[mat], 'DEF-head', seed=11 + i, width=.004))
    # a few loose locks at the temples and nape
    R = random.Random(5)
    locks = garment.surface_points(scalp, 60, seed=3, keep=lambda c: abs(c.x) > .062 and c.y < .01)
    def down(p): return Vec((0, .12, -1))
    STRANDS.append(garment.strands('strand_hair_locks', surface, locks, down, C.MATS['strand_hair'], 'DEF-head',
                                   segments=6, step=.016, width=.0022, lift=.006, seed=2))

def hair(body, knot=True, band=None):
    def keep(c):
        if c.z < 1.625 or abs(c.x) > 0.11: return False
        ear = ((c.y + 0.036) / 0.028) ** 2 + ((c.z - 1.652) / 0.042) ** 2 < 1
        if ear and abs(c.x) > 0.066: return False                     # never wrap the ears
        if c.y < -0.075: return c.z > 1.772 - max(0.0, abs(c.x) - 0.048) * 1.9  # high forehead hairline, squared temples
        if c.y < -0.052: return c.z > 1.70 or (c.z > 1.66 and abs(c.x) > 0.068)   # sideburn
        if c.y < -0.008: return c.z > 1.688
        return c.z > 1.695 - min(1.0, (c.y + 0.008) / 0.03) * 0.07     # down behind the ear to the nape
    scalp = shell(body, 'hair', keep, 0.005, 'hair', 0.002)
    comb(scalp, knot)
    fringe(scalp, body)
    if knot:
        path = [(0, .026, 1.768), (0, .058, 1.786), (0, .084, 1.788), (0, .106, 1.762), (0, .112, 1.714)]  # a tied tail
        for i, (mat, count) in enumerate((('strand_hair', 420), ('sheen_hair', 90))):
            STRANDS.append(garment.bundle('strand_knot_' + mat, path, (.020, .013, .018, .019, .012), count, C.MATS[mat],
                                          'DEF-head', seed=42 + i))
        for i in range(2):  # two turns of cord round the tail
            a = Vec((0, .0535 + i * .006, 1.7825 + i * .003))
            brod('knottie', a, a + Vec((0, .0042, .0028)), 0.0155, 'obi', 'DEF-head', n=20)
    if band:
        rings = [(Vec((0, -.028 , z)), Vec((.093, 0, 0)), Vec((0, -.117, 0)), {'DEF-head': 1}) for z in (1.727, 1.75)]
        sweep('band', rings, band, n=40, thick=0.005)

def kasa():
    rings = [(Vec((0, -.03, z)), Vec((r, 0, 0)), Vec((0, -r, 0)), {'DEF-head': 1})
             for z, r in ((1.732, .275), (1.765, .225), (1.80, .165), (1.828, .10), (1.842, .012))]
    sweep('kasa', rings, 'straw', n=48, pleats=48, depth=0.008, thick=0.007)

def trim_body(body):
    """Drop the skin that clothes always cover."""
    def hidden(c):
        ax = abs(c.x)
        if c.z > 1.52 or ax > 0.70: return False
        if ax < 0.11 and c.y < -0.05 and c.z > 1.24: return False
        return True
    bm = bmesh.new(); bm.from_mesh(body.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if hidden(f.calc_center_median())], context='FACES')
    bm.to_mesh(body.data); bm.free()
