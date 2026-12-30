# Total War reference

Controls, terms and mechanics copy Total War (Warhammer / Three Kingdoms era). New or changed mechanics match how Total War does it unless a deviation is listed below.

## Deliberate deviations

- **Split** ([controls](controls.md#split)): Total War has no in-battle split.
- **Join** ([controls](controls.md#join)): Total War only merges units in the campaign and caps the merged unit at full strength. Here units merge in battle with no cap.
- **Trees block soldiers** ([terrain](terrain.md#obstacles)): in Total War soldiers walk through the trees of a forest. Here every trunk is solid, as requested.
- **No pathfinding** ([terrain](terrain.md#moving-through-obstacles)): Total War routes units around impassable ground. Here units march straight and only their soldiers sidestep obstacles, which is enough while every obstacle is at most the size of a crashed shuttle and spaced apart.
- **Buildings are scenery** ([terrain](terrain.md#landmarks)): in Total War units can garrison some buildings and climb walls. Here they only block the way, and so do turrets and barricades.
- **Rivers passable everywhere** ([terrain](terrain.md#river-and-roads)): Total War makes deep rivers passable only at fords and bridges, and tires units in the water. Here soldiers wade through anywhere, even over ice and crusted lava, only slower than at a ford or on a bridge. Without pathfinding, a river that blocks units would leave them stuck on its bank, and there is no fatigue yet.
- **Wide bridges** ([terrain](terrain.md#river-and-roads)): Total War units squeeze over narrow bridges in a column, which makes a bridge a choke point. Here the deck is much wider than its road and fits a whole unit, because units don't change formation by themselves.
- **Random maps** ([terrain](terrain.md#map)): Total War battle maps come from the campaign location. Here each load generates a new seeded map.
- **Switching sides** ([controls](controls.md#sides)): a debug aid; Total War gives the enemy to the AI, which doesn't exist here yet.
- **Enemies can't be selected** ([controls](controls.md#select)): Total War shows an enemy unit's details on a click. Here there are none to show beyond its card and health bar.
- **Artillery strike spares friends** ([artillery](artillery.md)): the bombardments of Total War: Warhammer hurt everyone they hit. Here the strike follows the rule for all fire, that only enemies are hurt.
- **No friendly fire or line of fire** ([combat](combat.md#ranged-fire)): bolts only damage their target and pass through hills, friends and obstacles. A unit can shoot at anything its side has spotted.
- **Fogged ground is darker** ([fog of war](fog-of-war.md)): Total War hides unseen enemies but leaves the ground evenly lit. Here the ground shows what is in sight, so new players see why an enemy vanished and where one may hide.
- **Forests hide nobody** ([fog of war](fog-of-war.md#seeing)): in Total War most units can hide among trees until the enemy is close. Here only hills and distance hide them.
- **Cards of spotted enemies** ([HUD](hud.md#unit-cards)): Total War shows cards for the player's own units only. Here every enemy unit found so far has one too.
- **Shells spare friends and fly straight** ([combat](combat.md#explosions)): Total War artillery lobs its shots in an arc and hurts friends caught in the explosion. Here a shell is a heavy laser bolt that flies straight over everyone's heads, because there is no friendly fire.
- **No morale** ([combat](combat.md#health-and-casualties)): Total War units waver and rout; here they fight to the last soldier.
- **Gaps stay open under fire** ([combat](combat.md#health-and-casualties)): in Total War rear ranks step up to replace soldiers lost to missiles. Here units hold their places until the shooting ends, as in melee, as requested.
- **All-round fire** ([combat](combat.md#ranged-fire), [controls](controls.md#select)): Total War ranged units shoot within a forward arc and show it when selected; here soldiers turn to fire in any direction, so the range shows as a full circle. Walkers do have an arc, but turn by themselves to bring it to bear.
- **Move keeps facing** ([controls](controls.md#move)): a Total War right-click turns units to face the direction of travel. Here they keep their facing and only a frontage order turns them, as requested.
- **Group march speed** ([formation](formation.md)): Total War matches speeds only for units the player has grouped. There is no grouping here, so every multi-unit move or frontage order marches at the slowest unit's speed.
- **Speed keys** ([controls](controls.md#pause-and-game-speed)): Total War picks pause, slow motion, normal or fast-forward directly from its speed buttons. Here Space (also P/Pause) toggles pause and +/- step through `GAME_SPEEDS` in turn, capped at 4×. Total War holds Space to show the battlefield overlay; Space pauses here, as requested.
- **Follow key** ([controls](controls.md#follow)): Total War toggles its unit camera with Delete. Here F does too, because compact keyboards have no Delete key.
- **No guard mode** ([combat](combat.md#melee)): Total War lets the player toggle guard mode so a unit holds its position instead of engaging nearby enemies. Here there is no toggle: every idle melee unit attacks enemies within `MELEE_ENGAGE_RANGE`, unless it holds a formation.
- **Shields always work** ([formations](formations.md)): Total War rolls a chance to block each missile and raises melee defence in formation. Here shields take a fixed share of every hit, because no other blow is left to chance either.
- **Unit cards in two rows** ([HUD](hud.md#unit-cards)): Total War lines all cards up in one row and shows a portrait of the unit. Here melee and ranged units have a row each, and a card shows the unit's actual formation, so its shape and losses read without selecting it.
- **Action panel** ([HUD](hud.md#unit-actions)): Total War puts small icon buttons by the unit cards and names them in tooltips. Here the actions stand in their own panel at the bottom left, in a row per kind, with name and hotkey always shown, as in Age of Empires, so new players find them.
