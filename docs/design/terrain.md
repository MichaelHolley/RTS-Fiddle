# Terrain

## Map

- The battlefield is a square `MAP_SIZE` metres across. The two armies deploy on opposite sides of the center (see [combat](combat.md)).
- Every load rolls a new map. The seed shows in the HUD beside the biome's name; open the page with `?seed=<number>` to replay a map. The seed also decides every random roll in the battle, so the same orders at the same moments play out the same way.
- Rolling hills (`TERRAIN`) alternate with flatter stretches, so a map has both high ground and open fields. The ground is levelled where the armies deploy and where buildings stand.
- Soldiers stand on the ground and march over hills at their normal speed. Slopes have no gameplay effect yet.
- The camera pans to the map edge, zooms out to `CAMERA.maxDistance`, and rises and falls with the ground under it. Clicks and drags land on the terrain surface under the pointer.

## Biomes

The seed picks one of the `BIOMES`: meadow, autumn, steppe or winter. A biome sets the paint, light, sky and haze, how hilly and wooded the land is, and which plants grow. They change how a map looks and how much open ground it has; none has rules of its own.

## River and road

- Many maps have a shallow river (`RIVER`) winding between the armies through a broad valley. Soldiers wade through it anywhere at their normal speed, so it never needs a bridge or pathfinding. In winter it is frozen.
- A road (`ROAD`) runs from one army's side to the other. It leads through the hamlet, if there is one, and crosses the river at a shallower ford. It is always free of obstacles, but gives no speed bonus.

## Landmarks

`SITE_TYPES` are placed between and beside the armies, to give a map places worth fighting over: a hamlet, a windmill, a ruined keep, a stone circle and a camp. Each map rolls which of them it has.

- The hamlet and the mill have farm fields (`FIELD`) lined with stone walls or fences, with gaps for units to file through. Crops don't block soldiers.
- Landmarks are obstacles and scenery only: soldiers cannot enter or climb buildings.

## Obstacles

- `PROP_TYPES` lists everything that stands on the ground. Each biome's `scatter` table says which of the wild ones grow in open ground, in forests and along the river. How props look is described in [art style](art-style.md).
- Trees, rocks and everything built are solid: soldiers cannot pass through them. Round things block a circle the size of their trunk or base. Houses, walls, fences, carts and fallen logs are long, and block their whole length.
- Grass, flowers, bushes, reeds, pebbles and crops are not solid.
- Obstacles stay at least `OBSTACLE_GAP` apart, wider than a soldier, so there is always a way between them and no dead ends.
- No obstacle stands within `DEPLOY_CLEAR_RADIUS` of either army's deployment center, so both start on open ground.

## Beyond the edge

The land goes on past the map edge (`BACKDROP`), with more woods and then mountains fading into haze, so the battlefield lies in a landscape instead of ending in nothing. It is scenery: orders and the camera stop at the map edge.

## Moving through obstacles

- Units march in a straight line to their destination; there is no pathfinding. Soldiers walk around obstacles in their way and rejoin their slot past them, so formations flow around rocks and through forests.
- Each soldier passes an obstacle on the side its slot lies on, so a formation parts around both sides of a rock instead of funnelling past one side in single file. If another obstacle blocks that way round, it turns further the same way, so it threads between trees instead of zigzagging against them.
- While a unit marches, soldiers whose slot is inside an obstacle don't hold the unit up: they walk around and rejoin once their slot comes out the other side. A few other stragglers don't hold it up either (see [formation](formation.md)).
- A long obstacle across a soldier's path is passed round whichever end makes the shorter way. A soldier sticks to the side it chose for a moment, so it doesn't dither between two obstacles.
- When a unit halts with slots inside an obstacle, those soldiers stand at the obstacle's edge nearest their slot.
- Soldiers already standing in a halted unit step aside for friends still walking to their places, so nobody is shut out behind a wall of comrades.
