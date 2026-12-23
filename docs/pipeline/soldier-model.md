# Soldier model

Shallot has no skinning or glTF loader, so the rig is baked into static meshes. Each unit type has its own model, named by `model` in `UNIT_TYPES`.

## Source

Each unit type has a `.blend` in `assets/` holding the mesh, the rig, the `Run` action and text blocks (the Trooper also has an `Aim` action):

| Unit type | Source                  | Scripts                                                       | Output                       |
| --------- | ----------------------- | ------------------------------------------------------------- | ---------------------------- |
| Trooper   | `assets/trooper.blend`  | `build_trooper.py`, `animate_trooper.py`, `export_trooper.py` | `public/models/trooper.glb`  |
| Vanguard  | `assets/vanguard.blend` | `build_vanguard.py`, `export_vanguard.py`                     | `public/models/vanguard.glb` |

- `build_<type>.py` rebuilds the mesh, the rig and the palette.
- `animate_trooper.py` generates the Trooper's `Run` and `Aim` actions: foot placement and the two-handed grip are solved with IK (inverse kinematics: joint angles worked out from where the feet and hands must be). Re-run it after `build_trooper.py`.
- `export_<type>.py` bakes the frames and writes the GLB. It derives the far mesh itself by decimating `<Type>_LOD` to `FAR_DECIMATE` of its triangles (a symmetric collapse, which keeps the palette UVs clean; the Trooper's rifle is left out of it, as its thin boxes would collapse into a spike), so rebuilding a mesh never leaves the far mesh stale.

To change a model, edit it in Blender and run its export script. All rigs share the trooper's joints and bone names, so a new unit type can copy the `Run` action from `trooper.blend`. The Trooper's rig also has a `gun` bone (child of `chest`) that carries the rifle, so both hands can hold it.

## GLB layout

- Static meshes `idle` (the Trooper's is its `Aim` pose, the Vanguard's the rest pose) and `run_00`…`run_NN`: Y up, facing +Z, feet at the origin.
- The same set prefixed `lod_`, baked from the low-detail `<Type>_LOD` mesh.
- The same set prefixed `far_`, baked from `<Type>_LOD` after the export script's decimation: a few hundred triangles.
- Optionally the same set prefixed `fx_`, baked from `<Type>_FX`: glowing parts (the Vanguard's holo shield, blade aura and lightning arcs). The game draws these unlit and additively, multiplied by the team color, so their palette colors are greys that set how much light they add.
- All meshes share one embedded palette PNG that their UVs point into.
- Team-colored parts (`ACCENT` in the build scripts) use a pure magenta palette cell. The game replaces exactly that color with each faction's `color` when it loads the model, and refuses a model without it. Use magenta for nothing else.
- `src/scene/gltf.ts` only reads unstrided float POSITION/NORMAL/TEXCOORD_0 with one primitive per mesh.

The Vanguard's lightning arcs move between run frames: a geometry nodes modifier (`Arcs`) offsets each arc by a random amount seeded by the frame number, so the baked frames flicker.

## Runtime

Each soldier's `MeshInstance.mesh` is swapped by run phase, which advances by distance moved over `RUN_CYCLE_LENGTH`. Beyond `SOLDIER_LOD_DISTANCE` from the camera the `lod_` frames are used (LOD, level of detail: a cheaper mesh for far-away objects), and beyond `SOLDIER_FAR_DISTANCE` the `far_` frames. Zoomed out over a battle nearly every soldier is far, so the far mesh decides how many soldiers the GPU can draw; shadows and outlines draw it again. The L key tints LOD soldiers magenta and far soldiers cyan.

A model with `fx_` frames gives each soldier a second glow entity that follows the soldier and shows the matching `fx_` frame. It has no LOD version, so the glow stays visible at any distance.
