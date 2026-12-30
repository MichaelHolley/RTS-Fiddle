# Combat

Two factions, listed in `FACTIONS`, deploy `ARMY_DISTANCE` apart on opposite sides of the map center, front lines facing each other. Each army deploys melee units in front and ranged units behind, as in Total War; a role with more than `DEPLOY_LINE_UNITS` units deploys in several even lines, so a large army stands as a deep block rather than one line across the map. Blue starts in front of the camera. The player commands one side at a time (see [controls](controls.md#sides)). Soldiers wear their faction's [team color](units.md#team-color) so the sides read apart.

## Health and casualties

- Every soldier has its unit type's `health`. A soldier at zero health dies and is removed.
- A unit in a fight doesn't rearrange when soldiers die: survivors keep their places and the gaps stay open. This holds for every unit type while the unit is in melee, firing, or targeted by a firing enemy unit, halted or marching. A new order still forms the unit up afresh.
- Once the fight ends, the survivors close ranks: the unit keeps its files and loses rear ranks, and its front rank holds its ground. Survivors keep their places; only the nearest soldiers, usually from the rear rank, step up to fill the gaps.
- A unit whose last soldier dies is gone, and drops out of selection and control groups.
- Units fight to the last soldier; there is no morale yet.

## Ranged fire

- Unit types with `ranged` stats (the Trooper, the Outrider and the Colossus) fire laser bolts in their faction's [team color](units.md#team-color).
- A unit fires only at enemies its side has [spotted](fog-of-war.md), and only while halted: at the unit it was ordered to attack (see [controls](controls.md#attack)) once that unit's center is within `range`, otherwise at the nearest enemy unit whose center is within `range`. Each soldier shoots once per `interval` (varied by `ATTACK_JITTER` so a unit doesn't fire in lockstep) at a random soldier of the target unit that is within its own `range`, turning to face it. One with several `muzzles` fires them all at once, each at a soldier of its own. A [walker](units.md#walkers) has to turn to its target before it can fire.
- A shot hits with chance `accuracy`. A hit takes `damage` when the bolt arrives; a miss lands within `LASER_MISS_SPREAD` of the target. Speed and size of the bolts belong to the unit type's `bolt`: the heavier the weapon, the thicker its bolts, so its fire stands out from rifle fire at any zoom.
- A soldier fighting in melee does not fire. A [walker](units.md#walkers) does both.
- A gun with a `minRange` can't point down at anything closer. It fires past enemies at its feet at whoever is far enough away, as Total War's artillery does.

### Explosions

- The shells of unit types with a `blast` explode where they land, hit or miss. Every enemy within the blast's `radius` takes damage, the full amount in the middle and less towards the edge. Whoever the shell hits directly takes the shot's `damage` on top, which makes it dangerous to walkers too.
- Friends are never hurt, like with every other shot.
- The gunner aims ahead of a marching unit, so walking straight on is no protection, but changing direction while the shell is in the air is.
- The bigger an explosion, the slower it plays out, which makes it look heavy rather than merely scaled up.
- An explosion shows whose it is: a white flash and fire in the [team color](units.md#team-color), then smoke and dirt in the colors of the planet's ground. The gun's muzzle flashes the same way.

The largest explosion is that of the [artillery strike](artillery.md), which no unit fires.

## Melee

- Enemy soldiers collide; they cannot pass through each other as friendly units do (see [formation](formation.md#collisions)).
- A soldier whose body is within `MELEE_REACH` of an enemy's strikes it once per its type's `melee.interval` for `melee.damage`. Every unit type fights in melee, ranged units included, but troopers are weak at it.
- A marching unit halts the moment its soldiers first touch the enemy, as a charge stops on impact in Total War. Ordering it away again disengages it: it marches off while soldiers in reach keep trading blows.
- Soldiers of a halted melee unit leave their slot to close with any enemy within `MELEE_SEEK_RADIUS` of it, so two blocks that meet break into a brawl. The radius is measured from the slot, so they never chase a fleeing enemy far from their unit. Once no enemy is near, they walk back to their slots.
- A halted melee unit with no attack order and no fight around it attacks the unit of the nearest [spotted](fog-of-war.md) enemy soldier within `MELEE_ENGAGE_RANGE` of its center, as if ordered to (see [controls](controls.md#attack)). So once it destroys the unit it faced, it moves straight on to the next enemy close by instead of standing idle. Any order the player gives takes over.
- Halted ranged units hold their slots and keep firing; only soldiers already in contact fight back.

Units in a [formation](formations.md) hold their slots instead of brawling, and don't attack on their own.

There are no attack, defence or charge stats yet; every blow lands, though the shields of a formation can soften it.
