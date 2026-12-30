# Fog of war

Each side sees only what its soldiers see. As in Total War, the land itself is known from the start, but enemy units are hidden until someone spots them. It makes scouting, flanking behind a ridge and holding high ground worth something. Its numbers are in `SIGHT`, its look in `FOG_OF_WAR`.

## Seeing

- Soldiers see as far as their unit type's `sight` in every direction, further than any of them shoots. The Outrider sees furthest, which makes it the army's scout, as cavalry is in Total War.
- Hills block the view, so ground behind a crest stays hidden until someone stands on top. Taller machines look over more of them. Trees and buildings don't block it.
- Everything within `SIGHT.near` is seen, whatever lies between.
- A side shares its sight: what one unit sees, all of them know.

## Spotting

- An enemy unit is spotted as a whole, as soon as one of its soldiers stands on ground in sight.
- A unit that fires gives itself away, wherever it stands, so bolts never come out of nowhere.
- It stays in sight for `SIGHT.linger` after it was last seen or fired, so units moving along a crest don't flicker.

## In battle

The same rules bind both sides, whoever commands them:

- Units fire at and attack on their own only what their side has spotted. Any friend's eyes will do, so a Colossus can shell a unit that only an Outrider sees.
- A unit ordered to attack an enemy that slips away marches on to where it was last seen. If the enemy shows up again on the way the hunt goes on, otherwise the order ends there.
- The [artillery strike](artillery.md) can be called into the fog, on a guess.

## What the player sees

- Ground out of sight loses color and light. Its edge is a few flat, checkered steps like the ground's own colors, and it moves softly as units march.
- Enemies that aren't spotted are hidden in every way: no soldiers, shadows, [health bars](hud.md#health-bars) or attack outlines, and a right-click where one stands is a plain move.
- An enemy's [unit card](hud.md#unit-cards) appears when it is first spotted.
- [Switching sides](controls.md#sides) switches to what the other side sees.
