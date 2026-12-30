# Soldier model

Shallot has no skinning or glTF loader, so the rig is baked into static meshes. Each unit type has its own model, named by `model` in `UNIT_TYPES`.

## Sources

| Unit type | Source                     | Output                          |
| --------- | -------------------------- | ------------------------------- |
| Trooper   | `assets/trooper_v2.blend`  | `public/models/trooper_v2.glb`  |
| Vanguard  | `assets/vanguard_v2.blend` | `public/models/vanguard_v2.glb` |
| Outrider  | `assets/outrider.blend`    | `public/models/outrider.glb`    |
| Colossus  | `assets/colossus.blend`    | `public/models/colossus.glb`    |

They are built from pieces, as described in `docs/pipeline/creating-a-soldier.md`. `bun run model <name>` exports, checks and previews one with `tools/model/export.py`.

## GLB layout

- Static meshes `idle` (the Trooper aims in it, the Vanguard braces behind its shield) and `run_00`…`run_NN`: Y up, facing +Z, feet at the origin.
- For unit types with a formation that has a `roof`: `cover` and `cover_run_00`…, the same poses with the shield held overhead. They double the download, so no other model has them.
- The same set prefixed `lod_`, with fewer triangles, and prefixed `far_`, with a few hundred.
- All meshes share one embedded palette PNG that their UVs point into.
- Team-colored parts use a pure magenta palette cell. The game replaces exactly that color with each faction's `color` when it loads the model, and refuses a model without it. Use magenta for nothing else.
- `src/scene/gltf.ts` only reads unstrided float POSITION/NORMAL/TEXCOORD_0 with one primitive per mesh, so a model has a single material.
- `tools/model/checks.ts` holds the limits and rules for a finished GLB. `bun run test` applies them to every model in `UNIT_TYPES`.

## Runtime

Each soldier's `MeshInstance.mesh` is swapped by run phase, which advances by distance moved over the body's `cycleLength`; a walker also steps while it turns on the spot. Both distances below grow with the size of the body. Beyond `SOLDIER_LOD_DISTANCE` from the camera the `lod_` frames are used (LOD, level of detail: a cheaper mesh for far-away objects), and beyond `SOLDIER_FAR_DISTANCE` the `far_` frames. Zoomed out over a battle nearly every soldier is far, so the far mesh decides how many soldiers the GPU can draw; shadows and outlines draw it again. The pose freezes while the game is paused, but the detail keeps following the camera. The L key tints LOD soldiers magenta and far soldiers cyan.
