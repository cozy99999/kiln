# Kiln Blender kit: turn a model made of flat named materials into a textured one.
# Library texture sets + edge wear + grime are baked into one atlas (colour, roughness/metal, normal).
#   import kit; kit.texturize(obj, {'plate': dict(set='paint', tile=0.6, wear=0.8, dirt=0.6)}, size=2048)
# obj needs metre-scale UVs named 'UVMap' (the box UVs of a finish() helper). Spec keys:
#   set: folder in assets/library; tile: metres per repeat; wear: 0..1 bare edges; dirt: 0..1 grime;
#   bump: normal strength; contrast: how much of the photo's variation to keep; rough/metal: overrides;
#   color: '#hex' (default: the material's base colour); hue: 0..1 how much of the photo's own colour to keep.
import bpy, os, json, math
import numpy as np

LIB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'library')

def _lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

_cache = {}
def _image(name, kind):
    path = os.path.join(LIB, name, kind + '.jpg')
    if not os.path.exists(path): return None
    hit = _cache.get(path)
    if hit:
        try: hit[0].size                      # a factory reset between models frees the image
        except ReferenceError: hit = None
    if not hit:
        img = bpy.data.images.load(path)
        img.colorspace_settings.name = 'sRGB' if kind == 'color' else 'Non-Color'
        px = np.empty(img.size[0] * img.size[1] * 4, np.float32); img.pixels.foreach_get(px)
        rgb = px.reshape(-1, 4)[:, :3]
        _cache[path] = (img, (_lin(rgb) if kind == 'color' else rgb).mean(axis=0))
    return _cache[path]

def _hex(s):
    return [float(_lin(np.float32(int(s[i:i + 2], 16) / 255))) for i in (1, 3, 5)]

class _G:
    """Small node-graph builder."""
    def __init__(self, tree): self.t = tree
    def node(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items(): setattr(n, k, v)
        return n
    def put(self, socket, v):
        if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, socket)
        else: socket.default_value = v
    def math(self, op, a, b=0.0, clamp=False):
        n = self.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.put(n.inputs[0], a); self.put(n.inputs[1], b)
        return n.outputs[0]
    def vec(self, op, a, b):
        n = self.node('ShaderNodeVectorMath', operation=op)
        self.put(n.inputs[0], a); self.put(n.inputs[1], b)
        return n.outputs['Value' if op in ('DOT_PRODUCT', 'LENGTH') else 'Vector']
    def mix(self, f, a, b):
        return self.vec('ADD', a, self.vec('MULTIPLY', self.vec('SUBTRACT', b, a), self.xyz(f, f, f)))
    def xyz(self, x, y, z):
        n = self.node('ShaderNodeCombineXYZ')
        for i, v in enumerate((x, y, z)): self.put(n.inputs[i], v)
        return n.outputs[0]
    def noise(self, pos, scale, lo, hi):
        n = self.node('ShaderNodeTexNoise')
        self.put(n.inputs['Vector'], pos); n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = 8; n.inputs['Roughness'].default_value = 0.65
        return self.ramp(n.outputs['Fac'], lo, hi)
    def ramp(self, v, lo, hi):
        return self.math('DIVIDE', self.math('SUBTRACT', v, lo), hi - lo, clamp=True)
    def tex(self, img, vector):
        n = self.node('ShaderNodeTexImage', image=img)
        self.t.links.new(vector, n.inputs['Vector'])
        return n.outputs['Color']

