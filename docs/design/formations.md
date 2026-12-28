# Battle formations

Some unit types are drilled in formations (`formations` in `UNIT_TYPES`): tight blocks that trade speed and hitting power for cover behind their shields. Each formation is an entry in `FORMATIONS`. The Vanguard has two, the shield wall and the turtle.

## Taking up a formation

- Every formation is a toggle in the [action panel](hud.md#unit-actions) with a key of its own. It applies to the selected units that are drilled in it; picking it again returns them to open order, and picking another one switches.
- Files and ranks move closer together to the formation's `spacing`. Everyone keeps their place in the block, and the unit carries on with its march or attack.
- A unit holds its formation until told otherwise: through orders, fights and casualties. A split unit's halves both keep it, and a joined unit takes that of the unit that absorbs the others.
- The unit marches at the formation's `pace`, and units ordered together with it slow down to match.

## Fighting in formation

- Soldiers keep their slots and fight only enemies who come within reach. They don't break into a brawl or go after enemies nearby by themselves, so a formation also works as Total War's guard mode. An attack order still sends the whole block at its target.
- They deal only the `strike` share of their melee damage.
- Shields take away a share of the damage from blows and bolts, for attackers within `arc` of the unit's front. On the march, the front is the way it walks. Soldiers who turn to fight an enemy on the flank don't turn the wall with them.
- Nothing stops an [explosion](combat.md#explosions), and it catches more soldiers the closer they stand.

## Shield wall

For holding a line. It takes the sting out of blows and bolts from ahead and hits nearly as hard as open order, so it beats an equal unit that charges it head-on. Its sides and rear are bare: the same unit wins by charging it from behind. Too slow to catch anyone.

## Turtle

For crossing open ground under fire. Shields on every side and overhead stop most of each bolt from any direction. Soldiers on the edges of a halted turtle face outward, and those inside hold up the roof. It can barely fight and its shields don't help against blows, so drop it before contact.

## Counters

| Formation   | Strong against         | Weak against                                      |
| ----------- | ---------------------- | ------------------------------------------------- |
| Shield wall | melee from the front   | flank and rear attacks, being outnumbered, shells |
| Turtle      | rifle and cannon bolts | any melee unit, shells                            |
| Open order  | weak or fleeing units  | massed fire on the approach                       |
