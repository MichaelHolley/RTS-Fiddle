# Terrain

## Map

- The battlefield is a square `MAP_SIZE` metres across. The two armies deploy on opposite sides of the center (see [combat](combat.md)).
- Every load rolls a new map. The seed shows in the HUD beside the planet's name; open the page with `?seed=<number>` to replay a map. The seed also decides every random roll in the battle, so the same orders at the same moments play out the same way.
- Rolling hills (`TERRAIN`) alternate with flatter stretches, so a map has both high ground and open fields. The ground is levelled where the armies deploy and where buildings stand.
- Soldiers stand on the ground, or on a bridge, and march over hills at their normal speed. Slopes don't slow or tire anyone, but hills block the view (see [fog of war](fog-of-war.md)).
- The camera pans to the map edge, zooms out to `CAMERA.maxDistance`, and rises and falls with the ground under it. Clicks and drags land on the terrain surface under the pointer.

## Planets

The seed picks one of the `PLANETS`; seeds 1 to 7 show them in this order. A planet sets the ground, light, sky, moons and haze, how hilly and wooded the land is, and what grows there. Planets change how a map looks and how much open ground it has; none has rules of its own.

- **Desert**: dunes under rust-red mesas, with rock spires, cacti and giant bones. No river.
- **Ice**: snowfields with blue crystal groves and a frozen river.
- **Volcanic**: dark basalt split by glowing cracks, a crusted lava river, and a volcano on the horizon.
- **Forest moon**: redwoods far taller than a soldier over ferns and fallen logs, under a gas giant.
- **Swamp**: giant mushrooms and stilt-rooted trees over glowing pods, along a murky river.
- **Prairie**: teal grass, coral and violet trees, and a ringed planet.
- **Salt**: a white crust with red soil under it, wherever it is cracked, steep or dug up, and red crystals.

On planets where no trees grow, rock spires, basalt columns or crystals stand as densely as a forest and slow a march the same way.

## River and roads

- Many maps have a shallow river (`RIVER`) winding through a broad valley. It takes one of four courses (`RIVER_COURSES`), so maps play and look different: across the battlefield between the armies, from corner to corner, down one flank, or lengthwise in a wide S around both armies. It never floods a deployment zone or a landmark.
- The planet decides what flows in it (`RIVER_TYPES`): water, ice or lava. Ice and lava have a crust that carries soldiers, and lava does no harm.
- Soldiers can cross a river anywhere, but wading slows them to its `pace`: water the most, then lava, then ice. That makes a river a line worth defending, since units in it stay under fire longer. How a whole unit slows down is described in [formation](formation.md).
- **Fords** are shallow places where the river costs only `RIVER.fordDrag` of its usual slowdown. Every river has at least one, wherever it runs, and no part of it on the map is far from a crossing (`RIVER.fordSpacing`). The river runs on through them, but it is paler there and breaks into rapids between stones, or carries a smoother crust on ice and lava. A worn track leads down to the water on both banks.
- **Bridges** (`BRIDGE`) carry some roads over the river. Units cross them at full speed, standing on the deck; soldiers beside the bridge wade. The ground rises to meet the deck and the road widens onto it. The sides of the deck don't block anyone, so soldiers can climb onto it or drop off it.
- Fords and bridges are wide enough for a unit at its starting width, and no obstacle stands on them or at their ends. A wider unit crosses with its outer files in the deep river. Units don't look for a crossing by themselves: the player sends them there.
- On volcanic maps, a lava river that runs towards the volcano wells up at its foot.
- Most maps have a paved road (`ROAD`) with light posts. It runs from one army to the other, from corner to corner or across the battlefield (`ROAD_COURSES`), and leads through the outpost, if there is one. On some maps a second road crosses it or forks off it, close to the outpost; a few maps have no road at all.
- Roads cross the river at a ford or on a bridge and never run along in it. Nothing but light posts stands beside them, but they give no speed bonus.

## Landmarks

`SITE_TYPES` are placed between and beside the armies, to give a map places worth fighting over. Each map rolls which of them it has:

- **Outpost**: habitats and hangars on a paved floor, with generators, fuel tanks and parked speeders.
- **Landing pad**: a shuttle inside a painted ring.
- **Relay**: a radar tower with a turning dish.
- **Crash site**: a starship broken open at the end of the trench it ploughed, among its engines and hull plates.
- **Old battlefield**: fallen walkers between scorched barricades.
- **Monoliths**: a ring of black slabs with glowing glyphs.
- **Firebase**: gun turrets behind a ring of barricades.

The outpost and the relay have fields (`FIELD`) behind laser fences, with gaps for units to file through. A field holds a solar array, whose panels block soldiers, or crops, which don't, depending on the planet's `fields`.

Landmarks are obstacles and scenery only: soldiers cannot enter buildings or use barricades as cover, turrets don't fire, and laser fences don't burn.

## Obstacles

- `PROP_TYPES` lists everything that stands on the ground. Each planet's `scatter` table says which of the wild ones stand in open ground, in forests and along the river. How props look is described in [art style](art-style.md).
- Trees, giant mushrooms, rocks, crystals and everything built are solid: soldiers cannot pass through them. Round things block a circle the size of their trunk or base. Buildings, wrecks, vehicles, fences, barricades, solar panels and fallen logs are long, and block their whole length.
- Grass, ferns, flowers, bushes, reeds, glow pods, pebbles and crops are not solid.
- Obstacles stay at least `OBSTACLE_GAP` apart, wider than a soldier, so there is always a way between them and no dead ends.
- No obstacle stands within `DEPLOY_CLEAR_RADIUS` of either army's deployment center, so both start on open ground.

## Beyond the edge

The land goes on past the map edge (`BACKDROP`), with more woods and then mountains fading into haze, and the planet's moons low above them, so the battlefield lies in a landscape instead of ending in nothing. It is scenery: orders and the camera stop at the map edge.

## Moving through obstacles

- Units march in a straight line to their destination; there is no pathfinding. Soldiers walk around obstacles in their way and rejoin their slot past them, so formations flow around rocks and through forests.
- Each soldier passes an obstacle on the side its slot lies on, so a formation parts around both sides of a rock instead of funnelling past one side in single file. If another obstacle blocks that way round, it turns further the same way, so it threads between trees instead of zigzagging against them. If that would mean turning back, it takes the other side.
- While a unit marches, soldiers whose slot is inside an obstacle don't hold the unit up: they walk around and rejoin once their slot comes out the other side. A few other stragglers don't hold it up either (see [formation](formation.md)).
- A long obstacle across a soldier's path is passed round whichever end makes the shorter way. A soldier sticks to the side it chose for a moment, so it doesn't dither between two obstacles.
- When a unit halts with slots inside an obstacle, those soldiers stand at the obstacle's edge nearest their slot.
- Soldiers already standing in a halted unit step aside for friends still walking to their places, so nobody is shut out behind a wall of comrades. Two soldiers who meet head-on on the way to their places pass each other too.
