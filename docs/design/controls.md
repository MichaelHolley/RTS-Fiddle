# Controls

Key bindings are listed in `KEYS`; this file describes what each control does.

## Camera

WASD/arrows or screen-edge pan, Q/E or middle-drag rotate, wheel zoom. As in Total War, the wheel zooms toward the ground under the cursor and away from it when zooming out, so the spot being pointed at stays under the cursor; scrolling with the cursor on a fight dives straight onto it. Pan speed scales with zoom distance. As in Total War, the camera tilts as it zooms: zoomed in it looks nearly level across the ground (`CAMERA.nearPitch`), as if standing among the soldiers, and zoomed out it looks steeply down over the whole battlefield (`CAMERA.farPitch`). Every wheel step tilts by the same angle. Over hills the camera tilts up just enough to stay `CAMERA.groundClearance` above the ground instead of sinking into it. The camera ignores every key while Ctrl is held, so A pans left and Ctrl+A selects all.

### Follow

F (or Delete, as in Total War) makes the camera follow the selected units, and pressing it again lets go. The camera glides to the middle of the selected soldiers and stays with them as they march, fight, split or join. It follows whatever is selected, so selecting another unit moves on to that one. Rotating and zooming still work, but the wheel zooms on the followed units instead of the cursor. Panning by key or screen edge ends following, and so does losing or clearing the selection. An order never starts it, since players often give an order and look elsewhere.

## Pause and game speed

Space (or P, or Pause) pauses and resumes the battle. +/- step the game speed through `GAME_SPEEDS`, from slow motion to fast-forward; the speed is kept across a pause. The HUD's speed buttons do the same by mouse and show the current speed and when the game is paused (see [HUD](hud.md#game-speed)). Both are ignored while Ctrl is held.

While paused, the camera, selection and every order still work: units take their orders and start on resume. The camera always moves at its normal rate, whatever the game speed. Speeds stop at 4× because the engine runs at most four simulation steps per frame; beyond that the game would lag behind its own clock.

## Browser shortcuts

Every key's browser default is cancelled except reload (F5, Ctrl+R), fullscreen (F11), dev tools (F12, Ctrl+Shift+I/J/C) and Cmd combos. No page can block Ctrl+W/T/N/Tab, so they are never bound.

## Sides

The player commands one side at a time, Blue at the start: only its units can be selected, ordered and recalled from control groups, and only its [artillery](artillery.md) can be fired. T, or the button under the speed buttons, switches to the other side. It is a debug aid until an AI plays the enemy. The view switches to [what that side sees](fog-of-war.md). Switching clears the selection and drops a half-given order, while orders already given are carried out, so both armies can be set in motion. Units nobody commands still defend themselves (see [combat](combat.md)).

## Select

- Left-click picks the unit of the nearest soldier on screen within `CLICK_SELECT_RADIUS_PX`. Clicking empty ground deselects.
- Left-drag box-selects every unit with any soldier inside the box.
- Double-clicking a unit (within `DOUBLE_CLICK_MS`) selects every unit of its type and faction.
- Only units of the [commanded side](#sides) can be selected. A click on an enemy counts as a click on empty ground.
- The HUD's unit cards select by mouse too (see [HUD](hud.md#unit-cards)).
- Shift adds to the selection. Ctrl+A selects all.
- Selected units show a thick white, dark-edged ring under each soldier, a white frame around their [health bar](hud.md#health-bars) and their destination footprint until they arrive, or a red outline around the unit they are attacking.
- Selected ranged units show a faint circle on the ground at their `range` around the unit's center. It is a full circle because units fire in every direction; Total War draws a forward arc. Deviation, see [total-war.md](total-war.md).

## Control groups

Ctrl+digit stores the selection (an empty selection clears the group). Each side has its own groups. The digit recalls it, Shift+digit adds it. Each unit's card shows the keys of the groups it is in. Destroyed units drop out of their groups.

## Move

Right-click: the selection slides to the click without turning. Each unit keeps its facing, its frontage and its place relative to the others, so a line of melee units with ranged units behind it arrives in the same arrangement, and the selection's center lands on the click. Units still marching count from where they are headed, so clicking again on the march keeps the layout last ordered even if faster units have pulled ahead. The selection marches at its slowest unit's speed (see [formation](formation.md)). A ring pings the click point. To turn units, give a frontage order. Deviation from Total War, see [total-war.md](total-war.md).

## Attack

Right-click an enemy unit (picked like a left-click select) to order every selected unit to attack it. Each attacker turns to face the target and:

- **Melee units** march straight at it and follow it as it moves, until their soldiers make contact; then they brawl (see [combat](combat.md#melee)). If the fight around them ends and the target is still alive, they chase it again.
- **Ranged units** march until the target is within `ATTACK_APPROACH` of their `range`, then halt and fire only at the target. If it moves out of range they follow it.

A unit fighting in melee holds where it is, whoever it fights. The order ends when the target is destroyed, and the attacker halts. Only enemies in sight can be attacked; one that slips into the [fog of war](fog-of-war.md#in-battle) is hunted where it was last seen, and the attacker shows its destination footprint meanwhile. Any move, frontage, split or join order cancels it. Selected attackers outline their target in red instead of showing a destination footprint. Right-dragging from an enemy unit gives a frontage order, not an attack.

## Frontage

Right-drag past `FRONTAGE_DRAG_THRESHOLD_PX`: the drag line becomes the front rank. As in Total War, melee units take the front lines and ranged units the lines behind them, `UNIT_LINE_GAP` apart, so the melee screens the ranged. A line holds as many units as fit the drag at `UNIT_WRAP_FILES` files each; the rest stack into further lines behind, so a short drag gives a deep block of units and a long drag a single wide line. Lines of one role hold equally many units, give or take one, and the units already furthest forward take the front lines. In each line, units are placed in their current left-to-right order along the drag, each getting width in proportion to its soldier count, with `UNIT_GAP` between units and at least `UNIT_MIN_FILES` files. The drag direction is the units' right, so dragging left-to-right on screen faces away from the camera. Footprint outlines with a facing arrow preview the result while dragging; dragging back within the threshold cancels the frontage, so the release is a plain move or attack. The threshold is larger than the box-select one so a click with a slightly shaky mouse never turns units.

## Artillery

G, or the HUD's Artillery button, starts aiming the [artillery strike](artillery.md). While aiming, a left-click on the ground fires, and a right-click, Escape or G again cancels. Neither click selects or orders units, and the selection stays as it is.

## Unit actions

Split, Join, the [formations](formations.md) and [Follow](#follow) work by key or by the buttons of the HUD's action panel, which shows their keys (see [HUD](hud.md#unit-actions)). The keys are ignored while Ctrl is held.

## Split

Each selected unit with at least `UNIT_SPLIT_MIN_SOLDIERS` soldiers splits into a left and a right half standing side by side on its front rank. The right half is a new unit that joins the original's control groups; both stay selected. Deviation from Total War, see [total-war.md](total-war.md).

## Join

Only units of the same type and faction merge. For each type and faction in the selection, the largest selected unit absorbs the others and reforms at their soldier-weighted center with their fronts combined. Absorbed units are destroyed and replaced in control groups by the absorbing unit. Deviation from Total War, see [total-war.md](total-war.md).
