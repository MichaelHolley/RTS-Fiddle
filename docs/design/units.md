# Units and soldiers

## Terms

- **Unit**: the selectable block (`Unit` entity: type, center, destination, facing, files × ranks). Selection, control groups and orders work on units, never on single soldiers.
- **Soldier**: one trooper (`Soldier` entity: its owning unit plus a fixed slot in the unit's formation).
- **Faction**: the side a unit fights for (`FactionId`), see [combat](combat.md).
- **Files** are columns and **ranks** are rows. The front rank's width is the **frontage**.

## Unit types

A unit type (`UnitTypeId`) has its stats in `UNIT_TYPES`: name, full-strength size, starting files, march speed, soldier model, soldier health, melee stats and, for ranged units, ranged stats. Each faction's starting army is its `army` in `FACTIONS`, front line first; both field `ARMY`. A battle can start with other armies through `BattleSetup`. A selection of mixed types moves each unit at its own speed, as in Total War without group lock.

- **Trooper**: ranged line infantry with a long, heavy laser rifle with a rectangular shaft. Standing still, soldiers stand side-on with the stock in the right shoulder and aim down the sights; on the move they run leaning forward with the rifle held across the chest in both hands.
- **Vanguard**: heavily armoured melee infantry with a lightning sword and a holo shield, both glowing in the [team color](#team-color). Slower than troopers because of the armour, with fewer soldiers per unit, deployed in the front line ahead of them. Tougher and far deadlier in melee than troopers, with no ranged attack.

## Team color

Each faction has one `color` in `FACTIONS`, and any color works: its soldiers' accent armor, its Vanguards' glow, its laser bolts and its side of the HUD all follow it.

- Every unit type wears the color on both pauldrons and on the helmet's crest, the parts seen best from a camera looking down. The Trooper also wears it on the cloth hanging from its belt, front and back. The rest of the armor stays white, so the accent stands out. A new unit type needs an accent of the same weight.
- Only those parts are colored, at every distance. Far soldiers don't take on more of the color, as the switch would show inside a unit.
- Greens and yellow-greens work but blend into the grass of some planets, and orange into lava and machine stripes, so they make poor team colors.
- The Vanguard's holo shield, sword and armor lights glow in the color too. The glow is always at full brightness, so a dark team color still shows.
