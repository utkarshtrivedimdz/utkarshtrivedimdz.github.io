"""Export one finished cast character (face built by the trailer kit) as a web GLB with motion clips.
blender -b --factory-startup -P export_char.py -- <CODE> <out.glb> <clip,clip,...> [expression] [tex]"""
import glob, os, sys
import bpy

KIT = "/Volumes/GeofastStorage/GitHub/geofast-marketing/tools/trailer/comeback"
CAST = "/Volumes/GeofastStorage/Geofast/trailer/comeback/cast"
sys.path.insert(0, KIT)
a = sys.argv[sys.argv.index("--") + 1:]
code, out, names = a[0], a[1], a[2].split(",")
mood = a[3] if len(a) > 3 else "neutral"
TEX = int(a[4]) if len(a) > 4 else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
import tripo_cast as tk, tripo_char as tc, tripo_villain as tv, clips  # noqa: E402

# web diet: a toy stands about 150 px tall on the shelf, so eyeballs need far fewer polygons than the film's
SEGS = int(os.environ.get("WEB_SEGS", "14")); KEEP = float(os.environ.get("WEB_KEEP", "0.5")); JPEG = int(os.environ.get("WEB_JPEG", "72"))
FINGERS = os.environ.get("WEB_FINGERS", "0") == "1"       # finger motion only where a clip needs it (a thumbs-up)
_sphere = tc._sphere
tc._sphere = lambda name, mat, segs=32: _sphere(name, mat, min(segs, SEGS))

fbx = lambda d: sorted(glob.glob(os.path.join(CAST, "tripo_export", d, "*.fbx")))[0]
sc = bpy.context.scene
if code == "RK":
    c = tc.load_rookie(fbx("rookie_v3"), fbx("rookie_v3_helmet"), os.path.join(CAST, "rookie_v3", "flag_nepal_decal.png"))
    tc.express(c["face"], tc.EXPR[mood])
elif code == "VL":
    c = tv.load_villain(fbx("champion_v3"))
    tv.glow(c, tv.GLOW["idle"])
else:
    c = tk.load_cast(code, tk.find_fbx(os.path.join(CAST, "tripo_export", "cast_v3"), code))
    tc.express(c["face"], tc.EXPR[mood], asym=.15)
arm, body = c["arm"], c["body"]
bpy.context.view_layer.update()

# ---- bake the body's colour (texture x tints x paint) into one image the web can read
sc.render.engine = "CYCLES"; sc.cycles.samples = 4; sc.cycles.device = "CPU"
img = bpy.data.images.new("bake_" + code, 2048, 2048, alpha=False)
nodes = []
for m in body.data.materials:
    if not m or not m.use_nodes:
        continue
    n = m.node_tree.nodes.new("ShaderNodeTexImage"); n.image = img
    m.node_tree.nodes.active = n; n.select = True
    nodes.append((m, n))
for o in bpy.data.objects:
    o.select_set(False)
body.select_set(True); bpy.context.view_layer.objects.active = body
sc.render.bake.margin = 16
bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"}, use_clear=True)
img.scale(TEX, TEX)
jpg = out.replace(".glb", "_bake.jpg")
img.filepath_raw = jpg; img.file_format = "JPEG"; img.save(quality=JPEG)
img.source = "FILE"; img.filepath = jpg; img.reload()      # the exporter then copies this JPEG as it is
for m, n in nodes:
    bs = m.node_tree.nodes.get("Principled BSDF")
    if bs:
        for l in list(bs.inputs["Base Color"].links):
            m.node_tree.links.remove(l)
        m.node_tree.links.new(n.outputs["Color"], bs.inputs["Base Color"])
        for old in [x for x in m.node_tree.nodes if x.type == "TEX_IMAGE" and x.image is not img]:
            m.node_tree.nodes.remove(old)          # Tripo's 4K maps are in the bake now; do not ship them
        for k in ("Subsurface Weight", "Sheen Weight"):
            if k in bs.inputs:
                bs.inputs[k].default_value = 0
# shape keys that only served the expression: freeze them into the mesh so the file carries no morph data
if body.data.shape_keys:
    body.shape_key_add(name="__mix", from_mix=True)
    for k in list(body.data.shape_keys.key_blocks):
        if k.name != "__mix":
            body.shape_key_remove(k)
    body.shape_key_remove(body.data.shape_keys.key_blocks[0])

# thin the body mesh; skin weights and the texture layout survive
if KEEP < 1:
    bpy.context.view_layer.objects.active = body
    md = body.modifiers.new("diet", "DECIMATE"); md.ratio = KEEP
    while body.modifiers[0] != md:
        bpy.ops.object.modifier_move_up(modifier=md.name)
    bpy.ops.object.modifier_apply(modifier=md.name)

# ---- motion clips -> one action each, parked on NLA tracks
sc.render.fps = 30
arm.animation_data_create()
ccode = {"RK": "RK", "VL": "VL"}.get(code, code)
for pb in arm.pose.bones:
    pb.rotation_mode = "QUATERNION"
for name in names:
    clip = clips.Clip(ccode, name)
    act = bpy.data.actions.new(name)
    arm.animation_data.action = act
    nfr = int(round(clip.seconds * 30))
    for f in range(0, nfr + 1, 2):
        clip.apply(arm, f / 30.0, loop=False)
        for pb in arm.pose.bones:
            if FINGERS or not any(k in pb.name for k in ("Thumb", "Index", "Middle", "Ring", "Pinky")):
                pb.keyframe_insert("rotation_quaternion", frame=f)
        arm.pose.bones[clips.HIPS].keyframe_insert("location", frame=f)
    slot = arm.animation_data.action_slot
    arm.animation_data.action = None
    tr = arm.animation_data.nla_tracks.new(); tr.name = name
    st = tr.strips.new(name, 0, act)
    try:
        st.action_slot = slot
    except Exception as e:
        print("slot", e)
    tr.mute = False
    print("CLIP", code, name, nfr, "fitted" if clip.fitted else "stock")
for pb in arm.pose.bones:
    pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)

for o in list(bpy.data.objects):
    if o.type in ("LIGHT", "CAMERA") or (o.type == "EMPTY" and not o.children):
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_image_format="AUTO",
                          export_animations=True, export_animation_mode="NLA_TRACKS", export_frame_step=2,
                          export_force_sampling=True, export_optimize_animation_size=True,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=10,
                          export_draco_position_quantization=12, export_draco_normal_quantization=8, export_draco_texcoord_quantization=11,
                          export_optimize_animation_keep_anim_armature=False,
                          export_skins=True, export_morph=False, export_apply=False, export_yup=True)
tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
print("DONE", code, os.path.getsize(out), "bytes", tris, "tris", [o.name for o in bpy.data.objects if o.type == "MESH"][:40])
