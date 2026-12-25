# Flat ID colour per material, so clothing layers that poke through each other are obvious in a render.
# blender -b -P tools/blender/idrender.py -- <glb> <out_prefix> [action_name_prefix]
# Prints "MAT <name> #hex"; writes <out_prefix>{60,120,180}.png. No action = rest pose.
# An out_prefix containing "TEX" shows the texture colours instead. Camera frames a 2 m figure.
import bpy, sys, math, colorsys
from mathutils import Vector
glb, out, *pose = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
names = sorted(m.name for m in bpy.data.materials)
cols = {}
for i,n in enumerate(names):
    cols[n] = colorsys.hsv_to_rgb((i*0.618)%1, 0.9 if i%2 else 0.55, 1.0 if i%3 else 0.6)
for m in bpy.data.materials:
    m.diffuse_color = (*cols[m.name],1)
    print('MAT', m.name, '#%02x%02x%02x' % tuple(int(c*255) for c in cols[m.name]))
sc = bpy.context.scene
for o in sc.objects:
    if o.type=='ARMATURE':
        o.hide_render=True
        if not pose: o.data.pose_position='REST'
        else:
            print('ACTIONS', [a.name for a in bpy.data.actions])
            act = next(a for a in bpy.data.actions if a.name.lower().startswith(pose[0].lower()))
            ad = o.animation_data or o.animation_data_create()
            for t in ad.nla_tracks: t.mute = True
            ad.action = act
            if act.slots: ad.action_slot = act.slots[0]
            bpy.context.scene.frame_set(int(act.frame_range[0]))
sc.render.engine='BLENDER_WORKBENCH'
sh = sc.display.shading; sh.light='STUDIO'; sh.color_type='TEXTURE' if 'TEX' in out else 'MATERIAL'
sc.view_settings.view_transform='Standard'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam
cam.data.type='ORTHO'; cam.data.ortho_scale=2.0
sc.render.resolution_x, sc.render.resolution_y = 500, 900
for a in (60, 120, 180):
    r=math.radians(a); d=Vector((math.sin(r)*-1, -math.cos(r), 0))
    cam.location = Vector((0,0,0.95)) + d*4
    cam.rotation_euler = (-d).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath = f'{out}{a}.png'; bpy.ops.render.render(write_still=True)
