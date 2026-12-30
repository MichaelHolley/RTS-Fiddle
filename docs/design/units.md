# Units and soldiers

## Terms

- **Unit**: the selectable block (`Unit` entity: type, center, destination, facing, files × ranks). Selection, control groups and orders work on units, never on single soldiers.
- **Soldier**: one trooper, or one walker with its crew (`Soldier` entity: its owning unit plus a fixed slot in the unit's formation).
- **Walker**: a soldier that is a machine on legs. Walkers fight alone, like Total War's single-entity monsters, or a few to a unit, like its monstrous cavalry.
- **Faction**: the side a unit fights for (`FactionId`), see [combat](combat.md).
- **Files** are columns and **ranks** are rows. The front rank's width is the **frontage**.

## Unit types

A unit type (`UnitTypeId`) has its stats in `UNIT_TYPES`: name, full-strength size, starting files, how far it [sees](fog-of-war.md), march speed, soldier model, body (size, spacing, turning), soldier health, melee stats, for ranged units ranged stats, and the [formations](formations.md) it is drilled in. Each faction's starting army is its `army` in `FACTIONS`, front line first; both field `ARMY`. A battle can start with other armies through `BattleSetup`. A selection of mixed types moves each unit at its own speed, as in Total War without group lock.

- **Trooper**: ranged line infantry with a long, heavy laser rifle with a rectangular shaft. Standing still, soldiers stand side-on with the stock in the right shoulder and aim down the sights; on the move they run leaning forward with the rifle held across the chest in both hands.
- **Vanguard**: heavily armoured melee infantry with a broad, oversized sword and a tall, curved Roman shield. Standing, soldiers brace behind the shield with the sword raised; on the move they hold it in front and the sword cocked back. Slower than troopers because of the armour, with fewer soldiers per unit, deployed in the front line ahead of them. Tougher and far deadlier in melee than troopers, with no ranged attack. Its shields let it form a [shield wall or a turtle](formations.md).
- **Outrider**: a pair of fast two-legged walkers, each about the height of two soldiers, ridden by a legionary in the open. Each has two cannons, one on either side, that fire together: fewer, much heavier bolts than a rifle's, from further away. Scouts that see further than anyone else (see [fog of war](fog-of-war.md)), and fire support that can keep its distance, each walker with a little less health than a whole Trooper unit. A pair beats a single Vanguard or Trooper unit that comes at it, but two overrun it. One pair stands on each flank of the ranged line, where Total War puts cavalry.
- **Colossus**: a huge six-legged walker, a troop block long and three soldiers high, with a gunner in the open behind a cannon as long as its hull. Every `interval` it fires one shell that explodes over a wide area (see [combat](combat.md#explosions)), from further away than anything else in the army. It takes the role of Total War's artillery: devastating against dense infantry, slow to move and turn, and helpless against enemies who get under the gun. It beats a Vanguard unit that charges it alone, but not two. One stands in the middle of the ranged line.

### Walkers

- A walker is too heavy to turn on the move: it turns on the spot, stepping around, before it walks, and turns its whole body to aim. It fires only once the target is ahead of it, within its `arc`.
- Its cannons keep firing while enemies are at its feet, and it stomps on them at the same time. Otherwise a single soldier touching it would silence it.
- Nobody on foot can shove one. Friends and enemies alike step around it (see [formation](formation.md#collisions)).
- It sidesteps trees, rocks and buildings while facing its way ahead. Only its middle keeps clear of them, like a soldier, so its hull may brush against them.

## Team color

Each faction has one `color` in `FACTIONS`, and any color works: its soldiers' accent armor, its laser bolts and its side of the HUD all follow it.

- Every unit type wears the color on both pauldrons and on the helmet's crest, the parts seen best from a camera looking down. It is also on the cloth hanging from the belt, front and back, and on a stripe down the Vanguard's shield, which hides the rest from the front. The rest of the armor stays white, so the accent stands out. The Outrider adds it to its thighs, cannons and control unit, and to a cloth behind the saddle, since players mostly see their army from behind. The Colossus wears it on the guards over its legs, along its back and on the gun. A new unit type needs an accent of the same weight.
- Only those parts are colored, at every distance. Far soldiers don't take on more of the color, as the switch would show inside a unit.
- Greens and yellow-greens work but blend into the grass of some planets, and orange into lava and machine stripes, so they make poor team colors.
