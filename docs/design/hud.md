# HUD

The battle HUD follows Total War's layout: army strength on top, game speed in a corner, a card per unit along the bottom, and what the selected units can do at the bottom left.

## Look

The HUD belongs to the same painted tabletop as the battlefield (see [art style](art-style.md)), so it uses the miniatures' own materials instead of dark glass panels:

- **Army paint**: everything that belongs to a faction is a flat block of its color, derived from its [team color](units.md#team-color), with a lit and a shaded step like the cel shading.
- **Bare plastic**: controls that belong to no faction are the grey of an unpainted miniature.
- **Ink**: every block, and all text standing on the battlefield, has the soldiers' dark outline (`SOLDIER_OUTLINE`).
- **Yellow means an order** and **white means selected**, on the cards as on the ground: order markers are yellow, and selection rings, selected cards and the frames of selected health bars are white. White on the battlefield always has an ink edge, or it would vanish on snow and next to the soldiers' white armor.
- Text is set in Jersey 15, a blocky face modelled on team jersey numbers. Its open zeros keep soldier counts readable at card size.

## Balance of power

A bar at the top center splits between the factions by their share of the summed soldier health on the field, so a tough Vanguard weighs more than a Trooper, as Total War weighs units by strength rather than headcount. Where the armies meet, their colors break up in the ground's checkered dither. At each end the faction shows its soldiers and units left. As in Total War, it counts everyone, also enemies in the [fog of war](fog-of-war.md).

## Game speed

The top-right buttons pause and pick a speed from `GAME_SPEEDS`, the same as the speed keys (see [controls](controls.md#pause-and-game-speed)). Picking a speed while paused resumes the battle, as in Total War. While paused, the pause button turns into a yellow resume button, the chosen speed stays marked in grey, and "Paused" stands under the balance bar.

## Commanded side

A button under the speed buttons names the side the player commands, in its color, and switches to the other one (see [controls](controls.md#sides)). Only the commanded side's cards can be clicked; the enemy's show what is known of its units.

## Artillery

The button at the bottom right aims the commanded side's [artillery strike](artillery.md). It stands apart from the unit actions because it needs no selection. It is yellow while aiming, with a hint above it on how to fire and cancel, and counts down the seconds while the strike is on cooldown.

## Unit actions

While units are selected, a panel at the bottom left shows what they can be told to do, one button per entry of `UNIT_ACTIONS`, with its icon, name and hotkey. Each kind of action has its own row of square buttons, without a heading, because the buttons already say what they do:

- **Unit**: [Split](controls.md#split), [Join](controls.md#join) and [Follow](controls.md#follow).
- **Formation**: the [formations](formations.md) Shield wall and Turtle.

The buttons are bare plastic, because they belong to no faction, and do the same as the keys, also while paused.

Follow stays on until it is ended, so its button is yellow and pressed in while the camera follows, like the chosen game speed. A formation's button is lit the same way while every selected unit that knows the formation holds it.

An action the selection can't take is greyed out instead of hidden, so buttons keep their places; hovering it says what it needs. The unit cards wrap rather than run into the panel, and in a narrow window it stands above them.

## Health bars

As in Total War, a health bar floats over every unit in sight, in its faction's color, so the state of a fight reads without looking away to the cards. It shows the same share as the [unit card](#unit-cards)'s bar: the unit's summed soldier health against a full-strength unit's. It hovers `HEALTH_BAR_LIFT` above the middle of the living soldiers and stays the same size at every zoom, as units shrink but their state matters just as much.

Bars are subtle: small, thin and slightly see-through, so the soldiers stay the main thing to look at. A selected unit's bar is solid with a thin white frame. It backs up the rings under the soldiers, which are only a few pixels across from far away.

Bars show through hills and never take clicks.

## Unit cards

Along the bottom, each faction has a tray of cards laid out as it deploys: melee units in the front row, ranged units in the row behind, each row marked by its role's icon on the army's outer flank. Cards keep deployment order; units made by a split are added at the end of their row.

Each card is a movement tray, the base that carries a block of tabletop miniatures:

- the unit seen from above in its current files and ranks, one pip per soldier, front rank on top. Casualties leave empty sockets up to the full-strength size. Ranged soldiers have slimmer pips, and walkers one big one;
- its soldiers left, bottom left;
- a health bar along the bottom edge: the unit's summed soldier health against a full-strength unit's, so wounded soldiers count;
- the unit's control group keys, bottom right;
- a mark ahead of the front rank: an arrow while moving, three spearheads on an attack order, a jagged battle line in melee.

An enemy unit has no card until it is first [spotted](fog-of-war.md). Once it is out of sight again its card turns grey and keeps showing the unit as it was last seen.

Selected units' cards turn white. Click a card to select its unit, Shift+click to add or remove it, and double-click to select every unit of its type and faction, mirroring the battlefield controls. Hovering a card shows its type, numbers and formation above the tray.

In a narrow window the cards shrink and wrap, and the balance bar moves left to make room for the speed buttons.

## Debug

F3 shows engine diagnostics (FPS, frame timings) at the top left. The planet and map seed stand under the commanded side; while L tints the LOD soldiers, their counts show there too.
