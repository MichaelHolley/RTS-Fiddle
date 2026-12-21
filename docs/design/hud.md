# HUD

The battle HUD follows Total War's layout: army strength on top, game speed in a corner, a card per unit along the bottom. Panels are dark and translucent so the battlefield stays the focus; each faction is marked in its `laserColor`.

## Balance of power

A bar at the top center splits between the factions by their share of the summed soldier health on the field, so a tough Vanguard weighs more than a Trooper, as Total War weighs units by strength rather than headcount. Beside it each faction shows its soldiers and units left.

## Game speed

The top-right buttons pause and pick a speed from `GAME_SPEEDS`, the same as the speed keys (see [controls](controls.md#pause-and-game-speed)). Picking a speed while paused resumes the battle, as in Total War. The current speed stays highlighted while paused, and a pulsing "Paused" banner sits under the balance bar.

## Unit cards

Along the bottom, one card per unit in a panel per faction, in deployment order; units made by a split are added at the end. Each card shows:

- the role: a sword for melee units, a crosshair for ranged units;
- its soldiers left (the type's name is in the tooltip, to keep cards small enough for an army of `ARMY`'s size);
- a health bar: the unit's summed soldier health against a full-strength unit's, so wounded soldiers count;
- the unit's control group keys, top right;
- a state dot, top left: green while moving, orange on an attack order, pulsing red in melee (the card tints red too).

Selected units' cards are raised and outlined in gold. Click a card to select its unit, Shift+click to add or remove it, and double-click to select every unit of its type and faction, mirroring the battlefield controls. Hovering a card shows its numbers as a tooltip.

## Debug

Engine diagnostics (FPS, frame timings) sit top left. Under the speed buttons a dim line shows how many soldiers use the LOD mesh (L tints them) and the map seed. As a temporary debug aid, G hides and shows the soldiers' glowing parts to compare frame rates.
