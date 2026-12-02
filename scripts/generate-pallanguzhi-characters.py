"""Generate the first rigged Pallanguzhi character prototypes with Blender.

Run:
  blender -b --python scripts/generate-pallanguzhi-characters.py

The exported GLBs are browser prototypes with articulated rigs and named
gameplay clips. They are deliberately source-driven so an artist can refine
them in Blender or Unreal Engine without changing the web integration.
"""

import math
import os
import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "characters")
SOURCE = os.path.join(ROOT, "artifacts", "character-source")
os.makedirs(OUT, exist_ok=True)
os.makedirs(SOURCE, exist_ok=True)


def mat(name, color, metallic=0.0, roughness=0.68):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return m


SKIN = mat("Warm brown skin", (0.37, 0.19, 0.105), roughness=0.72)
SKIN_LIGHT = mat("Warm skin highlights", (0.43, 0.235, 0.14), roughness=0.72)
HAIR = mat("Deep natural black hair", (0.025, 0.019, 0.018), roughness=0.84)
GREY_HAIR = mat("Silver grey hair", (0.34, 0.33, 0.30), roughness=0.9)
EYE_WHITE = mat("Eye ivory", (0.8, 0.72, 0.59), roughness=0.35)
EYE_DARK = mat("Dark brown eyes", (0.055, 0.023, 0.012), roughness=0.25)
GOLD = mat("Antique temple gold", (0.68, 0.39, 0.09), metallic=0.72, roughness=0.3)
GOLD_LIGHT = mat("Silk zari gold", (0.83, 0.62, 0.23), metallic=0.5, roughness=0.35)
LIP = mat("Natural warm lip", (0.31, 0.095, 0.065), roughness=0.62)
RED = mat("Deep maroon silk", (0.31, 0.035, 0.055), roughness=0.56)
TEAL = mat("Peacock teal silk", (0.018, 0.22, 0.20), roughness=0.55)
SAFFRON = mat("Saffron cotton", (0.55, 0.20, 0.045), roughness=0.78)
CREAM = mat("Ivory cotton", (0.78, 0.70, 0.53), roughness=0.82)
GREEN = mat("Leaf green silk", (0.10, 0.27, 0.11), roughness=0.58)
WHITE = mat("Warm white veshti", (0.78, 0.75, 0.66), roughness=0.82)
GLASS = mat("Dark bronze spectacle frames", (0.20, 0.12, 0.06), metallic=0.55, roughness=0.25)


def assign(obj, material):
    if material:
        obj.data.materials.append(material)
    return obj


def bake_transform(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)
    for face in getattr(obj.data, "polygons", []):
        face.use_smooth = True
    return obj


def uv(name, pos, scale, material, bone, parts):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=1, location=pos)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    assign(o, material)
    bake_transform(o)
    parts.append((o, bone))
    return o


def tube(name, a, b, radius, material, bone, parts, radius2=None):
    p1, p2 = Vector(a), Vector(b)
    vec = p2 - p1
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=radius, radius2=radius if radius2 is None else radius2,
                                    depth=vec.length, location=(p1 + p2) * 0.5)
    o = bpy.context.object
    o.name = name
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(vec.normalized())
    assign(o, material)
    bake_transform(o)
    parts.append((o, bone))
    uv(name + " joint A", p1, (radius, radius, radius), material, bone, parts)
    uv(name + " joint B", p2, (radius if radius2 is None else radius2,) * 3, material, bone, parts)
    return o


def torus(name, pos, major, minor, material, bone, parts, front=False):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=36, minor_segments=8,
                                     location=pos, rotation=(math.pi / 2, 0, 0) if front else (0, 0, 0))
    o = bpy.context.object
    o.name = name
    assign(o, material)
    bake_transform(o)
    parts.append((o, bone))
    return o


def ribbon(name, points, width, material, bone, parts):
    verts, faces = [], []
    for i, point in enumerate(points):
        p = Vector(point)
        tangent = Vector(points[min(i + 1, len(points) - 1)]) - Vector(points[max(i - 1, 0)])
        side = Vector((tangent.z, 0, -tangent.x)).normalized() * (width * 0.5)
        verts.extend([p - side, p + side])
        if i:
            j = 2 * i
            faces.append((j - 2, j - 1, j + 1, j))
    mesh = bpy.data.meshes.new(name + " surface")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    for face in mesh.polygons:
        face.use_smooth = True
    parts.append((o, bone))
    return o