def _graph(mat, spec):
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    base = _hex(spec['color']) if spec.get('color') else list(bsdf.inputs['Base Color'].default_value)[:3]
    rough0 = spec.get('rough', bsdf.inputs['Roughness'].default_value)
    metal0 = spec.get('metal', bsdf.inputs['Metallic'].default_value)
    mat.node_tree.nodes.clear()
    g = _G(mat.node_tree)
    geo = g.node('ShaderNodeNewGeometry')
    pos = geo.outputs['Position']
    uv = g.node('ShaderNodeUVMap', uv_map='UVMap').outputs['UV']
    st = g.vec('MULTIPLY', uv, (1 / spec.get('tile', 0.5),) * 3)
    name = spec.get('set', 'metal')
    colour = _image(name, 'color')
    if not colour: raise RuntimeError('no texture set "%s" in assets/library (node tools/kiln.mjs textures)' % name)

    # photo variation around the wanted colour, so the average stays what the design asked for
    img, mean = colour
    ratio = g.vec('DIVIDE', g.tex(img, st), tuple(float(max(m, 0.01)) for m in mean))
    # keep mostly the photo's light and dark: its own hues (rust, old paint) would override the design colour
    lum = g.vec('DOT_PRODUCT', ratio, (0.2126, 0.7152, 0.0722))
    ratio = g.mix(spec.get('hue', 0.2), g.xyz(lum, lum, lum), ratio)
    ratio = g.mix(spec.get('contrast', 0.8), (1.0, 1.0, 1.0), ratio)
    col = g.vec('MULTIPLY', ratio, tuple(base))
    # broad patchiness: no surface is one tone. Turn it down for gloss (chitin, paint), where it reads as mottling
    patch = spec.get('patch', 1.0)
    col = g.vec('MULTIPLY', col, g.mix(g.noise(pos, 5.0, 0.3, 0.7), (1 - 0.25 * patch,) * 3, (1 + 0.2 * patch,) * 3))

    r = _image(name, 'rough')
    if r:
        sample = g.node('ShaderNodeSeparateXYZ'); g.put(sample.inputs[0], g.tex(r[0], st))
        rough = g.math('ADD', rough0, g.math('SUBTRACT', sample.outputs[0], float(r[1][0])), clamp=True)
    else: rough = rough0
    metal = metal0

    wear = spec.get('wear', 0.0)
    if wear:
        # edges: where a rounded-off normal differs from the true one
        bevel = g.node('ShaderNodeBevel', samples=8); bevel.inputs['Radius'].default_value = spec.get('edge', 0.012)
        edge = g.ramp(g.math('SUBTRACT', 1.0, g.vec('DOT_PRODUCT', bevel.outputs[0], geo.outputs['Normal'])), 0.015, 0.12)
        chips = g.noise(pos, 38.0, 0.44, 0.56)
        scratches = g.noise(g.vec('MULTIPLY', pos, (1.0, 1.0, 14.0)), 16.0, 0.66, 0.72)
        bare = g.math('MULTIPLY', g.math('ADD', g.math('MULTIPLY', edge, chips), g.math('MULTIPLY', scratches, 0.35), clamp=True), wear, clamp=True)
        col = g.mix(bare, col, tuple(_hex(spec.get('under', '#8d8a82'))))
        rough = g.math('ADD', rough, g.math('MULTIPLY', bare, g.math('SUBTRACT', 0.34, rough)))
        metal = g.math('ADD', metal, g.math('MULTIPLY', bare, g.math('SUBTRACT', spec.get('underMetal', 0.8), metal)))

    dirt = spec.get('dirt', 0.0)
    if dirt:
        ao = g.node('ShaderNodeAmbientOcclusion', samples=12); ao.inputs['Distance'].default_value = 0.07
        crease = g.ramp(g.math('SUBTRACT', 1.0, ao.outputs['AO']), 0.08, 0.6)
        sep = g.node('ShaderNodeSeparateXYZ'); g.put(sep.inputs[0], pos)
        low = g.math('SUBTRACT', 1.0, g.ramp(sep.outputs[2], 0.05, spec.get('dirtHeight', 0.9)))
        amount = g.math('ADD', crease, g.math('MULTIPLY', low, 0.8), clamp=True)
        amount = g.math('MULTIPLY', amount, g.noise(pos, 9.0, 0.3, 0.68))
        amount = g.math('ADD', amount, g.math('MULTIPLY', g.noise(pos, 70.0, 0.62, 0.7), 0.4), clamp=True)
        mud = g.math('MULTIPLY', amount, dirt, clamp=True)
        col = g.mix(mud, col, tuple(_hex(spec.get('mud', '#6a5440'))))
        rough = g.math('ADD', rough, g.math('MULTIPLY', mud, g.math('SUBTRACT', 0.95, rough)))
        metal = g.math('MULTIPLY', metal, g.math('SUBTRACT', 1.0, mud))

    normal = None
    n = _image(name, 'normal')
    if n:
        nm = g.node('ShaderNodeNormalMap', uv_map='UVMap')
        nm.inputs['Strength'].default_value = spec.get('bump', 1.0)
        g.put(nm.inputs['Color'], g.tex(n[0], st))
        normal = nm.outputs['Normal']

    crevice = spec.get('crevice', 0.0)
    if crevice:
        # seams and overlaps go dark, so separate plates read at a distance
        cao = g.node('ShaderNodeAmbientOcclusion', samples=12); cao.inputs['Distance'].default_value = spec.get('creviceSize', 0.06)
        hid = g.ramp(g.math('SUBTRACT', 1.0, cao.outputs['AO']), 0.05, 0.55)
        col = g.mix(g.math('MULTIPLY', hid, crevice, clamp=True), col, (0.006, 0.004, 0.003))

    pits = spec.get('pits', 0.0)
    if pits:
        # living shell (insect cuticle, leather hide): tonal blotches, punctures, grain, uneven gloss
        size = spec.get('pitSize', 0.022)
        blot = g.noise(pos, 0.2 / size, 0.4, 0.6)
        col = g.vec('MULTIPLY', col, g.mix(blot, (0.91, 0.9, 0.89), (1.08, 1.07, 1.05)))
        def punct(scale):
            v = g.node('ShaderNodeTexVoronoi')
            g.put(v.inputs['Vector'], pos); v.inputs['Scale'].default_value = scale
            return g.math('SUBTRACT', 1.0, g.ramp(v.outputs['Distance'], 0.16, 0.34))   # small, separated: wide ones read as leopard spots
        hole = g.math('ADD', punct(1.0 / size), g.math('MULTIPLY', punct(2.7 / size), 0.55), clamp=True)
        hole = g.math('MULTIPLY', hole, g.noise(pos, 0.3 / size, 0.34, 0.56))
        col = g.mix(g.math('MULTIPLY', hole, pits * 0.35, clamp=True), col, g.vec('MULTIPLY', col, (0.3, 0.24, 0.2)))
        grain = g.noise(pos, 0.9 / size, 0.35, 0.65)
        rough = g.math('ADD', rough, g.math('MULTIPLY', g.math('SUBTRACT', blot, 0.5), 0.12 * pits), clamp=True)
        rough = g.math('ADD', rough, g.math('MULTIPLY', hole, 0.15 * pits), clamp=True)
        bump = g.node('ShaderNodeBump')
        bump.inputs['Strength'].default_value = min(pits, 1.0)
        bump.inputs['Distance'].default_value = size * 0.14
        g.put(bump.inputs['Height'], g.math('SUBTRACT', g.math('MULTIPLY', grain, 0.35), hole))
        if normal: g.put(bump.inputs['Normal'], normal)
        normal = bump.outputs['Normal']

    panels = spec.get('panels', 0.0)
    if panels:
        # machined seams: borders of square-ish cells (Chebychev Voronoi), a dark groove with a worn lip
        def cell(feature):
            v = g.node('ShaderNodeTexVoronoi', feature=feature, distance='CHEBYCHEV')
            g.put(v.inputs['Vector'], pos)
            v.inputs['Scale'].default_value = spec.get('panelScale', 8.0)
            v.inputs['Randomness'].default_value = 0.75
            return v.outputs['Distance']
        gap = g.math('SUBTRACT', cell('F2'), cell('F1'))
        groove = g.math('SUBTRACT', 1.0, g.ramp(gap, 0.02, 0.05))
        lip = g.math('MULTIPLY', g.ramp(gap, 0.04, 0.06), g.math('SUBTRACT', 1.0, g.ramp(gap, 0.07, 0.1)))
        col = g.mix(g.math('MULTIPLY', groove, panels, clamp=True), col, (0.008, 0.008, 0.008))
        col = g.mix(g.math('MULTIPLY', lip, panels * 0.35, clamp=True), col, tuple(_hex(spec.get('under', '#8d8a82'))))
        bump = g.node('ShaderNodeBump')
        bump.inputs['Strength'].default_value = panels
        bump.inputs['Distance'].default_value = 0.004
        g.put(bump.inputs['Height'], g.ramp(gap, 0.02, 0.07))
        if normal: g.put(bump.inputs['Normal'], normal)
        normal = bump.outputs['Normal']

    out = g.node('ShaderNodeOutputMaterial')
    emit = g.node('ShaderNodeEmission')
    shade = g.node('ShaderNodeBsdfPrincipled')
    if normal: g.put(shade.inputs['Normal'], normal)
    return g, col, g.xyz(1.0, rough, metal), emit, shade, out

