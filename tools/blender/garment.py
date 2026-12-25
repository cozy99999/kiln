# Making built-up costumes read as cloth and hair: creases, hidden-layer tucking, hair strands.
# Everything works on objects in one Blender space (identity or applied transforms).
import bpy, bmesh, math, random
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

def fold(obj, amp, freq, max_edge=0.022, seed=0.0):
    """Subdivide, then crease. freq=(fx, fy, fz): a high fz gives horizontal creases, high fx/fy vertical ones.
    The offset depends on position only, so both faces of a solidified cloth move together."""
    bm = bmesh.new(); bm.from_mesh(obj.data)
    for _ in range(3):
        long = [e for e in bm.edges if e.calc_length() > max_edge]
        if not long: break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    off = Vector((seed, seed * 1.7, seed * 2.3))
    for v in bm.verts:
        q = Vector((v.co.x * freq[0], v.co.y * freq[1], v.co.z * freq[2])) + off
        d = noise.noise_vector(q) + noise.noise_vector(q * 2.3) * 0.35
        d.z *= 0.3
        v.co += d * amp
    bm.normal_update()
    bm.to_mesh(obj.data); bm.free()

def _bvh(objs):
    verts, polys = [], []
    for o in objs:
        n = len(verts)
        verts += [o.matrix_world @ v.co for v in o.data.vertices]
        polys += [[n + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(verts, polys)

def tuck(layers, gap=0.008, reach=0.09, back=0.035, max_push=0.06, body=None):
    """layers: lists of objects, innermost first. Pushes each layer under everything worn over it,
    so inner cloth never pokes through (which looks like blotchy lighting in the game)."""
    for i, inner in enumerate(layers):
        outer = [o for l in layers[i + 1:] for o in l]
        if not inner or not outer: continue
        tree = _bvh(outer)
        skin = _bvh([body]) if body else None
        for o in inner:
            me = o.data
            normals = [v.normal.copy() for v in me.vertices]
            moved = 0
            for v, n in zip(me.vertices, normals):
                own = n
                if skin:
                    # "outward" means away from the body: a thick garment's own normals point both ways
                    near = skin.find_nearest(o.matrix_world @ v.co)[1]
                    if near: n = near
                # a solidified garment has two walls: the inner one stops short of the outer,
                # otherwise both clamp to one surface and z-fight as jagged patches
                g = gap + (0.006 if own.dot(n) < 0 else 0)
                start = v.co - n * back
                # the outermost wall of a thick outer layer must not count: take the first hit facing our way
                t = 0.0
                while t < reach:
                    hit, hn, _i, dist = tree.ray_cast(start + n * t, n, reach - t)
                    if hit is None: break
                    d = (hit - v.co).dot(n)
                    if abs(hn.dot(n)) > 0.35 and d - g > -max_push:
                        if d - g < 0: v.co += n * (d - g); moved += 1
                        break
                    t += dist + 1e-4
            me.update()

def strands(name, surface, roots, flow, mat, head_weights, segments=7, step=0.022, width=0.0045, lift=0.004, seed=1):
    """Flat hair ribbons that hug `surface` (a BVHTree of the head). roots: points on the head;
    flow(p) -> direction the hair is combed at p; head_weights: vertex group name."""
    R = random.Random(seed)
    verts, faces = [], []
    for root in roots:
        p = root.copy()
        height = lift * R.uniform(0.6, 2.2)
        w = width * R.uniform(0.6, 1.3)
        wobble = Vector((R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-1, 1))) * 0.18
        base = len(verts)
        n_seg = max(3, int(segments * R.uniform(0.7, 1.3)))
        for k in range(n_seg + 1):
            hit, n, _i, _d = surface.find_nearest(p)
            d = (flow(p) + wobble)
            d = (d - n * d.dot(n)).normalized()
            side = d.cross(n).normalized() * w * 0.5 * (1.0 - 0.8 * k / n_seg)
            c = hit + n * height * (0.4 + 0.6 * min(1.0, k / 2))
            verts += [c - side, c + side]
            p = c + d * step
        for k in range(n_seg):
            a = base + 2 * k
            faces.append((a, a + 1, a + 3, a + 2))
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.vertex_groups.new(name=head_weights).add(range(len(verts)), 1.0, 'REPLACE')
    me.shade_smooth()
    return o

def bundle(name, path, radii, count, mat, head_weights, width=0.0028, fan=0.004, seed=1):
    """A tied bundle of hair (topknot, ponytail, tassel) as ribbons along a smooth path through `path`,
    `radii` thick at each path point. Tips stop at different lengths and fan out. No tube underneath is
    needed, and nothing turns into a square stick under decimation."""
    R = random.Random(seed)
    pts = [Vector(p) for p in path]
    def at(t):  # Catmull-Rom
        s = min(t, 0.9999) * (len(pts) - 1); i = int(s); u = s - i
        a, b, c, d = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        pos = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u)
        return pos, radii[i] * (1 - u) + radii[i + 1] * u
    verts, faces = [], []
    for _ in range(count):
        q, depth = R.random() * math.tau, R.random() ** 0.4
        end, start, w = R.uniform(0.72, 1.0), R.uniform(0.0, 0.08), width * R.uniform(0.6, 1.3)
        base, n = len(verts), 12
        for k in range(n + 1):
            t = start + (end - start) * k / n
            c, r = at(t)
            d = (at(min(t + 0.03, 1))[0] - at(max(t - 0.03, 0))[0]).normalized()
            e1 = d.cross(Vector((1, 0, 0))).normalized(); e2 = d.cross(e1)
            radial = e1 * math.cos(q) + e2 * math.sin(q)
            p = c + radial * (r * depth + fan * max(0.0, t - 0.7) / 0.3 * depth)
            side = d.cross(radial).normalized() * w * 0.5 * (1.0 - 0.85 * k / n)
            verts += [p - side, p + side]
        for k in range(n):
            a = base + 2 * k
            faces.append((a, a + 1, a + 3, a + 2))
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.vertex_groups.new(name=head_weights).add(range(len(verts)), 1.0, 'REPLACE')
    me.shade_smooth()
    return o

def surface_points(obj, count, seed=1, keep=None):
    """Area-weighted random points on a mesh's faces."""
    R = random.Random(seed)
    polys = [p for p in obj.data.polygons if keep is None or keep(p.center)]
    out = []
    for p in R.choices(polys, weights=[p.area for p in polys], k=count):
        vs = [obj.data.vertices[i].co for i in p.vertices]
        a, b = R.sample(range(len(vs)), 2)
        out.append(p.center.lerp(vs[a].lerp(vs[b], R.random()), R.random()))
    return out
