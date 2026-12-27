# AGENTS.md

Browser 3D RTS prototype: Vite + TypeScript + Shallot (WebGPU ECS engine), Bun.

## User context

The user has very little game dev experience; assume none. Be proactive:

- Bring forward technical recommendations while implementing, especially performance or efficiency wins (e.g. moving per-unit work to a shader, GPU instancing, spatial partitioning for separation/picking).
- Raise game design ideas, mechanics, or concerns of high value (RTS pitfalls like pathfinding at scale, selection UX, balance, scope creep), briefly and with a recommendation.
- Explain game-dev jargon in a sentence when first used. Skip low-value suggestions.

## Workflow

This is a vibe-coded MVP:

- Validate with `bun run typecheck` (runs `bun check`), `bun run lint` (oxlint), `bun run test` and `bun run build`.
- After changing gameplay, input or rendering, also run `bun run sim` (see "Playing the game without a browser") and look at the screenshots it lists.
- Run `bun run format` (oxfmt) before committing. Style lives in `.oxfmtrc.json`, lint rules in `.oxlintrc.json`.
- Commit directly to `main`; no feature branches or PRs needed. Use conventional commit messages.

## Playing the game without a browser

`bun run sim` plays scripted battles with the real game code and renderer, checks them for broken states (stuck units, soldiers inside obstacles, invalid positions, blank frames), and prints the outcome, tick times, a fingerprint and screenshot paths. `bun run sim --help` lists scenarios and options.

- The same seed and orders give the same fingerprint. A refactor must not change it; a balance change will.
- To try something specific, write a throwaway `Scenario` in `sim/out/` (ignored by git) and run it by path: `bun run sim sim/out/try.ts`. `Battle` in `sim/battle.ts` has the orders, camera and screenshots. Add it to `sim/scenarios.ts` only if later changes should keep passing it.
- A check that must hold in every battle goes in `sim/checks.ts`.
- It has no page, so the HUD and real frame rates still need a browser.

## Tests

`bun run test` covers the simulation in seconds, without a GPU; judge visuals, camera, HUD and balance by playing.

- A test earns its place by catching a bug that would silently corrupt a battle or an order. Extend an existing test before adding one, and aim for a handful per mechanic.
- Assert rules that hold for any tuning (no soldier lost, same seed same battle), and read values from `src/config.ts`, so a balance change keeps tests green.
- `src/battle.test.ts` plays seeded battles under the same `sim/checks.ts` rules as `bun run sim`. Pure maths is tested beside its file, like `src/units/formation.test.ts`. Orders given by mouse or keyboard belong in a sim scenario.
- Keep simulation code free of meshes and materials so it runs there: `src/units/spawn.ts` creates soldiers, `src/units/units.ts` dresses them.

## Docs

- Game design lives in `docs/design/`, one file per mechanic; asset pipelines live in `docs/pipeline/`. Read the relevant file before changing a mechanic or asset, and update it in the same commit. A new mechanic gets its own file.
- Docs describe player-visible behaviour and why. How it is computed belongs in the code, as a JSDoc or `//` comment on the system.
- Docs refer to constants by name (`UNIT_SPEED`), never by value.
- Use the terms in `docs/design/units.md` (unit, soldier, files, ranks, frontage) in code, UI and docs.

## Total War reference

Controls, terms and mechanics copy Total War (Warhammer / Three Kingdoms era). When adding or changing a mechanic, match how Total War does it unless told otherwise. Call out any deliberate deviation and list it in `docs/design/total-war.md`.

## File composition

- One concern per file: a file owns one system (or a tight `after:` chain of them) plus the resources, constants and helpers only it uses. When a file's name no longer describes everything in it, split it. New per-soldier behaviour (combat, morale) gets its own file and `System`, ordered with `after:` against the existing chain.
- Keep a helper or constant in the file that uses it; move it to a shared module once a second file needs it.
- `src/config.ts` is the only home of tuning values, data tables (e.g. unit types) and key bindings. Adding a variant of something (a unit type, an army entry) means adding a table entry, not code paths.
- Each file declares its own query arrays (`const SOLDIERS = [Soldier]`); repeating these one-liners across files is intended.
- Imports form a one-way graph: a plugin file (e.g. `units.ts`) imports its systems, and a system file imports components, `formation.ts`, `config.ts`, shared helpers and the systems it runs `after`, never its plugin file. A cycle breaks `after:` references at startup. New plugins are registered as dependencies of `RtsPlugin` in `src/app.ts`.