def sculpt(parts, voxel, amp, freq, tris, soft=(), gloss=()):
    """Turn loose primitive parts into an organic high/low pair.

    Parts sharing a material and a bone are fused by a voxel remesh, then pushed into plates,
    pits and grain (wrinkles for materials named in soft; materials named in gloss stay smooth,
    with only fine punctures and a few growth lines, like beetle shell or painted armour). Returns (high, low) object lists,
    the low ones decimated to about `tris` triangles in all. Parts with o['raw'] set (thorns,
    teeth, eyes) are too thin to remesh and go into both lists unchanged.
    """
    from mathutils import noise, Vector

    def only(o):
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
        bpy.context.view_layer.objects.active = o

    def apply(o, kind, **kw):
        only(o)
        m = o.modifiers.new('m', kind)
        for k, v in kw.items(): setattr(m, k, v)
        bpy.ops.object.modifier_apply(modifier=m.name)

    def copy(o):
        c = o.copy(); c.data = o.data.copy()
        bpy.context.scene.collection.objects.link(c)
        return c

    groups, raws = {}, []
    for o in parts:
        if o.get('raw'): raws.append(o); continue
        groups.setdefault((o.data.materials[0].name, o.vertex_groups[0].name), []).append(o)
    high = []
    for (mat, bone), objs in groups.items():
        only(objs[0])
        for o in objs: o.select_set(True)
        if len(objs) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        apply(o, 'REMESH', mode='VOXEL', voxel_size=voxel)
        me = o.data
        normals = [v.normal.copy() for v in me.vertices]
        wrinkled = mat in soft
        glossy = mat in gloss
        for v, n in zip(me.vertices, normals):
            p = v.co * freq
            grain = noise.fractal(p * 6.0, 1.0, 2.0, 3)
            if wrinkled:
                h = math.sin(p.y * 9.0 + noise.noise(p * 2.0) * 5.0) * 0.35 + grain * 0.2
            elif glossy:
                pit = max(0.0, 0.3 - noise.voronoi(p * 7.0)[0][0])
                line = max(0.0, math.sin(p.y * 11.0 + noise.noise(p) * 2.0) - 0.9) * 10.0
                h = -pit * 0.5 - line * 0.22 + noise.noise(p * 1.3) * 0.12
            else:
                d = noise.voronoi(p + Vector((noise.noise(p), noise.noise(p + Vector((7, 3, 1))), 0)) * 0.35)[0]
                groove = 1.0 - min((d[1] - d[0]) / 0.22, 1.0)        # seams between plates
                pit = max(0.0, 0.42 - noise.voronoi(p * 3.7)[0][0]) * 2.4
                h = -groove * 0.9 - pit * 0.5 + grain * 0.22
            v.co += n * h * amp
        me.shade_smooth()
        o.vertex_groups.clear()
        o.vertex_groups.new(name=bone).add(range(len(me.vertices)), 1.0, 'REPLACE')
        high.append(o)

    def area(o): return sum(p.area for p in o.data.polygons)
    total = sum(area(o) for o in high)
    budget = max(tris - sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in raws), tris // 2)
    low = []
    for o in high:
        c = copy(o)
        now = sum(len(p.vertices) - 2 for p in c.data.polygons)
        want = max(40, budget * area(o) / total)
        if want < now: apply(c, 'DECIMATE', ratio=want / now)
        c.data.shade_smooth(); c.data.set_sharp_from_angle(angle=math.radians(55))
        low.append(c)
    for o in raws:
        high.append(o); low.append(copy(o))
    return high, low


