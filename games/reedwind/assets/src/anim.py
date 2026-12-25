"""Rename the UAL bones to Kiln's names, keep the clips the game needs, export a skinned GLB."""
import bpy

CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Roll', 'Sword_Idle', 'Sword_Attack', 'Hit_Chest', 'Death01']
BASE = {'upper_arm': 'upperArm', 'forearm': 'foreArm', 'f_index': 'index', 'f_middle': 'middle', 'f_pinky': 'pinky', 'f_ring': 'ring'}

def new_name(n):
    if not n.startswith('DEF-'): return n
    parts = n[4:].split('.')
    side = parts.pop() if parts[-1] in ('L', 'R') else ''
    base = BASE.get(parts[0], parts[0])
    num = str(int(parts[1])) if len(parts) > 1 else ''
    if base == 'spine': base, num = {'1': 'spine', '2': 'spine2', '3': 'chest'}[num], ''
    return base + num + side

def curves(action):
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                yield bag

def export(path, rig, meshes, K):
    for m in meshes:
        m.parent = rig
        m.modifiers.new('a', 'ARMATURE').object = rig
    names = {b.name: new_name(b.name) for b in rig.data.bones}
    rig.animation_data_clear()
    for old, new in names.items():
        rig.data.bones[old].name = new
    for m in meshes:
        for old, new in names.items():
            g = m.vertex_groups.get(old)
            if g: g.name = new
    actions = {a.name.split('|')[-1]: a for a in bpy.data.actions}
    missing = [c for c in CLIPS if c not in actions]
    assert not missing, (missing, sorted(actions))
    ad = rig.animation_data_create()
    for clip in CLIPS:
        a = actions[clip]
        for bag in curves(a):
            for fc in list(bag.fcurves):
                p = fc.data_path
                for old, new in names.items():
                    p = p.replace('["%s"]' % old, '["%s"]' % new)
                bone = p.split('"')[1] if '"' in p else ''
                if p.endswith('location') and bone not in ('root', 'hips'):
                    bag.fcurves.remove(fc); continue
                if p.endswith('scale'):
                    bag.fcurves.remove(fc); continue
                fc.data_path = p
                if p.endswith('location') and bone == 'hips':
                    for k in fc.keyframe_points:
                        k.co.y *= K; k.handle_left.y *= K; k.handle_right.y *= K
        a.name = clip
        track = ad.nla_tracks.new(); track.name = clip
        strip = track.strips.new(clip, int(a.frame_range[0]), a)
        if a.slots: strip.action_slot = a.slots[0]
    for pb in rig.pose.bones:
        pb.matrix_basis.identity()
    bpy.ops.object.select_all(action='DESELECT')
    for o in [rig] + meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False,
        export_animations=True, export_animation_mode='NLA_TRACKS', export_yup=True,
        export_image_format='JPEG', export_image_quality=85)