## Keyboard input

- Every game key binding is a `KEYS` entry in `src/config.ts`: a list of `KeyboardEvent.code` values. Read it with `anyKey` from `src/input/keys.ts`: `anyKey(keys.pressed, KEYS.x)` for one-shot actions, `anyKey(keys.held, KEYS.x)` for continuous ones. Key-code strings live only in `KEYS`, apart from the browser's own keys in `src/input/browserShortcuts.ts`.
- Check `KEYS` for clashes before adding a binding. Ctrl+letter is reserved for commands, so systems reading plain-letter keys skip them while Ctrl is held.
- Never bind Ctrl+W/T/N/Tab: no page can block them.

## Action panel

- A command or toggle for the selected units that isn't aimed with the mouse gets an action panel button: add an entry to `UNIT_ACTIONS` in `src/input/unitActions.ts`, which makes both its hotkey and its button. Give toggles an `active`, so the button lights up while they are on.
- Orders aimed at the battlefield (move, attack, frontage) stay on the mouse alone. Controls that work without a selection (game speed, camera pan, debug) belong elsewhere in the HUD or on a key alone.
- List a new button in `docs/design/hud.md`.

## Assets

- Never hand-edit exported files in `public/`. Change the source in `assets/` and re-export, as described in `docs/pipeline/`.

### Blender MCP

Create and edit models through the `blender` MCP server, which controls the Blender window the user has open. To install it, see the [official docs](https://www.mcp-for-blender.com/docs).

- If its tools are missing or can't connect, ask the user to open Blender, check that the MCP for Blender addon is running, and start a new session.
- Call `get_scene_info` before changing anything: the user may have another file or unsaved work open. Build experiments in a new scene, and never delete or overwrite objects you didn't create without asking.
- Work in small `execute_blender_code` steps and check each one with `look`.
- Safe mode is on. It rejects `lambda`, `open`, `exec`, `os` and network access, among others. Rewrite a rejected script within the rules; never turn safe mode off or work around it.
- Changes exist only in the open Blender window until the `.blend` is saved. Ask before saving over a file in `assets/`.
- The export scripts import `os`, so safe mode rejects them. After saving, export from the shell instead:

  ```sh
  /Applications/Blender.app/Contents/MacOS/Blender --background assets/trooper.blend --python-exit-code 1 --python-expr "import bpy; exec(bpy.data.texts['export_trooper.py'].as_string())"
  ```

- Don't use the paid or generative tools (`generate_*`, `rig_model`, `render_cloud`) or import third-party assets unless the user asks.

## Shallot rules

- Import from `@dylanebert/shallot` and its subpaths: `/extras` (`LinesPlugin`, `drawLine`), `/rendering` (`viewportToWorld`, `worldToViewport`), `/standard/rendering`.
- Read `Devices` only in `"setup"` or `"simulation"` systems, never `"fixed"`. Hand input to fixed systems through components.
- Plugin state goes in `world.resource(...)`, never module globals. Plugins with `"fixed"` systems declare `recovery`.
- Random rolls in the game come from `world.resource(BattleRandom)` (`src/random.ts`), never `Math.random()`, so a seed replays the same battle.
- `Transform` is the only source of entity position and heading. Don't spawn per-frame entities for markers: use immediate `drawLine`.
- Anything that must keep moving while the game is paused, like the camera, runs on `world.time.realDeltaTime`; `deltaTime` is 0 then. Shallot's `Orbit` eases on `deltaTime`, so the camera is our own (`src/camera/rtsCamera.ts`).
- `StandardMaterial` colors are linear (`src/scene/color.ts`); `Camera.clearColor` and `drawLine` colors are sRGB hex.
- `worldToViewport`/`viewportToWorld` use CSS pixels, matching pointer offsets.
- The world is right-handed, Y up. Heading `h` faces `(sin h, cos h)`; formation right is `forward × up`, i.e. `(-cos h, sin h)`.
- When unsure about an API, check the JSDoc in `node_modules/@dylanebert/shallot/src` and its `examples/`.
