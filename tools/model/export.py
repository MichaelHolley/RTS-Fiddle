"""Bakes a soldier's `.blend` into the GLB the game loads. Run by `bun run model`, never by hand.

It runs in a background Blender that never saves, so it may change the open file freely.
Prints one `MODEL_REPORT` line of JSON with the errors and warnings it found.
"""

import json
import sys

import bpy

BONES = {
    "root": None, "hips": "root", "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck",
    "upper_arm.L": "chest", "forearm.L": "upper_arm.L", "hand.L": "forearm.L",
    "upper_arm.R": "chest", "forearm.R": "upper_arm.R", "hand.R": "forearm.R",
    "thigh.L": "hips", "shin.L": "thigh.L", "foot.L": "shin.L",
    "thigh.R": "hips", "shin.R": "thigh.R", "foot.R": "shin.R",
}
FEET = ("foot.L", "foot.R")

MAX_INFLUENCES = 2
# Share of its triangles a piece keeps per simplified mesh, unless its property of that name says otherwise.
RATIOS = {"lod": 0.42, "far": 0.08}
# A tube simplified further than this tears open. Pieces too small to matter are dropped with a ratio of 0 instead.
MIN_TRIANGLES = 24

# Metres a planted foot may be above or below the ground.
GROUND_TOLERANCE = 0.02
# Share a planted foot's speed may differ from the ground's before it visibly slides.
SLIDE_TOLERANCE = 0.25
# How much bigger the jump from the last run frame to the first may be than the biggest one inside the cycle.
LOOP_TOLERANCE = 1.25

options = json.loads(sys.argv[sys.argv.index("--") + 1])
legacy = options.get("legacy")
run_frames = options["runFrames"]

scene = bpy.context.scene
errors, warnings = [], []


def stop(message):
    errors.append(message)
    report()
    sys.exit(0)


def report():
    print("MODEL_REPORT " + json.dumps({"errors": errors, "warnings": warnings}))


def evaluated_mesh(source):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    return bpy.data.meshes.new_from_object(
        source.evaluated_get(depsgraph), preserve_all_data_layers=True, depsgraph=depsgraph
    )


def dominant_group(vertex):
    return max(vertex.groups, key=lambda group: group.weight).group


# Checks on the source


def check_rig(rig):
    for name, parent in BONES.items():
        bone = rig.data.bones.get(name)
        if not bone:
            errors.append(f'the rig has no bone "{name}"')
        elif (bone.parent.name if bone.parent else None) != parent:
            errors.append(f'bone "{name}" should be a child of "{parent}"')


def check_weights(piece, rig, max_influences):
    names = {group.index: group.name for group in piece.vertex_groups}
    loose, crowded, unknown = 0, 0, set()

    for vertex in piece.data.vertices:
        weighted = [group for group in vertex.groups if group.weight > 0.001]
        loose += not weighted
        crowded += len(weighted) > max_influences
        unknown |= {names[group.group] for group in weighted if names[group.group] not in rig.data.bones}

    if loose:
        errors.append(f"{piece.name}: {loose} vertices follow no bone")
    if crowded:
        hint = "" if max_influences > 1 else "; armor must be rigid, or mark a piece that bends with `soft`"
        errors.append(f"{piece.name}: {crowded} vertices follow more than {max_influences} bone(s){hint}")
    if unknown:
        errors.append(f"{piece.name}: weighted to {', '.join(sorted(unknown))}, which the rig doesn't have")


def check_piece(piece, rig):
    armatures = [modifier for modifier in piece.modifiers if modifier.type == "ARMATURE"]
    if len(armatures) != 1 or armatures[0].object != rig:
        errors.append(f"{piece.name}: needs exactly one Armature modifier, pointing at the rig")
    if any(abs(scale - 1) > 0.0001 for scale in piece.matrix_world.to_scale()):
        errors.append(f"{piece.name}: apply its scale first")

    if [material.name for material in piece.data.materials if material] != ["Soldier"]:
        errors.append(f'{piece.name}: needs exactly one material, "Soldier"')

    check_weights(piece, rig, MAX_INFLUENCES if piece.get("soft") else 1)