def _collapsed(obj, islands):
    """Indices of faces in UV islands with (next to) no UV area for their real size."""
    uvs = obj.data.uv_layers.active.data
    stats = []
    for isle in islands:
        uv = real = 0.0
        for i in isle:
            p = obj.data.polygons[i]
            q = [uvs[l].uv for l in p.loop_indices]
            uv += abs(sum(q[k - 1].x * q[k].y - q[k].x * q[k - 1].y for k in range(len(q)))) / 2
            real += p.area
        stats.append((uv / real if real > 1e-12 else 0.0, real, isle))
    # compare with the typical density, weighted by area
    stats.sort(key=lambda s: s[0])
    half, acc, typical = sum(s[1] for s in stats) / 2, 0.0, 0.0
    for d, real, _ in stats:
        acc += real
        if acc >= half: typical = d; break
    return {i for d, real, isle in stats if real > 1e-6 and d < typical * 0.02 for i in isle}


def texturize(obj, specs, size=2048, default=None, source=None, cage=0.02, groups=None):
    """Bake textured materials for every slot of obj and replace them with one atlas material.

    groups ({material name: class}) keeps one slot per class, all sharing the atlas, named
    <obj>_<class>, so the game can give cloth, hair and skin their own close-up grain
    (engine/grain.js). Without it everything becomes <obj>_skin.

    With source (a high-poly mesh carrying the materials), its colour and relief are projected
    onto obj instead: obj only needs to be a low-poly shell of the same shape."""
    me = obj.data
    if groups:  # remember each face's class before the slots are replaced
        slot_names = [m.name for m in me.materials]
        classes = [groups.get(slot_names[p.material_index], 'other') for p in me.polygons]
    bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    atlas = me.uv_layers.new(name='atlas'); me.uv_layers.active = atlas; atlas.active_render = True
    # A bumpy, decimated sculpt breaks into thousands of UV scraps, which wastes the texture and
    # blurs fine detail. Unwrap a heavily smoothed version of the same mesh, then put the shape back.
    kept = [v.co.copy() for v in obj.data.vertices]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.vertices_smooth(factor=0.9, repeat=30)
    bpy.ops.uv.smart_project(angle_limit=math.radians(85), island_margin=0.0)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.seams_from_islands()
    bpy.ops.object.mode_set(mode='OBJECT')
    # Those islands, unwrapped on the real shape: the smoothed layout alone smears steep faces
    # into streaks (on a lumpy shell, most of the surface was stretched more than 2x).
    for v, co in zip(obj.data.vertices, kept): v.co = co
    obj.data.update()
    from bpy_extras import mesh_utils
    # The stretch-minimising solver can blow one awkward island up to a huge or non-finite size, and
    # packing then shrinks everything else to nothing (the model renders flat). So check what came
    # out and fall back to the plain solver.
    for method in ('MINIMUM_STRETCH', 'ANGLE_BASED'):
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.unwrap(method=method, margin=0.0)
        bpy.ops.object.mode_set(mode='OBJECT')
        # The solver can give up on an island and leave it on a single texel ("Unwrap failed to
        # solve"): those faces then take whatever colour sits there. Project them instead.
        bad = _collapsed(obj, mesh_utils.mesh_linked_uv_islands(obj.data))
        if bad:
            print('uv: reprojecting %d faces the solver collapsed' % len(bad))
            for v in obj.data.vertices: v.select = False
            for e in obj.data.edges: e.select = False
            for p in obj.data.polygons: p.select = p.index in bad
            bpy.context.tool_settings.mesh_select_mode = (False, False, True)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0)
            bpy.ops.object.mode_set(mode='OBJECT')
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.average_islands_scale()
        bpy.ops.uv.pack_islands(margin=2 / size)
        bpy.ops.object.mode_set(mode='OBJECT')
        area = 0.0
        uvs = obj.data.uv_layers.active.data
        for p in obj.data.polygons:
            q = [uvs[i].uv for i in p.loop_indices]
            area += abs(sum(q[i - 1].x * q[i].y - q[i].x * q[i - 1].y for i in range(len(q)))) / 2
        print('uv islands', len(mesh_utils.mesh_linked_uv_islands(obj.data)), method, 'atlas used %.2f' % area)
        if area > 0.3: break
    else:
        raise RuntimeError('UV atlas of %s is mostly empty (%.2f used): look for degenerate faces' % (obj.name, area))

    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 12
    sc.render.bake.margin = 8
    sc.render.bake.target = 'IMAGE_TEXTURES'   # a vertex-AO bake leaves this on VERTEX_COLORS: images then stay black

    graphs = []
    for mat in (source or obj).data.materials:
        spec = specs.get(mat.name, default)
        if spec is None: raise RuntimeError('no texture spec for material "%s"' % mat.name)
        graphs.append(_graph(mat, spec))

    extra = {}
    if source is not None:
        to = bpy.data.materials.new(obj.name + '_to'); to.use_nodes = True
        to_image = to.node_tree.nodes.new('ShaderNodeTexImage')
        me.materials.clear(); me.materials.append(to)
        for p in me.polygons: p.material_index = 0
        source.select_set(True)
        extra = dict(use_selected_to_active=True, cage_extrusion=cage, max_ray_distance=cage * 2.5)

    def bake(name, kind, wire, data=True):
        img = bpy.data.images.new(obj.name + '_' + name, size, size, alpha=False)
        img.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        for g, col, orm, emit, shade, out in graphs:
            g.t.links.new(wire(g, col, orm, emit, shade), out.inputs['Surface'])
            if source is None:
                g.t.nodes.active = g.node('ShaderNodeTexImage', image=img)
        if source is not None:
            to_image.image = img; to.node_tree.nodes.active = to_image
        res = bpy.ops.object.bake(type=kind, **extra)
        px = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(px)
        mean = px.reshape(-1, 4)[:, :3].mean(axis=0)
        print('bake', name, res, 'mean', np.round(mean, 3).tolist())
        if mean.max() < 0.005: raise RuntimeError('bake "%s" of %s came out black' % (name, obj.name))
        img.pack()
        return img

    def emitter(pick):
        def wire(g, col, orm, emit, shade):
            g.put(emit.inputs['Color'], col if pick == 'col' else orm)
            return emit.outputs[0]
        return wire

    colour = bake('color', 'EMIT', emitter('col'), data=False)
    orm = bake('orm', 'EMIT', emitter('orm'))
    normal = bake('normal', 'NORMAL', lambda g, col, o, emit, shade: shade.outputs[0])

    done = bpy.data.materials.new(obj.name + '_skin'); done.use_nodes = True
    g = _G(done.node_tree)
    bsdf = done.node_tree.nodes.get('Principled BSDF')
    def sample(img):
        n = g.node('ShaderNodeTexImage', image=img); return n.outputs['Color']
    g.put(bsdf.inputs['Base Color'], sample(colour))
    sep = g.node('ShaderNodeSeparateColor'); g.put(sep.inputs[0], sample(orm))
    g.put(bsdf.inputs['Roughness'], sep.outputs[1]); g.put(bsdf.inputs['Metallic'], sep.outputs[2])
    nm = g.node('ShaderNodeNormalMap'); g.put(nm.inputs['Color'], sample(normal))
    g.put(bsdf.inputs['Normal'], nm.outputs[0])
    me.materials.clear(); me.materials.append(done)
    for p in me.polygons: p.material_index = 0
    if groups:
        order = sorted(set(classes))
        me.materials.clear()
        for c in order:
            m = done.copy(); m.name = obj.name + '_' + c; me.materials.append(m)
        for p, c in zip(me.polygons, classes): p.material_index = order.index(c)
        bpy.data.materials.remove(done)
    me.uv_layers.remove(me.uv_layers['UVMap'])
    print('textured', obj.name, size)
    return obj
