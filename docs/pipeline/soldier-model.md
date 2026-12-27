# Soldier model

Shallot has no skinning or glTF loader, so the rig is baked into static meshes. Each unit type has its own model, named by `model` in `UNIT_TYPES`.

## Two kinds of source

New soldiers are built from **pieces**, as described in `docs/pipeline/creating-a-soldier.md`. The first Vanguard is a **legacy** model: scripts inside its `.blend` build it as one mesh. The game no longer uses it.

| Unit type              | Source                     | Kind   | Output                          |
| ---------------------- | -------------------------- | ------ | ------------------------------- |
| Trooper                | `assets/trooper_v2.blend`  | pieces | `public/models/trooper_v2.glb`  |
| Vanguard               | `assets/vanguard_v2.blend` | pieces | `public/models/vanguard_v2.glb` |
| First Vanguard, unused | `assets/vanguard.blend`    | legacy | `public/models/vanguard.glb`    |

`bun run model <name>` exports, checks and previews both kinds with `tools/model/export.py`. The `export_vanguard.py` text block inside the legacy file is superseded; don't run it.

### The first Vanguard

- `build_vanguard.py` rebuilds the mesh, the rig and the palette from scratch, which discards any edit made by hand.
- Its far mesh is `Vanguard_LOD` simplified as a whole, set up in `LEGACY_MODELS` in `tools/model/run.ts`. This tears thin parts: its far arms and knees have holes. Pieces are simplified one by one to avoid that.

## GLB layout

- Static meshes `idle` (the Trooper aims in it, the Vanguard braces behind its shield) and `run_00`…`run_NN`: Y up, facing +Z, feet at the origin.
- The same set prefixed `lod_`, with fewer triangles, and prefixed `far_`, with a few hundred.
- Optionally the same set prefixed `fx_`: glowing parts (the first Vanguard's holo shield, blade aura and lightning arcs; no current unit has any). The game draws these unlit and additively, multiplied by the team color, so their palette colors are greys that set how much light they add.
- All meshes share one embedded palette PNG that their UVs point into.
- Team-colored parts use a pure magenta palette cell. The game replaces exactly that color with each faction's `color` when it loads the model, and refuses a model without it. Use magenta for nothing else.
- `src/scene/gltf.ts` only reads unstrided float POSITION/NORMAL/TEXCOORD_0 with one primitive per mesh, so a model has a single material.
- `tools/model/checks.ts` holds the limits and rules for a finished GLB. `bun run test` applies them to every model in `UNIT_TYPES`.

The first Vanguard's lightning arcs move between run frames: a geometry nodes modifier (`Arcs`) offsets each arc by a random amount seeded by the frame number, so the baked frames flicker.

## Runtime

Each soldier's `MeshInstance.mesh` is swapped by run phase, which advances by distance moved over `RUN_CYCLE_LENGTH`. Beyond `SOLDIER_LOD_DISTANCE` from the camera the `lod_` frames are used (LOD, level of detail: a cheaper mesh for far-away objects), and beyond `SOLDIER_FAR_DISTANCE` the `far_` frames. Zoomed out over a battle nearly every soldier is far, so the far mesh decides how many soldiers the GPU can draw; shadows and outlines draw it again. The L key tints LOD soldiers magenta and far soldiers cyan.

A model with `fx_` frames gives each soldier a second glow entity that follows the soldier and shows the matching `fx_` frame. It has no LOD version, so the glow stays visible at any distance.