def check_run(source, poses):
    """Checks the baked run cycle: it has to loop, and planted feet have to move with the ground."""
    jumps = [
        max((a - b).length for a, b in zip(poses[i], poses[(i + 1) % len(poses)])) for i in range(len(poses))
    ]
    if jumps[-1] > max(jumps[:-1]) * LOOP_TOLERANCE:
        warnings.append(f"the run cycle jumps {jumps[-1]:.2f} m from its last frame to its first")
    if min(jumps) < 0.001:
        errors.append("two neighbouring run frames are identical")

    stride = options["cycleLength"] / len(poses)
    groups = {group.name: group.index for group in source.vertex_groups}
    lowest, slides = [], []
    tracks = {}
    for foot in FEET:
        points = [v.index for v in source.data.vertices if v.groups and dominant_group(v) == groups.get(foot)]
        if not points:
            errors.append(f"nothing follows {foot}")
            return
        tracks[foot] = [
            (min(pose[i].z for i in points), sum(pose[i].y for i in points) / len(points)) for pose in poses
        ]

    for i in range(len(poses)):
        lowest.append(min(track[i][0] for track in tracks.values()))
        for track in tracks.values():
            (height, y), (next_height, next_y) = track[i], track[(i + 1) % len(poses)]
            if max(height, next_height) < GROUND_TOLERANCE / 2:
                slides.append(abs(next_y - y - stride) / stride)

    if min(lowest) < -GROUND_TOLERANCE:
        warnings.append(f"a foot sinks {-min(lowest) * 100:.1f} cm into the ground while running")
    if not slides:
        warnings.append("no foot stays planted for two run frames")
    elif max(slides) > SLIDE_TOLERANCE:
        warnings.append(f"a planted foot slides by {max(slides):.0%} of the ground's speed")


# Sources: one mesh per detail level


def pieces_of(collection_name):
    collection = bpy.data.collections.get(collection_name)
    return [piece for piece in collection.all_objects if piece.type == "MESH"] if collection else []


def reduced(piece, ratio):
    """A copy of a piece with its own modifiers applied, in rest pose, keeping `ratio` of its triangles."""
    armatures = [modifier for modifier in piece.modifiers if modifier.type == "ARMATURE"]
    for modifier in armatures:
        modifier.show_viewport = False

    piece.data.calc_loop_triangles()
    ratio = max(ratio, MIN_TRIANGLES / max(1, len(piece.data.loop_triangles)))

    decimate = None
    if ratio < 1:
        decimate = piece.modifiers.new("Reduce", "DECIMATE")
        decimate.ratio = ratio
    bpy.context.view_layer.update()

    mesh = evaluated_mesh(piece)
    mesh.transform(piece.matrix_world)

    if decimate:
        piece.modifiers.remove(decimate)
    for modifier in armatures:
        modifier.show_viewport = True

    copy = bpy.data.objects.new(piece.name + "_copy", mesh)
    # Mesh data carries the weights, but not always the names of the groups they belong to.
    if not copy.vertex_groups:
        for group in piece.vertex_groups:
            copy.vertex_groups.new(name=group.name)
    scene.collection.objects.link(copy)
    return copy


def joined(name, copies, rig):
    if not copies:
        stop(f'nothing is left for "{name}"')

    with bpy.context.temp_override(
        active_object=copies[0], object=copies[0], selected_objects=copies, selected_editable_objects=copies
    ):
        bpy.ops.object.join()
    copies[0].name = name
    copies[0].modifiers.new("Armature", "ARMATURE").object = rig
    return copies[0]


