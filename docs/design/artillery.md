# Artillery strike

Each side can call down a single, huge shell anywhere on the map. It is an ability of the player, like the army abilities of Total War: Warhammer, not a unit: it needs no selection, has no range or line of sight, and can't be attacked. Its numbers are in `ARTILLERY`; how to aim it is in [controls](controls.md#artillery).

- While aiming, a yellow crosshair lies on the ground under the cursor and follows hills and bridges. Its outer circle is the edge of the explosion.
- After the click, the crosshair stays on the target in the color of the side that fired until the shell lands, so both sides are warned, even in the [fog of war](fog-of-war.md). The shell takes a few seconds to fall: standing units and those pinned in melee are easy targets, while a marching unit can get away.
- The [explosion](combat.md#explosions) is the largest in the game, much wider than that of a Colossus shell, and works the same way: full damage in the middle, less towards the edge, none to friends, and no shield helps. In the middle it kills any soldier on foot, but it only scratches walkers.
- The strike is ready at the start of the battle, and again `cooldown` seconds after each call. The cooldown runs on game time, so it stops while paused. Each side has its own.
- It can be called while paused; the shell starts falling on resume.