def skirt(name, material, bone, parts, rx=0.34, ry=0.25, top=0.75, bottom=0.20):
    verts, faces = [], []
    rings, segs = 12, 96
    for r in range(rings + 1):
        f = r / rings
        z = top + (bottom - top) * f
        bulge = f * 0.085
        for i in range(segs):
            a = (i / segs) * math.tau
            pleat = 0.012 * math.cos(a * 16) * (0.25 + f)
            verts.append(((rx + bulge + pleat) * math.cos(a), (ry + bulge + pleat) * math.sin(a), z))
    for r in range(rings):
        for i in range(segs):
            a = r * segs + i
            b = r * segs + (i + 1) % segs
            faces.append((a, b, b + segs, a + segs))
    mesh = bpy.data.meshes.new(name + " pleated mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    for face in mesh.polygons:
        face.use_smooth = True
    parts.append((o, bone))
    # Zari bands emphasize the lower hem and tucked waist fold.
    torus(name + " lower zari", (0, 0, bottom + 0.025), rx + 0.085, 0.012, GOLD_LIGHT, bone, parts)
    torus(name + " waist zari", (0, 0, top - 0.025), rx, 0.009, GOLD_LIGHT, bone, parts)
    return o


def line_curve(name, coords, material, bevel, bone, parts):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = bevel
    curve.bevel_resolution = 3
    spline = curve.splines.new("POLY")
    spline.points.add(len(coords) - 1)
    for pt, co in zip(spline.points, coords):
        pt.co = (*co, 1)
    o = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(o)
    assign(o, material)
    parts.append((o, bone))
    return o


def build_rig(role):
    data = bpy.data.armatures.new(role + " Pallanguzhi rig")
    rig = bpy.data.objects.new(role + " Rig", data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bones = {
        "root": ((0, 0, 0), (0, 0, 0.22), None),
        "pelvis": ((0, 0, 0.60), (0, 0, 0.78), "root"),
        "spine": ((0, 0, 0.72), (0, 0, 1.18), "pelvis"),
        "neck": ((0, 0, 1.16), (0, 0, 1.34), "spine"),
        "head": ((0, 0, 1.31), (0, 0, 1.68), "neck"),
    }
    for s in (-1, 1):
        side = "L" if s < 0 else "R"
        bones[f"upper_arm.{side}"] = ((s * 0.24, 0, 1.13), (s * 0.36, -0.28, 0.89), "spine")
        bones[f"forearm.{side}"] = ((s * 0.36, -0.28, 0.89), (s * 0.37, -0.58, 0.64), f"upper_arm.{side}")
        bones[f"hand.{side}"] = ((s * 0.37, -0.58, 0.64), (s * 0.37, -0.75, 0.60), f"forearm.{side}")
        for finger in ("thumb", "index", "middle", "ring", "little"):
            bones[f"{finger}.{side}"] = ((s * 0.37, -0.70, 0.60), (s * 0.37, -0.78, 0.60), f"hand.{side}")
        bones[f"thigh.{side}"] = ((s * 0.14, 0, 0.63), (s * 0.25, -0.36, 0.32), "pelvis")
        bones[f"shin.{side}"] = ((s * 0.25, -0.36, 0.32), (s * 0.25, -0.18, 0.12), f"thigh.{side}")
    made = {}
    for name, (head, tail, parent) in bones.items():
        b = data.edit_bones.new(name)
        b.head, b.tail = head, tail
        if parent:
            b.parent = made[parent]
        made[name] = b
    bpy.ops.object.mode_set(mode="OBJECT")
    rig.select_set(False)
    return rig


def animate(rig):
    bone_names = [b.name for b in rig.data.bones]
    clips = {
        "Idle_Seated": (90, {"spine": [(1, (0, 0, 0)), (45, (0.008, 0, 0)), (90, (0, 0, 0))],
                               "head": [(1, (0, 0, 0)), (45, (0, 0.012, 0)), (90, (0, 0, 0))]}),
        "WaitOpponent": (90, {"head": [(1, (0, 0, 0)), (30, (0, 0.08, 0)), (60, (0, -0.025, 0)), (90, (0, 0, 0))]}),
        "ReachToPit": (22, {"upper_arm.L": [(1, (0, 0, 0)), (10, (-0.23, 0.0, -0.12)), (22, (0, 0, 0))],
                             "forearm.L": [(1, (0, 0, 0)), (10, (-0.34, 0.08, 0)), (22, (0, 0, 0))]}),
        "PickSeed": (12, {"index.L": [(1, (0, 0, 0)), (6, (0, 0.12, 0)), (12, (0, 0, 0))],
                           "thumb.L": [(1, (0, 0, 0)), (6, (0, -0.15, 0)), (12, (0, 0, 0))]}),
        "SowSeed": (16, {"forearm.L": [(1, (0, 0, 0)), (8, (-0.30, 0.05, 0)), (16, (0, 0, 0))],
                          "hand.L": [(1, (0, 0, 0)), (8, (0.12, 0, 0)), (16, (0, 0, 0))],
                          "index.L": [(1, (0, 0, 0)), (8, (0, 0.10, 0)), (16, (0, 0, 0))]}),
        "ReturnToRest": (20, {"upper_arm.L": [(1, (-0.20, 0, -0.10)), (20, (0, 0, 0))],
                               "forearm.L": [(1, (-0.28, 0, 0)), (20, (0, 0, 0))]}),
        "Win_Seated": (40, {"spine": [(1, (0, 0, 0)), (15, (-0.08, 0, 0)), (40, (0, 0, 0))],
                              "upper_arm.R": [(1, (0, 0, 0)), (15, (-0.5, 0, 0)), (40, (0, 0, 0))]}),
        "Loss_Seated": (40, {"head": [(1, (0, 0, 0)), (15, (0.12, 0, 0)), (40, (0, 0, 0))]}),
    }
    for clip_name, (end, channels) in clips.items():
        action = bpy.data.actions.new(clip_name)
        rig.animation_data_create()
        rig.animation_data.action = action
        for bone_name, keys in channels.items():
            if bone_name not in bone_names:
                continue
            pb = rig.pose.bones[bone_name]
            pb.rotation_mode = "XYZ"
            for frame, rot in keys:
                pb.rotation_euler = rot
                pb.keyframe_insert(data_path="rotation_euler", frame=frame, group=bone_name)
        action.use_fake_user = True
        # Keep separate named actions as NLA strips for glTF's ACTIONS export.
        track = rig.animation_data.nla_tracks.new()
        track.name = clip_name
        strip = track.strips.new(clip_name, 1, action)
        strip.frame_end = end
        if clip_name in ("Idle_Seated", "WaitOpponent"):
            strip.action_frame_end = end
    rig.animation_data.action = None
    bpy.context.scene.render.fps = 30
    bpy.context.scene.frame_end = 90


def add_face(role, parts):
    # Coordinates face Blender -Y. The exporter converts this to glTF +Z.
    uv("Face", (0, -0.018, 1.50), (0.205, 0.185, 0.25), SKIN, "head", parts)
    for s in (-1, 1):
        uv("Ear", (s * 0.207, -0.01, 1.51), (0.046, 0.055, 0.076), SKIN_LIGHT, "head", parts)
        uv("Eye socket", (s * 0.075, -0.177, 1.555), (0.047, 0.022, 0.028), EYE_WHITE, "head", parts)
        uv("Iris", (s * 0.075, -0.197, 1.553), (0.017, 0.012, 0.019), EYE_DARK, "head", parts)
        uv("Brow", (s * 0.075, -0.183, 1.602), (0.055, 0.022, 0.012), HAIR, "head", parts)
        uv("Nostril", (s * 0.018, -0.202, 1.485), (0.008, 0.009, 0.008), LIP, "head", parts)
    uv("Nose bridge", (0, -0.192, 1.51), (0.027, 0.045, 0.062), SKIN_LIGHT, "head", parts)
    uv("Nose tip", (0, -0.224, 1.483), (0.034, 0.029, 0.023), SKIN, "head", parts)
    uv("Upper lip", (0, -0.190, 1.424), (0.058, 0.018, 0.012), LIP, "head", parts)
    uv("Lower lip", (0, -0.189, 1.408), (0.045, 0.015, 0.010), SKIN_LIGHT, "head", parts)
    uv("Hair crown", (0, 0.005, 1.665), (0.215, 0.205, 0.125), GREY_HAIR if role == "ammachi" else HAIR, "head", parts)
    uv("Hair back", (0, 0.11, 1.54), (0.19, 0.15, 0.22), GREY_HAIR if role == "ammachi" else HAIR, "head", parts)
    if role in ("female", "ammachi"):
        uv("Hair bun", (0, 0.24, 1.56), (0.13, 0.12, 0.14), GREY_HAIR if role == "ammachi" else HAIR, "head", parts)
        # A low braid/tail behind the shoulder, attached to the back of the head.
        if role == "female":
            tube("Braided hair", (0.03, 0.22, 1.48), (0.045, 0.26, 1.16), 0.038, HAIR, "head", parts, 0.027)
        # Small round bindi and temple jewellery.
        uv("Bindi", (0, -0.199, 1.621), (0.018, 0.009, 0.022), RED, "head", parts)
        for s in (-1, 1):
            torus("Jhumka earring", (s * 0.215, -0.015, 1.44), 0.035, 0.009, GOLD, "head", parts)
            uv("Earring drop", (s * 0.215, -0.025, 1.385), (0.022, 0.02, 0.035), GOLD_LIGHT, "head", parts)
        torus("Nose stud", (0.03, -0.224, 1.476), 0.012, 0.006, GOLD_LIGHT, "head", parts)
        if role == "ammachi":
            # Spectacle rims set against the face.
            for s in (-1, 1):
                torus("Reading glasses", (s * 0.075, -0.204, 1.555), 0.052, 0.006, GLASS, "head", parts, front=True)
            line_curve("Glasses bridge", [(-0.023, -0.207, 1.56), (0, -0.216, 1.565), (0.023, -0.207, 1.56)], GLASS, 0.005, "head", parts)
    if role == "male":
        uv("Moustache left", (-0.044, -0.211, 1.447), (0.052, 0.021, 0.018), HAIR, "head", parts)
        uv("Moustache right", (0.044, -0.211, 1.447), (0.052, 0.021, 0.018), HAIR, "head", parts)
        # Three subtle vibhuti marks.
        for dz in (-0.014, 0, 0.014):
            uv("Vibhuti mark", (0, -0.205, 1.625 + dz), (0.058, 0.005, 0.004), CREAM, "head", parts)


def add_hand(side, parts):
    s = -1 if side == "L" else 1
    skin_bone = "hand." + side
    uv("Palm", (s * 0.37, -0.64, 0.625), (0.075, 0.12, 0.045), SKIN, skin_bone, parts)
    for i, finger in enumerate(("thumb", "index", "middle", "ring", "little")):
        spread = (i - 2) * 0.029
        if finger == "thumb":
            start = (s * 0.315, -0.67, 0.63)
            end = (s * 0.286, -0.735, 0.605)
        else:
            start = (s * (0.37 + spread), -0.72, 0.625)
            end = (s * (0.37 + spread), -0.79 + abs(i - 2) * 0.012, 0.61)
        bone = finger + "." + side
        tube("Articulated " + finger, start, end, 0.012 if finger != "middle" else 0.014, SKIN_LIGHT, bone, parts, 0.009)


def build_character(role):
    rig = build_rig(role)
    parts = []
    sari = TEAL if role == "female" else RED
    blouse = SAFFRON if role == "female" else GREEN
    if role == "ammachi":
        sari, blouse = GREEN, RED

    # Seated torso, shoulder line and neck. Smooth shaped cloth is layered over
    # the body so the sari blouse and shirt remain distinct at the table view.
    uv("Torso", (0, 0.015, 0.96), (0.32, 0.205, 0.38), SKIN, "spine", parts)
    torso_mat = CREAM if role == "male" else blouse
    uv("Blouse or shirt", (0, -0.006, 0.98), (0.34, 0.222, 0.37), torso_mat, "spine", parts)
    uv("Neck", (0, 0, 1.29), (0.095, 0.095, 0.13), SKIN, "neck", parts)
    # Seated folded legs beneath the table.
    for s in (-1, 1):
        side = "L" if s < 0 else "R"
        uv("Knee", (s * 0.26, -0.32, 0.32), (0.15, 0.24, 0.13), SKIN, "thigh." + side, parts)
        tube("Lower leg", (s * 0.26, -0.32, 0.30), (s * 0.26, -0.16, 0.12), 0.085, SKIN, "shin." + side, parts, 0.07)
        uv("Foot", (s * 0.26, -0.06, 0.09), (0.09, 0.16, 0.055), SKIN, "shin." + side, parts)

    if role == "male":
        skirt("Veshti", WHITE, "pelvis", parts, rx=0.31, ry=0.23, top=0.73, bottom=0.20)
        uv("Shirt collar", (0, -0.208, 1.225), (0.115, 0.023, 0.052), CREAM, "spine", parts)
        torus("Angavastram shoulder fold", (0.25, -0.03, 1.22), 0.12, 0.025, SAFFRON, "spine", parts)
        ribbon("Angavastram drape", [(0.25, -0.19, 1.23), (0.20, -0.233, 1.06), (0.11, -0.24, 0.87), (0.20, -0.25, 0.70)], 0.19, SAFFRON, "spine", parts)
        line_curve("Angavastram gold edge", [(0.29, -0.20, 1.22), (0.24, -0.249, 1.05), (0.15, -0.26, 0.87), (0.24, -0.27, 0.70)], GOLD_LIGHT, 0.008, "spine", parts)
    else:
        skirt("Silk sari pleats", sari, "pelvis", parts, rx=0.32, ry=0.24, top=0.78, bottom=0.20)
        uv("Sari blouse sleeve L", (-0.30, 0, 1.12), (0.12, 0.17, 0.105), blouse, "upper_arm.L", parts)
        uv("Sari blouse sleeve R", (0.30, 0, 1.12), (0.12, 0.17, 0.105), blouse, "upper_arm.R", parts)
        # Pallu falls diagonally over the shoulder and across the blouse.
        path = [(0.25, -0.18, 1.27), (0.19, -0.235, 1.10), (0.06, -0.247, 0.96), (-0.12, -0.245, 0.84), (-0.24, -0.22, 0.76)]
        ribbon("Sari pallu", path, 0.25, sari, "spine", parts)
        line_curve("Pallu zari edge A", [(x - 0.12, y - 0.008, z) for x, y, z in path], GOLD_LIGHT, 0.008, "spine", parts)
        line_curve("Pallu zari edge B", [(x + 0.12, y - 0.008, z) for x, y, z in path], GOLD_LIGHT, 0.008, "spine", parts)
        # Temple necklace and waist chain.
        for z, radius in ((1.25, 0.15), (1.20, 0.20)):
            torus("Temple necklace", (0, -0.04, z), radius, 0.012, GOLD, "spine", parts)
        for i in range(9):
            x = (i - 4) * 0.032
            uv("Necklace bead", (x, -0.214, 1.13 - 0.10 * (1 - abs(i - 4) / 5)), (0.018, 0.013, 0.018), GOLD_LIGHT, "spine", parts)
        torus("Waist chain", (0, -0.014, 0.75), 0.31, 0.012, GOLD, "pelvis", parts)

    # Upper and lower arms reach toward the board with visible palms and fingers.
    for s in (-1, 1):
        side = "L" if s < 0 else "R"
        sleeve = SAFFRON if role == "male" else blouse
        shoulder = (s * 0.245, 0, 1.13)
        elbow = (s * 0.35, -0.31, 0.88)
        wrist = (s * 0.37, -0.58, 0.64)
        tube("Upper arm", shoulder, elbow, 0.108, sleeve, "upper_arm." + side, parts, 0.087)
        tube("Forearm", elbow, wrist, 0.078, SKIN, "forearm." + side, parts, 0.057)
        add_hand(side, parts)

    add_face(role, parts)
    # Earrings, bangles, and simple traditional arm ornaments.
    if role in ("female", "ammachi"):
        for side in ("L", "R"):
            s = -1 if side == "L" else 1
            torus("Gold bangle", (s * 0.37, -0.53, 0.66), 0.062, 0.012, GOLD_LIGHT, "forearm." + side, parts)

    # Bind every component rigidly to its named articulation for dependable
    # web playback; high-quality final production weighting is an art pass.
    bpy.context.view_layer.objects.active = rig
    for obj, bone in parts:
        if obj.type != "MESH":
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.ops.object.convert(target="MESH")
            obj = bpy.context.object
            obj.select_set(False)
        obj.parent = rig
        group = obj.vertex_groups.new(name=bone)
        if obj.data.vertices:
            group.add([v.index for v in obj.data.vertices], 1.0, "REPLACE")
        mod = obj.modifiers.new("Pallanguzhi articulated rig", "ARMATURE")
        mod.object = rig
        obj.matrix_parent_inverse = rig.matrix_world.inverted()
    # One combined skinned mesh per character keeps the real-time browser draw
    # cost modest while retaining the bone-specific vertex groups.
    bpy.ops.object.select_all(action="DESELECT")
    for obj, _ in parts:
        obj.select_set(True)
    body = parts[0][0]
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body.name = role.title() + " Character Mesh"
    body.parent = rig
    body.matrix_parent_inverse = rig.matrix_world.inverted()
    animate(rig)
    return rig


def export_role(rig, role):
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    for child in rig.children:
        child.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, role + ".glb"),
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_skins=True,
        export_yup=True,
        export_materials="EXPORT",
        export_apply=True,
        export_cameras=False,
        export_lights=False,
    )


bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
rigs = {}
for character in ("male", "female", "ammachi"):
    rigs[character] = build_character(character)

for role, rig in rigs.items():
    export_role(rig, role)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SOURCE, "pallanguzhi_character_studio.blend"))
print("Generated Pallanguzhi GLB character prototypes:", ", ".join(os.path.join(OUT, role + ".glb") for role in rigs))
