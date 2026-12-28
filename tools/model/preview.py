"""Renders an exported GLB as one picture: a row per detail level, a column per pose. Run by `bun run model`."""

import sys

import bpy
from mathutils import Vector

glb, output = sys.argv[sys.argv.index("--") + 1 :]
COLUMNS = ("idle", "run_00", "run_02", "run_04", "run_06", "run_08", "run_10", "cover", "cover_run_00", "cover_run_04")
ROWS = ("", "lod_", "far_")
SPACING_X, SPACING_Z = 1.5, 2.3
# From the front right and above, as the player sees soldiers.
VIEW = Vector((0.55, -1, 0.45)).normalized()

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = bpy.context.scene
rotation = (-VIEW).to_track_quat("-Z", "Y")
right, up = rotation @ Vector((1, 0, 0)), rotation @ Vector((0, 1, 0))

meshes = {item.name: item for item in scene.objects if item.type == "MESH"}
for item in meshes.values():
    item.hide_render = True
COLUMNS = [name for name in COLUMNS if name in meshes]

# The spacing suits a soldier; bigger models push the rows and columns apart.
size = max(1, max(max(meshes["idle"].dimensions) / 2, meshes["idle"].dimensions.z / 1.9))
SPACING_X, SPACING_Z = SPACING_X * size, SPACING_Z * size

for row, prefix in enumerate(ROWS):
    for column, name in enumerate(COLUMNS):
        if prefix + name not in meshes:
            continue
        item = meshes[prefix + name].copy()
        item.hide_render = False
        item.location = right * (column * SPACING_X) - up * (row * SPACING_Z)
        scene.collection.objects.link(item)

camera = bpy.data.cameras.new("Camera")
camera.type = "ORTHO"
camera.ortho_scale = len(COLUMNS) * SPACING_X
scene.camera = bpy.data.objects.new("Camera", camera)
scene.collection.objects.link(scene.camera)
center = right * ((len(COLUMNS) - 1) * SPACING_X / 2) - up * ((len(ROWS) - 1) * SPACING_Z / 2) + Vector((0, 0, 0.95 * size))
scene.camera.location = center + VIEW * 30
scene.camera.rotation_euler = rotation.to_euler()

scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.color_type = "TEXTURE"
scene.display.shading.show_cavity = True
scene.render.resolution_x = 1680
scene.render.resolution_y = round(1680 * len(ROWS) * SPACING_Z / (len(COLUMNS) * SPACING_X))
scene.render.filepath = output
bpy.ops.render.render(write_still=True)