def sources_from_pieces():
    rig = bpy.data.objects.get("Rig")
    if not rig:
        stop('no armature called "Rig"')
    check_rig(rig)

    everything = pieces_of("Pieces")
    by_name = {piece.name: piece for piece in everything}
    suffixes = tuple(f"_{level.upper()}" for level in RATIOS)
    pieces = [piece for piece in everything if not piece.name.endswith(suffixes)]
    glow = pieces_of("Glow")
    if not pieces:
        stop('no meshes in the collection "Pieces"')

    for piece in everything + glow:
        check_piece(piece, rig)
    for name in by_name:
        if name.endswith(suffixes) and name.rpartition("_")[0] not in by_name:
            errors.append(f"{name} replaces a piece that doesn't exist")
    if errors:
        report()
        sys.exit(0)

    rig.data.pose_position = "REST"
    sources = [(joined("Detail", [reduced(piece, 1) for piece in pieces], rig), "", None)]

    # Piece by piece, because simplifying a whole body at once tears its thin parts and joints open.
    for level, default in RATIOS.items():
        copies = []
        for piece in pieces:
            replacement = by_name.get(f"{piece.name}_{level.upper()}")
            # Gone from the closer mesh means gone from the far one too.
            ratio = piece.get(level, 0 if piece.get("lod") == 0 else default)
            if replacement:
                copies.append(reduced(replacement, 1))
            elif ratio > 0:
                copies.append(reduced(piece, ratio))
        sources.append((joined(level, copies, rig), f"{level}_", None))

    if glow:
        sources.append((joined("GlowParts", [reduced(piece, 1) for piece in glow], rig), "fx_", None))
    rig.data.pose_position = "POSE"

    return rig, sources, "Idle"


def sources_from_legacy():
    """The models from before pieces: one hand-scripted mesh per detail level."""
    name = legacy["name"]
    rig = bpy.data.objects[f"{name}_Rig"]
    detail, lod = bpy.data.objects[name], bpy.data.objects[f"{name}_LOD"]
    glow = bpy.data.objects.get(f"{name}_FX")
    check_rig(rig)

    sources = [(detail, "", None), (lod, "lod_", None), (lod, "far_", legacy["farRatio"])]
    if glow:
        sources.append((glow, "fx_", None))
    for source in {source for source, _, _ in sources}:
        check_weights(source, rig, MAX_INFLUENCES)

    return rig, sources, legacy.get("idle")


# Baking


def decimate_far(source, ratio):
    """The legacy models' far mesh: their LOD mesh simplified as a whole."""
    modifier = source.modifiers.new("FarDecimate", "DECIMATE")
    modifier.ratio = ratio
    modifier.use_symmetry = True
    modifier.symmetry_axis = "X"

    # Thin boxes like a rifle would collapse into a spike, so they keep their triangles.
    if legacy.get("farKeep"):
        modifier.vertex_group = legacy["farKeep"]
        modifier.invert_vertex_group = True

    source.modifiers.move(len(source.modifiers) - 1, 0)
    return modifier


def pose(rig, action_name, frame):
    # A legacy model without an idle action stands in its rest pose.
    rig.data.pose_position = "POSE" if action_name else "REST"
    if action_name:
        action = bpy.data.actions[action_name]
        rig.animation_data_create()
        rig.animation_data.action = action
        rig.animation_data.action_slot = action.slots[0]
    scene.frame_set(frame)


def bake(rig, sources, idle):
    frames = []
    for source, prefix, far_ratio in sources:
        source.hide_set(False)
        decimate = decimate_far(source, far_ratio) if far_ratio else None

        run = []
        for name, action, frame in [("idle", idle, 0)] + [(f"run_{i:02}", "Run", i) for i in range(run_frames)]:
            pose(rig, action, frame)
            mesh = evaluated_mesh(source)
            mesh.name = prefix + name
            frames.append(bpy.data.objects.new(mesh.name, mesh))
            if action == "Run":
                run.append([vertex.co.copy() for vertex in mesh.vertices])

        if prefix == "" and run_frames > 1:
            check_run(source, run)
        if decimate:
            source.modifiers.remove(decimate)
    return frames


def export(frames):
    for frame in frames:
        scene.collection.objects.link(frame)
    for item in bpy.context.view_layer.objects:
        item.select_set(item in frames)
    bpy.context.view_layer.objects.active = frames[0]

    bpy.ops.export_scene.gltf(
        filepath=options["output"], export_format="GLB", use_selection=True, export_yup=True,
        export_apply=False, export_animations=False, export_skins=False, export_morph=False,
        export_texcoords=True, export_normals=True, export_vertex_color="NONE", export_materials="EXPORT",
    )


rig, sources, idle = sources_from_legacy() if legacy else sources_from_pieces()
missing = [name for name in (idle, "Run") if name and name not in bpy.data.actions]
if missing:
    stop(f"missing action: {', '.join(missing)}")

export(bake(rig, sources, idle))
report()
