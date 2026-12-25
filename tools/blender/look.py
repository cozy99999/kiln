# Render an exported GLB from several angles: judge what the game will load, not the scene that built it.
# blender -b -P tools/blender/look.py -- model.glb outprefix [distance] [target height]
import bpy, sys, math
from mathutils import Vector

glb, out, *rest = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
pts = [o.matrix_world @ Vector(c) for o in bpy.context.scene.objects if o.type == 'MESH' for c in o.bound_box]
lo, hi = [min(p[i] for p in pts) for i in range(3)], [max(p[i] for p in pts) for i in range(3)]
size = max(hi[i] - lo[i] for i in range(3))
target = Vector([(lo[i] + hi[i]) / 2 for i in range(3)])
if len(rest) > 1: target.z = float(rest[1])
dist = float(rest[0]) if rest else size * 2.7
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24
sc.render.resolution_x, sc.render.resolution_y = 600, 900
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs['Color'].default_value = (0.55, 0.57, 0.6, 1)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun)
sun.data.energy = 4; sun.rotation_euler = (math.radians(50), 0, math.radians(30))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 85
for i, yaw in enumerate((0, 35, 180, 270)):
    a = math.radians(yaw)    # 0 = from the front (the model faces -y here)
    cam.location = target + Vector((math.sin(a) * dist, -math.cos(a) * dist, dist * 0.08))
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = out + str(i) + '.png'
    bpy.ops.render.render(write_still=True)
