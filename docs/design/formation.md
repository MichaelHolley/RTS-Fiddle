# Formation movement

How units march and keep their ranks. The shield wall and the turtle have [their own page](formations.md).

- A unit marches as a block at its type's `speed` in `UNIT_TYPES`. Units given a move or frontage order together march at the slowest one's speed until their next order, so a mixed selection keeps its arrangement on the way and faster units don't run ahead of slower ones. Attack orders are per unit, so each attacker marches at its own speed. A soldier further than `UNIT_REFORM_DISTANCE` from its slot is a straggler. The unit only advances while no more than `UNIT_STRAGGLER_SHARE` of its soldiers straggle, so the formation waits to reform after a turn instead of stretching out, but a few soldiers caught on a rock or in a crowd don't halt the whole unit, as in Total War.
- Soldiers run to their slot at their unit's speed times `SOLDIER_CATCH_UP`, so they can catch up and heavy soldiers also run slower. Stragglers sprint at their own type's `speed` times `SOLDIER_SPRINT` instead, even in a unit that keeps pace with a slower one, so they rejoin quickly once free. They turn at their type's `turnSpeed`: toward the march direction while moving, toward the unit's facing once it stops.
- In a river, soldiers move at a share of these speeds (see [terrain](terrain.md#river-and-roads)). While more than `UNIT_STRAGGLER_SHARE` of a unit's soldiers wade, the whole unit slows down with them, so it crosses as one block and picks up speed once its last ranks climb the bank. Units ordered together don't wait for each other at a river.
- [Walkers](units.md#walkers) don't march as a block: each heads straight for its own place at the destination, at exactly its unit's speed, and the unit is always in the middle of its machines. One held up by trees or rocks doesn't stop the others; they form up again on arrival.
- Idle soldiers pushed more than `UNIT_DRIFT_DISTANCE` off their slot walk back.
- On a new order, the front ranks go to the soldiers already furthest forward along the new facing, left to right, so paths cross as little as possible. Soldiers keep that slot until the next order.

## Collisions

- Every body has a `radius`, and a long one a `halfLength` as well, which makes it an oval as long as its hull. Soldiers of the same unit keep both their radii apart.
- Soldiers of different friendly units only keep `FORMATION_SPACING / 2` apart, so they fit between each other's files and units can pass through one another, as in Total War.
- Enemy soldiers keep both their radii apart and push each other equally, so battle lines press against each other instead of passing through (see [combat](combat.md#melee)).
- Between friendly units, a marching unit has right of way over an idle one. Between two marching units, the lower unit id wins. The other soldier steps sideways off the path instead of being shoved ahead, and the marching soldier is not pushed at all. If stepping aside would put it inside an obstacle, both soldiers are pushed apart instead.
- A [walker](units.md#walkers) always has right of way over smaller bodies, moving or not, and is never pushed by them: friends step around it and enemies stop at its feet.
- Soldiers never enter obstacles; see [terrain](terrain.md#obstacles).
