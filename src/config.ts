export interface MeleeStats {
  /** Health taken from the enemy soldier per blow. */
  damage: number
  /** Seconds between blows. */
  interval: number
}

/** A laser bolt as it flies and looks. */
export interface BoltType {
  /** Metres per second. */
  speed: number
  /** Metres from the bolt's head to its tail. */
  length: number
  /** Screen pixels; thicker bolts never get thinner than this when zoomed out. */
  width: number
  /** Metres across, for bolts big enough to show their size up close. */
  thickness?: number
}

/** An explosion, which hurts every enemy around it. */
export interface BlastStats {
  /** Metres it reaches. */
  radius: number
  /** Health taken in the middle; it falls off to nothing at `radius`. */
  damage: number
}

export interface RangedStats {
  /** Metres from a soldier to the enemy soldier it fires at. */
  range: number
  /** Health taken from the enemy soldier per hit. */
  damage: number
  /** Seconds between shots. */
  interval: number
  /** Chance from 0 to 1 that a shot hits. */
  accuracy: number
  bolt: BoltType
  /** For shells that explode where they land, on top of `damage` to whoever they hit directly. */
  blast?: BlastStats
  /** Metres within which it can't fire, because the gun can't point down that far. */
  minRange?: number
  /** Where bolts leave the soldier, in metres to its right, up and forward. All of them fire at once, each at its own target. */
  muzzles: readonly (readonly [number, number, number])[]
  /** Radians either side of straight ahead it can fire in. Without one it fires at once and turns to its target meanwhile. */
  arc?: number
}

/** What one soldier or machine takes up on the battlefield, and how it moves. */
export interface Body {
  /** Metres from its center that others are kept out of. Obstacles only keep out `SOLDIER_RADIUS`: legs step around trees. */
  radius: number
  /** Metres its middle line reaches ahead of and behind its center, for long bodies; `radius` is measured from that line. */
  halfLength?: number
  /** Metres above the ground of its middle, which bolts aim at and clicks hit. */
  centerHeight: number
  /** Metres between neighbouring files and ranks of its unit. */
  spacing: Spacing
  /** Radians per second it can turn. */
  turnSpeed: number
  /** A heavy machine: it turns on the spot before it walks, and lighter bodies make way for it. */
  walker?: boolean
  /** Metres it covers in one loop of its run animation. */
  cycleLength: number
}

export interface Spacing {
  files: number
  ranks: number
}

/** A drill a unit holds until told otherwise. It trades speed and hitting power for cover behind its shields. */
export interface FormationType {
  name: string
  /** Metres between neighbouring files and ranks; two bodies need `SOLDIER_RADIUS * 2`. */
  spacing: Spacing
  /** Share of its speed the unit keeps. */
  pace: number
  /** Share of their melee damage its soldiers still deal. */
  strike: number

  shields: {
    /** Radians either side of the unit's front they cover; `Math.PI` is all round. */
    arc: number
    /** Share of the damage they take away, from 0 to 1. Nothing stops an explosion. */
    melee: number
    bolts: number
  }
  /**
   * Soldiers inside the block raise their shields overhead, and those on its edges turn theirs outward while it stands.
   * The models of units drilled in it need the `cover` poses, see `docs/pipeline/soldier-model.md`.
   */
  roof?: boolean
}

export const FormationId = { ShieldWall: 0, Turtle: 1 } as const
export type FormationId = (typeof FormationId)[keyof typeof FormationId]

export const FORMATIONS: Record<FormationId, FormationType> = {
  [FormationId.ShieldWall]: {
    name: 'Shield wall',
    spacing: { files: 1.1, ranks: 1.2 },
    pace: 0.6,
    strike: 0.9,
    shields: { arc: Math.PI / 3, melee: 0.6, bolts: 0.5 },
  },

  [FormationId.Turtle]: {
    name: 'Turtle',
    spacing: { files: 1.1, ranks: 1.1 },
    pace: 0.5,
    strike: 0.4,
    shields: { arc: Math.PI, melee: 0, bolts: 0.75 },
    roof: true,
  },
}

export interface UnitType {
  name: string
  /** Soldiers in a full-strength unit. */
  size: number
  startFiles: number

  /** Metres its soldiers see, unless a hill is in the way; further than any of them shoots. */
  sight: number
  /** Metres per second the unit marches as a block. */
  speed: number
  /** GLB of the soldier's baked frames, see `docs/pipeline/soldier-model.md`. */
  model: string

  body: Body
  /** Health of one soldier. */
  health: number
  melee: MeleeStats
  /** Present on unit types that fire lasers. */
  ranged?: RangedStats
  /** The formations it is drilled in. */
  formations?: readonly FormationId[]
}

/** Radius of a soldier on foot, and of what every body keeps clear of obstacles. */
export const SOLDIER_RADIUS = 0.5
export const FORMATION_SPACING = 1.5

const SOLDIER_BODY: Body = {
  radius: SOLDIER_RADIUS,
  centerHeight: 0.9,
  spacing: { files: FORMATION_SPACING, ranks: FORMATION_SPACING },
  turnSpeed: Math.PI * 3,
  cycleLength: 3,
}

export const UnitTypeId = { Trooper: 0, Vanguard: 1, Outrider: 2, Colossus: 3 } as const
export type UnitTypeId = (typeof UnitTypeId)[keyof typeof UnitTypeId]

export const UNIT_TYPES: Record<UnitTypeId, UnitType> = {
  [UnitTypeId.Trooper]: {
    name: 'Trooper',
    size: 50,
    startFiles: 10,
    sight: 140,
    speed: 5,
    model: '/models/trooper_v2.glb',
    body: SOLDIER_BODY,
    health: 30,
    melee: { damage: 4, interval: 1.5 },
    ranged: {
      range: 60,
      damage: 10,
      interval: 2.5,
      accuracy: 0.4,
      bolt: { speed: 90, length: 2.5, width: 3 },
      muzzles: [[0, 1.43, 0]],
    },
  },

  [UnitTypeId.Vanguard]: {
    name: 'Vanguard',
    size: 40,
    startFiles: 10,
    sight: 120,
    speed: 4,
    model: '/models/vanguard_v2.glb',
    body: SOLDIER_BODY,
    health: 60,
    melee: { damage: 12, interval: 1.2 },
    formations: [FormationId.ShieldWall, FormationId.Turtle],
  },

  [UnitTypeId.Outrider]: {
    name: 'Outrider',
    size: 2,
    startFiles: 2,
    sight: 200,
    speed: 7,
    model: '/models/outrider.glb',
    body: {
      radius: 1,
      centerHeight: 1.9,
      spacing: { files: 4, ranks: 4.5 },
      turnSpeed: 2.5,
      walker: true,
      cycleLength: 4.5,
    },
    health: 1200,
    melee: { damage: 30, interval: 1.5 },
    ranged: {
      range: 75,
      damage: 60,
      interval: 3,
      accuracy: 0.75,
      bolt: { speed: 75, length: 3.5, width: 5, thickness: 0.28 },
      muzzles: [
        [-0.8, 2.16, 1.1],
        [0.8, 2.16, 1.1],
      ],
      arc: 0.12,
    },
  },

  [UnitTypeId.Colossus]: {
    name: 'Colossus',
    size: 1,
    startFiles: 1,
    sight: 140,
    speed: 3,
    model: '/models/colossus.glb',
    body: {
      radius: 2.4,
      halfLength: 2.8,
      centerHeight: 2.9,
      spacing: { files: 6.5, ranks: 11.5 },
      turnSpeed: 0.7,
      walker: true,
      cycleLength: 4,
    },
    health: 5000,
    melee: { damage: 60, interval: 1.5 },
    ranged: {
      range: 100,
      minRange: 14,
      damage: 500,
      blast: { radius: 5, damage: 100 },
      interval: 10,
      accuracy: 0.6,
      bolt: { speed: 60, length: 4.5, width: 7, thickness: 0.7 },
      muzzles: [[0, 4.46, 5.6]],
      arc: 0.06,
    },
  },
}

/** The starting army both factions field: 500 soldiers on foot, a pair of Outriders on either end of the ranged line and a Colossus in its middle. */
export const ARMY: readonly UnitTypeId[] = [
  ...Array<UnitTypeId>(5).fill(UnitTypeId.Vanguard),
  UnitTypeId.Outrider,
  ...Array<UnitTypeId>(3).fill(UnitTypeId.Trooper),
  UnitTypeId.Colossus,
  ...Array<UnitTypeId>(3).fill(UnitTypeId.Trooper),
  UnitTypeId.Outrider,
]

/** Most units side by side in one deployment line; a longer run of melee or ranged units deploys in several lines. */
export const DEPLOY_LINE_UNITS = 10

export interface Faction {
  name: string
  /** Units deployed at start unless `BattleSetup` says otherwise, in deployment order: the front line first. */
  army: readonly UnitTypeId[]
  /** Team color as sRGB hex: the soldiers' accent armor, laser bolts and HUD. */
  color: number
}

export const FactionId = { Blue: 0, Red: 1 } as const
export type FactionId = (typeof FactionId)[keyof typeof FactionId]

/** The two sides; the player commands one at a time, see `Commander`. Blue deploys in front of the starting camera. */
export const FACTIONS: Record<FactionId, Faction> = {
  [FactionId.Blue]: { name: 'Blue', army: ARMY, color: 0x4da6ff },
  [FactionId.Red]: { name: 'Red', army: ARMY, color: 0xff3b30 },
}

/** The strike each side can call down anywhere on the map. It comes from no unit, so it has no range and can't be destroyed. */
export const ARTILLERY = {
  /** Seconds from one call to the next. */
  cooldown: 60,
  blast: { radius: 12, damage: 120 } satisfies BlastStats,
  bolt: { speed: 80, length: 14, width: 9, thickness: 1.4 } satisfies BoltType,
  /** Metres from its target to where the shell appears, along x, up and along z. With the bolt's speed it sets the time to get away. */
  from: [40, 230, 60] as const,
}

/** How both sides look for each other; how far a soldier sees is its unit type's `sight`. */
export const SIGHT = {
  /** Metres across the squares of ground that are in sight or not as a whole. */
  cellSize: 8,
  /** Metres within which hills hide nothing, so nobody is surprised by enemies at their feet. */
  near: 30,
  /** Metres above the ground that has to be in view for someone there to be seen: about the height of a soldier. */
  targetHeight: 1.8,
  /** Metres between the soldiers who look out for a unit; the rest of it would see the same. */
  lookoutSpacing: 20,
  /** Seconds between looks. */
  interval: 0.25,
  /** Seconds a unit stays in sight after it was last seen or fired, so it doesn't flicker along the crest of a hill. */
  linger: 3,
}

/** Metres between the two armies' centers at deployment. */
export const ARMY_DISTANCE = 400

export const UNIT_MIN_FILES = 4
/** Fewest files a unit takes in a frontage line shared with other units; a shorter drag wraps units into more lines. */
export const UNIT_WRAP_FILES = 8
export const UNIT_SPLIT_MIN_SOLDIERS = 9
export const UNIT_GAP = 3
/** Metres between the melee line's and the ranged line's footprints on a frontage order. */
export const UNIT_LINE_GAP = 4
export const UNIT_REFORM_DISTANCE = 2
/** Fraction of a unit's soldiers that may straggle beyond `UNIT_REFORM_DISTANCE` without halting the unit. */
export const UNIT_STRAGGLER_SHARE = 0.15
export const UNIT_DRIFT_DISTANCE = 0.75

/** Soldier run speed as a multiple of its unit's `speed`; above 1 so soldiers can catch up with their slots. */
export const SOLDIER_CATCH_UP = 1.2
/** Run speed multiple for a soldier further than `UNIT_REFORM_DISTANCE` from its slot, so stragglers rejoin quickly. */
export const SOLDIER_SPRINT = 1.6

/** Both detail distances grow with the size of the body, as a big machine fills as many pixels from further away. */
export const SOLDIER_LOD_DISTANCE = 35
/** Metres from the camera beyond which soldiers show the cheapest `far_` frames; a soldier there is ~30 px tall. */
export const SOLDIER_FAR_DISTANCE = 80

export const RUN_CYCLE_JITTER = 0.15
export const RUN_MIN_SPEED = 1

/** Metres beyond body contact a soldier's melee blows reach. */
export const MELEE_REACH = 0.6
/** Metres from its slot a halted melee soldier looks for an enemy to close with. */
export const MELEE_SEEK_RADIUS = 5
/** Metres from its center a halted melee unit with no orders looks for an enemy soldier to attack. */
export const MELEE_ENGAGE_RANGE = 20

/** Fraction of its `range` a ranged unit closes to on an attack order, so a target edging back stays in range. */
export const ATTACK_APPROACH = 0.9
/** Each blow or shot waits its interval times a random factor within ±this, so soldiers don't act in lockstep. */
export const ATTACK_JITTER = 0.25
/** Metres a missed laser bolt lands off its target. */
export const LASER_MISS_SPREAD = 2.5

export const MAP_SIZE = 800

/** Procedural elevation, generated from `BattleSetup.seed`; each planet scales its relief. */
export const TERRAIN = {
  /** Metres between heightmap samples. */
  cellSize: 2,
  /** Metres from a typical valley floor to a typical hilltop. */
  relief: 40,
  /** Metres across the largest hills. */
  wavelength: 320,
  octaves: 5,
  /** Metres noise pushes hills sideways, so ridges bend instead of being round lumps. */
  warp: 45,

  /** Metres around each army's deployment center that are levelled, and where the levelling has faded out. */
  deployLevel: [50, 150] as const,

  /** Pixels per side of the ground color texture; each pixel shows as a crisp square on the ground. */
  textureSize: 1024,
}

/** The land beyond the playable map: scenery that soldiers and orders cannot reach. */
export const BACKDROP = {
  /** Metres the land goes on past each map edge. */
  reach: 900,
  /** Metres past the edge where mountains start to rise, beyond where the camera can go, and where they reach full height. */
  mountains: [170, 850] as const,
  /** Metres past the edge that trees still grow. */
  treeReach: 260,
  /** Pixels per side of its ground color texture. */
  textureSize: 512,
}

/** One way a river or road can run across the map. Every map mirrors it at random. */
export interface CourseType {
  /** How often it is picked, relative to the others. */
  weight: number
  /** Radians it is turned away from the line between the armies. */
  turn: readonly [number, number]
  /** Metres it passes beside the map center. */
  offset: readonly [number, number]
  /** Metres it bends to either side. */
  meander: readonly [number, number]
  /** Metres it swings out around the armies, passing one on its left and the other on its right. */
  swing?: readonly [number, number]
}

/** A river soldiers wade through anywhere, but faster at its fords. */
export const RIVER = {
  /** Metres from the middle of the river to its bank, and the share it widens and narrows by. */
  halfWidth: 7,
  widthVariation: 0.4,
  /** Metres of water in the middle of a ford. */
  fordDepth: 0.2,
  /** Metres from the middle of a ford to its sides, wide enough for a unit at its `startFiles`. */
  fordHalfWidth: 9,
  /** Share of the river's slowdown left at a ford (see `RiverType.pace`). */
  fordDrag: 0.35,
  /** Farthest any part of the river lies from a ford or bridge, in metres. */
  fordSpacing: 210,
  /** Metres from the bank over which the valley climbs back to the surrounding hills. */
  valley: 90,
  /** Metres from one bend to the next. */
  wavelength: 240,
}

/** A river that would flood a deployment zone is rolled again, so wide ranges are safe here. */
export const RIVER_COURSES: readonly CourseType[] = [
  // Across the battlefield, between the armies.
  { weight: 3, turn: [1.25, 1.57], offset: [0, 50], meander: [20, 80] },
  // From corner to corner, still between the armies.
  { weight: 3, turn: [0.8, 1.1], offset: [0, 20], meander: [15, 50] },
  // Down one flank.
  { weight: 2, turn: [0, 0.2], offset: [170, 250], meander: [20, 60] },
  // Lengthwise, winding around both armies and through the middle.
  { weight: 2, turn: [0, 0.1], offset: [0, 15], meander: [10, 30], swing: [145, 175] },
]

export interface RiverType {
  /** Metres from the surface to the bed in the middle; soldiers walk on the bed, or on the crust of ice and lava. */
  depth: number
  /** Share of their speed soldiers keep crossing it away from fords and bridges. */
  pace: number
  /** Metres per second its surface drifts. */
  flow: number
  opacity: number
  /** How far its color turns into that of its bed at a ford, from 0 to 1: enough to find it, but still the same river. */
  clarity: number
  /** A crust split by cracks in the `foam` color, instead of open water with streaks of foam. */
  cracked: boolean
  /** How brightly the `foam` color glows, from 0 to 1. */
  glow: number
}

export const RiverTypeId = { Water: 0, Ice: 1, Lava: 2 } as const
export type RiverTypeId = (typeof RiverTypeId)[keyof typeof RiverTypeId]

export const RIVER_TYPES: Record<RiverTypeId, RiverType> = {
  [RiverTypeId.Water]: { depth: 0.75, pace: 0.5, flow: 1.3, opacity: 0.72, clarity: 0.22, cracked: false, glow: 0 },
  [RiverTypeId.Ice]: { depth: 0.2, pace: 0.7, flow: 0, opacity: 0.9, clarity: 0.5, cracked: true, glow: 0 },
  [RiverTypeId.Lava]: { depth: 0.2, pace: 0.6, flow: 0.15, opacity: 1, clarity: 0.5, cracked: true, glow: 1 },
}

export const ROAD = {
  halfWidth: 2.6,
  /** Metres from one bend to the next. */
  wavelength: 260,
  /** Metres between the light posts along it. */
  beaconSpacing: 38,

  /** Chance from 0 to 1 that a map has a road, that a second one meets it, and that the second ends where they meet. */
  chance: 0.88,
  junctionChance: 0.45,
  forkChance: 0.5,
  /** Metres the second road bends to either side. */
  branchMeander: [10, 40] as const,
  /** Most metres of a road that may lie in the river. */
  maxFord: 50,
}

/** A road that would run along in the river is rolled again. With an outpost on the map, it leads there instead of `offset`. */
export const ROAD_COURSES: readonly CourseType[] = [
  // From one army to the other.
  { weight: 2, turn: [0, 0.2], offset: [0, 70], meander: [10, 45] },
  // From corner to corner.
  { weight: 3, turn: [0.4, 1.1], offset: [0, 70], meander: [10, 45] },
  // Across the battlefield, between the armies.
  { weight: 2, turn: [1.25, 1.57], offset: [0, 70], meander: [10, 45] },
]

/** Bridges that carry a road over the river; units cross them at full speed. */
export const BRIDGE = {
  /** Chance from 0 to 1 that a place where a road crosses the river gets one instead of a ford. */
  chance: 0.5,
  /** Metres from the middle of the deck to its sides, wide enough for a unit at its `startFiles`. */
  halfWidth: 7.75,
  /** Metres of raised ground that lead up to the deck at each end. */
  ramp: 16,
  /** Metres from one end to the other, ramps included; a longer way over the river stays a ford. */
  maxLength: 76,
  /** Metres the ends of the deck lie above the water, and its middle above its ends. */
  clearance: 2.3,
  rise: 0.5,
}

/** Solar arrays and crop beds around a site that has them. */
export const FIELD = {
  /** Metres along and across the rows. */
  length: [34, 48] as const,
  width: [22, 32] as const,
  /** Metres from the site's edge to a field's center. */
  distance: [22, 60] as const,
  /** Metres between crop rows, and between plants in a row. */
  rowSpacing: 2.2,
  plantSpacing: 1.7,
  /** Metres between rows of solar panels, and between panels in a row; units file through both. */
  panelRowSpacing: 6.5,
  panelGap: 2,
  /** Chance each stretch of a field's border has its fence. */
  borderChance: 0.7,
  /** Metres between border pieces, so units can file into the field. */
  borderGap: 2.5,
}

/**
 * Forests grow where a noise field of this wavelength rises above the planet's `forestThreshold` (-1 to 1). On barren
 * planets a forest is a field of rock spires, basalt or crystals.
 */
export const FOREST = { wavelength: 220 }

/** Minimum clear gap between obstacles, wider than a soldier so no two obstacles form a dead end. */
export const OBSTACLE_GAP = SOLDIER_RADIUS * 2 + 0.4

/** No obstacles within this many metres of either army's deployment center. */
export const DEPLOY_CLEAR_RADIUS = 100

export const PropId = {
  Boulder: 0,
  Rock: 1,
  Spire: 2,
  Basalt: 3,
  Crystal: 4,
  Vent: 5,
  Bones: 6,

  Redwood: 7,
  Pine: 8,
  Oak: 9,
  Birch: 10,
  Gnarltree: 11,
  Mushroom: 12,
  Cactus: 13,
  DeadTree: 14,
  Log: 15,

  Habitat: 16,
  Hangar: 17,
  Radar: 18,
  Generator: 19,
  Condenser: 20,
  FuelTank: 21,
  Crates: 22,
  SolarPanel: 23,
  LaserFence: 24,
  Beacon: 25,

  Shuttle: 26,
  Speeder: 27,
  Turret: 28,
  Barricade: 29,

  WreckHull: 30,
  WreckEngine: 31,
  HullPlate: 32,
  WalkerWreck: 33,
  Monolith: 34,
  Altar: 35,

  Grass: 36,
  Flowers: 37,
  Bush: 38,
  Fern: 39,
  Reeds: 40,
  Pebbles: 41,
  Shards: 42,
  GlowPod: 43,
  Grain: 44,
  Podplant: 45,
} as const
export type PropId = (typeof PropId)[keyof typeof PropId]

export interface PropType {
  name: string
  /** Random size range the mesh and its collision shape are scaled by. */
  scale: readonly [number, number]
  /**
   * What soldiers cannot enter, in mesh units: everything within `radius` of a line reaching `halfLength` either way
   * along the mesh's x axis, or a plain circle without a `halfLength`. Without `solid` soldiers walk through the prop.
   */
  solid?: { radius: number; halfLength?: number }
  /** Too small for its shadow to be worth drawing. */
  shadowless?: boolean
}

/** Plants and rocks are modelled one unit in collision radius; everything built is modelled in metres. */
export const PROP_TYPES: Record<PropId, PropType> = {
  [PropId.Boulder]: { name: 'Boulder', scale: [1.8, 3.5], solid: { radius: 1 } },
  [PropId.Rock]: { name: 'Rock', scale: [0.5, 1.2], solid: { radius: 1 } },
  [PropId.Spire]: { name: 'Rock spire', scale: [1.5, 2.8], solid: { radius: 1 } },
  [PropId.Basalt]: { name: 'Basalt columns', scale: [1.2, 2.4], solid: { radius: 1 } },
  [PropId.Crystal]: { name: 'Crystal', scale: [0.9, 1.9], solid: { radius: 1 } },
  [PropId.Vent]: { name: 'Vent', scale: [1, 1.7], solid: { radius: 1 } },
  [PropId.Bones]: { name: 'Giant bones', scale: [0.9, 1.3], solid: { radius: 1.7, halfLength: 3.2 } },

  [PropId.Redwood]: { name: 'Redwood', scale: [0.65, 0.95], solid: { radius: 1 } },
  [PropId.Pine]: { name: 'Pine', scale: [0.25, 0.4], solid: { radius: 1 } },
  [PropId.Oak]: { name: 'Oak', scale: [0.3, 0.45], solid: { radius: 1 } },
  [PropId.Birch]: { name: 'Birch', scale: [0.2, 0.3], solid: { radius: 1 } },
  [PropId.Gnarltree]: { name: 'Gnarltree', scale: [0.4, 0.65], solid: { radius: 1 } },
  [PropId.Mushroom]: { name: 'Giant mushroom', scale: [0.4, 0.8], solid: { radius: 1 } },
  [PropId.Cactus]: { name: 'Cactus', scale: [0.35, 0.55], solid: { radius: 1 } },
  [PropId.DeadTree]: { name: 'Dead tree', scale: [0.25, 0.4], solid: { radius: 1 } },
  [PropId.Log]: { name: 'Log', scale: [0.3, 0.42], solid: { radius: 1, halfLength: 5 } },

  [PropId.Habitat]: { name: 'Habitat', scale: [0.95, 1.1], solid: { radius: 2.7, halfLength: 1.6 } },
  [PropId.Hangar]: { name: 'Hangar', scale: [0.95, 1.05], solid: { radius: 3.2, halfLength: 2.9 } },
  [PropId.Radar]: { name: 'Radar tower', scale: [1, 1.15], solid: { radius: 2.6 } },
  [PropId.Generator]: { name: 'Generator', scale: [0.95, 1.1], solid: { radius: 1.7 } },
  [PropId.Condenser]: { name: 'Condenser', scale: [0.9, 1.15], solid: { radius: 0.8 } },
  [PropId.FuelTank]: { name: 'Fuel tank', scale: [1.1, 1.6], solid: { radius: 1 } },
  [PropId.Crates]: { name: 'Crates', scale: [0.95, 1.1], solid: { radius: 0.95, halfLength: 0.6 } },
  [PropId.SolarPanel]: { name: 'Solar panel', scale: [1, 1], solid: { radius: 0.9, halfLength: 1.7 } },
  [PropId.LaserFence]: { name: 'Laser fence', scale: [1, 1], solid: { radius: 0.2, halfLength: 2.5 } },
  [PropId.Beacon]: { name: 'Beacon', scale: [1, 1], solid: { radius: 0.3 } },

  [PropId.Shuttle]: { name: 'Shuttle', scale: [1, 1], solid: { radius: 2.5, halfLength: 3 } },
  [PropId.Speeder]: { name: 'Speeder', scale: [0.95, 1.1], solid: { radius: 0.95, halfLength: 1.2 } },
  [PropId.Turret]: { name: 'Turret', scale: [1, 1.1], solid: { radius: 1.7 } },
  [PropId.Barricade]: { name: 'Barricade', scale: [0.95, 1.05], solid: { radius: 0.55, halfLength: 1.9 } },

  [PropId.WreckHull]: { name: 'Starship wreck', scale: [1, 1.1], solid: { radius: 3, halfLength: 4.6 } },
  [PropId.WreckEngine]: { name: 'Starship engine', scale: [0.9, 1.1], solid: { radius: 1.8 } },
  [PropId.HullPlate]: { name: 'Hull plate', scale: [0.8, 1.2], solid: { radius: 0.5, halfLength: 1.4 } },
  [PropId.WalkerWreck]: { name: 'Walker wreck', scale: [0.95, 1.1], solid: { radius: 2.4, halfLength: 2.2 } },
  [PropId.Monolith]: { name: 'Monolith', scale: [0.85, 1.15], solid: { radius: 0.9 } },
  [PropId.Altar]: { name: 'Altar', scale: [1, 1], solid: { radius: 1.3 } },

  [PropId.Grass]: { name: 'Grass', scale: [0.7, 1.4], shadowless: true },
  [PropId.Flowers]: { name: 'Flowers', scale: [0.8, 1.3], shadowless: true },
  [PropId.Bush]: { name: 'Bush', scale: [0.7, 1.4] },
  [PropId.Fern]: { name: 'Fern', scale: [0.8, 1.6], shadowless: true },
  [PropId.Reeds]: { name: 'Reeds', scale: [0.8, 1.3], shadowless: true },
  [PropId.Pebbles]: { name: 'Pebbles', scale: [0.7, 1.5], shadowless: true },
  [PropId.Shards]: { name: 'Crystal shards', scale: [0.6, 1.3], shadowless: true },
  [PropId.GlowPod]: { name: 'Glow pod', scale: [0.7, 1.4], shadowless: true },
  [PropId.Grain]: { name: 'Grain', scale: [0.85, 1.1], shadowless: true },
  [PropId.Podplant]: { name: 'Podplant', scale: [0.8, 1.2], shadowless: true },
}

export interface SitePart {
  prop: PropId
  count: readonly [number, number]
  /** Metres from the site's center; pieces spread evenly around it. */
  distance: readonly [number, number]
  /** Which way pieces look: at the site's center by default, away from it, anywhere, or the way the site itself faces. */
  facing?: 'outward' | 'anywhere' | 'site'
}

export interface SiteType {
  name: string
  /** Chance from 0 to 1 that a map has one. */
  chance: number
  /** Metres it stands to the side of the line between the armies. */
  offset: readonly [number, number]
  /** Metres from its center that are levelled and kept free of scattered props. */
  radius: number

  /** What covers its ground, and how completely, from 0 to 1. */
  floor: 'paved' | 'dirt' | 'scorch'
  covered: number
  /** Metres from the center to the ring painted around a landing pad. */
  pad?: number
  /** Metres of ground a crashing ship ploughed up behind it. */
  skid?: number

  /** Most fields laid out around it. */
  fields: number
  /** What the edges of its fields are lined with. */
  border?: PropId
  /** Placed in order: earlier parts claim space first. */
  parts: readonly SitePart[]
}

export const SiteId = {
  Outpost: 0,
  LandingPad: 1,
  Relay: 2,
  CrashSite: 3,
  Battlefield: 4,
  Monoliths: 5,
  Firebase: 6,
} as const
export type SiteId = (typeof SiteId)[keyof typeof SiteId]

/** Landmarks worth fighting around. */
export const SITE_TYPES: Record<SiteId, SiteType> = {
  [SiteId.Outpost]: {
    name: 'Outpost',
    chance: 0.85,
    offset: [25, 120],
    radius: 38,
    floor: 'paved',
    covered: 0.95,
    fields: 4,
    border: PropId.LaserFence,
    parts: [
      { prop: PropId.Condenser, count: [1, 1], distance: [0, 2] },
      { prop: PropId.Habitat, count: [5, 7], distance: [15, 25] },
      { prop: PropId.Hangar, count: [1, 2], distance: [27, 32] },
      { prop: PropId.Generator, count: [1, 2], distance: [24, 33] },
      { prop: PropId.FuelTank, count: [3, 5], distance: [20, 34], facing: 'anywhere' },
      { prop: PropId.Crates, count: [4, 6], distance: [9, 32], facing: 'anywhere' },
      { prop: PropId.Speeder, count: [2, 3], distance: [8, 28], facing: 'anywhere' },
      { prop: PropId.LaserFence, count: [9, 12], distance: [34, 37] },
      { prop: PropId.Condenser, count: [2, 4], distance: [26, 36], facing: 'anywhere' },
      { prop: PropId.Beacon, count: [4, 5], distance: [11, 14] },
    ],
  },
  [SiteId.LandingPad]: {
    name: 'Landing pad',
    chance: 0.6,
    offset: [40, 240],
    radius: 22,
    floor: 'paved',
    covered: 1,
    pad: 13,
    fields: 0,
    parts: [
      { prop: PropId.Shuttle, count: [1, 1], distance: [0, 0], facing: 'site' },
      { prop: PropId.Beacon, count: [8, 8], distance: [15, 15] },
      { prop: PropId.FuelTank, count: [2, 3], distance: [18, 20], facing: 'anywhere' },
      { prop: PropId.Crates, count: [3, 5], distance: [17, 20], facing: 'anywhere' },
      { prop: PropId.Speeder, count: [1, 1], distance: [17, 19] },
    ],
  },
  [SiteId.Relay]: {
    name: 'Relay',
    chance: 0.6,
    offset: [50, 240],
    radius: 17,
    floor: 'paved',
    covered: 0.7,
    fields: 2,
    border: PropId.LaserFence,
    parts: [
      { prop: PropId.Radar, count: [1, 1], distance: [0, 1], facing: 'anywhere' },
      { prop: PropId.Generator, count: [1, 2], distance: [9, 11] },
      { prop: PropId.Crates, count: [2, 3], distance: [8, 13], facing: 'anywhere' },
      { prop: PropId.LaserFence, count: [5, 6], distance: [15, 16] },
    ],
  },
  [SiteId.CrashSite]: {
    name: 'Crash site',
    chance: 0.6,
    offset: [20, 240],
    radius: 24,
    floor: 'scorch',
    covered: 0.85,
    skid: 75,
    fields: 0,
    parts: [
      { prop: PropId.WreckHull, count: [1, 1], distance: [0, 0], facing: 'site' },
      { prop: PropId.WreckEngine, count: [2, 2], distance: [10, 17], facing: 'anywhere' },
      { prop: PropId.HullPlate, count: [6, 9], distance: [8, 22], facing: 'anywhere' },
      { prop: PropId.Crates, count: [1, 3], distance: [9, 20], facing: 'anywhere' },
      { prop: PropId.Rock, count: [3, 5], distance: [8, 22], facing: 'anywhere' },
    ],
  },
  [SiteId.Battlefield]: {
    name: 'Old battlefield',
    chance: 0.5,
    offset: [20, 240],
    radius: 22,
    floor: 'scorch',
    covered: 0.45,
    fields: 0,
    parts: [
      { prop: PropId.WalkerWreck, count: [2, 2], distance: [7, 11], facing: 'anywhere' },
      { prop: PropId.Turret, count: [0, 1], distance: [0, 2], facing: 'anywhere' },
      { prop: PropId.Barricade, count: [5, 7], distance: [12, 19], facing: 'anywhere' },
      { prop: PropId.HullPlate, count: [3, 5], distance: [5, 20], facing: 'anywhere' },
    ],
  },
  [SiteId.Monoliths]: {
    name: 'Monoliths',
    chance: 0.5,
    offset: [20, 240],
    radius: 15,
    floor: 'dirt',
    covered: 0.35,
    fields: 0,
    parts: [
      { prop: PropId.Altar, count: [1, 1], distance: [0, 0] },
      { prop: PropId.Monolith, count: [7, 9], distance: [11, 11.6] },
    ],
  },
  [SiteId.Firebase]: {
    name: 'Firebase',
    chance: 0.55,
    offset: [60, 260],
    radius: 18,
    floor: 'dirt',
    covered: 0.7,
    fields: 0,
    parts: [
      { prop: PropId.Generator, count: [1, 1], distance: [0, 1] },
      { prop: PropId.Turret, count: [3, 3], distance: [10, 11], facing: 'outward' },
      { prop: PropId.Barricade, count: [9, 11], distance: [15.5, 16.5] },
      { prop: PropId.Crates, count: [3, 5], distance: [5, 12], facing: 'anywhere' },
      { prop: PropId.Speeder, count: [0, 1], distance: [6, 10], facing: 'anywhere' },
    ],
  },
}

/** Paint shared by every prop, as sRGB hex. A `Light` color goes on faces that point up; planets repaint some of these. */
export const PROP_COLORS = {
  bark: 0x6b4a32,
  barkPale: 0xd9d3c0,
  barkDead: 0x7d6a58,
  needles: 0x24603a,
  needlesLight: 0x3a843c,
  needlesTip: 0x3a843c,
  rock: 0x8f897f,
  rockLight: 0xb9b2a5,
  strata: 0x7d766c,
  moss: 0x7d8a5a,
  bone: 0xc9bda2,
  boneLight: 0xe9e0c8,
  crystal: 0x6fa8c8,
  crystalLight: 0xbfe2ee,

  leaves: 0x3b7d2b,
  leavesLight: 0x6fae3a,
  leavesDry: 0x5a812a,
  leavesDryLight: 0x9cbb45,
  leavesPale: 0x5f9a3a,
  leavesPaleLight: 0x9fcb55,
  cactus: 0x5d7d4a,
  cactusLight: 0x8ea862,
  stem: 0xb9ad98,
  cap: 0x8a4a78,
  capLight: 0xc474a4,
  grass: 0x4c8a30,
  grassLight: 0x86b544,
  reed: 0x7f9440,
  reedHead: 0x6e4526,
  crop: 0x5f8a4a,
  cropLight: 0xa9c766,
  flowerWarm: 0xf2c53d,
  flowerCool: 0x9a7be0,
  flowerPale: 0xf6efe4,

  hull: 0xb4b2ab,
  hullLight: 0xdedbd2,
  hullDark: 0x5b5e66,
  metal: 0x82868c,
  metalLight: 0xa9adb1,
  trim: 0xc8703a,
  trimLight: 0xe8955a,
  glass: 0x26384a,
  solar: 0x24407a,
  solarLight: 0x3f68b0,
  cargo: 0x6d7552,
  cargoLight: 0x979f74,
  shadow: 0x24232a,

  // Bridges; every planet mixes these from the paint of its own roads and rock, see `propMeshes.ts`.
  paving: 0x8c8f8a,
  pavingLight: 0x9d9f9a,
  pavingDark: 0x7a7d78,
  marking: 0xe0b84c,
  masonry: 0x7b7a70,
  masonryLight: 0x9a998e,

  char: 0x3a3533,
  charLight: 0x57504b,
  obelisk: 0x2c2b38,
  obeliskLight: 0x4a485c,

  lamp: 0xffd890,
  power: 0x4fd8ff,
  warning: 0xff5a30,
  glyph: 0x9a7dff,
  spore: 0x5affc8,
  magma: 0xff6414,
  crystalCore: 0x8fd8ff,
}
export type PropColor = keyof typeof PROP_COLORS

/** How brightly these colors shine by themselves, from 0 to 1 (see `GLOW`). */
export const PROP_GLOW: Partial<Record<PropColor, number>> = {
  lamp: 1,
  power: 1,
  warning: 1,
  glyph: 1,
  spore: 0.8,
  magma: 1,
  crystalCore: 0.45,
}

/** Ground paint, as sRGB hex. */
export interface GroundColors {
  lowland: number
  highland: number
  /** In forests and the rock fields that take their place on barren planets. */
  forest: number
  /** Moderately steep slopes, and what is under the top layer where ground is worn. */
  dirt: number
  /** The steepest slopes. */
  rock: number
  /** Roads, landing pads and the floor of outposts, and the lines painted on them. */
  paved: number
  marking: number
  /** Burnt ground around wrecks. */
  scorch: number
  /** The ditches and ridges of crop beds. */
  furrow: number
  ridge: number
  shore: number
  riverbed: number
}

/** One kind of prop spread over the map on a jittered grid. */
export interface Scatter {
  prop: PropId
  /** Metres between candidates. */
  spacing: number
  /** Chance a candidate grows in open ground, inside a forest, and along the river bank. */
  open: number
  forest: number
  shore?: number
}

/** A moon or neighbouring planet low in the sky. */
export interface Moon {
  /** Radians it measures across; our own moon is 0.009. */
  size: number
  /** Radians to the side of the line from Blue's army to Red's, and above the horizon. */
  heading: number
  elevation: number
  /** sRGB hex of its lit side, and of its craters or bands. */
  color: number
  shade: number
  /** Striped like a gas giant instead of cratered. */
  banded?: boolean
  ringed?: boolean
}

export interface Planet {
  name: string
  /** Multiplies `TERRAIN.relief`. */
  relief: number
  /** Metres of wind-blown dunes on top of the hills. */
  dunes?: number
  /** Metres the mountains beyond the map rise, in flat-topped steps of `terrace` metres if it is set. */
  mountains: { height: number; terrace?: number }
  /** A smoking cone among the mountains, facing the starting camera. */
  volcano?: boolean
  /** Forests cover less land the higher this is, see `FOREST`. */
  forestThreshold: number
  /** `chance` from 0 to 1 that a map has a river. */
  river: { type: RiverTypeId; chance: number; color: number; foam: number }
  /** What outposts have on their fields. */
  fields: readonly PropId[]

  ground: GroundColors
  /** Cracks in the ground, `size` metres apart, showing on this share (`cover`) of open land. */
  cracks?: { size: number; cover: number; color: number; glow: number }
  /** Repaints of `PROP_COLORS`. */
  props: Partial<Record<PropColor, number>>

  /** Multiply `LIGHTING.sunIlluminance` and `LIGHTING.ambientBrightness`. */
  sunlight: number
  skylight: number
  sunColor: number
  ambientColor: number
  /** Sky overhead, and the haze that distant land fades into at the horizon. */
  sky: number
  haze: number
  /** Share of the sky the clouds fill, and how brightly stars shine through it, from 0 to 1. */
  clouds: number
  stars?: number
  moons: readonly Moon[]

  /** Placed in table order: earlier entries claim space first. */
  scatter: readonly Scatter[]
}

export const PlanetId = { Desert: 0, Ice: 1, Volcanic: 2, Forest: 3, Swamp: 4, Prairie: 5, Salt: 6 } as const
export type PlanetId = (typeof PlanetId)[keyof typeof PlanetId]

/** The world a map is set on, picked by its seed. */
export const PLANETS: Record<PlanetId, Planet> = {
  [PlanetId.Desert]: {
    name: 'Desert planet',
    relief: 0.7,
    dunes: 5,
    mountains: { height: 150, terrace: 34 },
    forestThreshold: 0.3,
    river: { type: RiverTypeId.Water, chance: 0, color: 0x4c9c9c, foam: 0xe9f2dc },
    fields: [PropId.SolarPanel],

    ground: {
      lowland: 0xc4a274,
      highland: 0xdabf90,
      forest: 0xb48c66,
      dirt: 0xaa8058,
      rock: 0xa06a4e,
      paved: 0xa39885,
      marking: 0xe2c469,
      scorch: 0x6a5444,
      furrow: 0x7c664a,
      ridge: 0x9a825e,
      shore: 0xcabc94,
      riverbed: 0x5d8a78,
    },
    props: {
      rock: 0x9c6448,
      rockLight: 0xcf9a70,
      strata: 0xb87f5c,
      moss: 0xcf9a70,
      leaves: 0x7d7a4a,
      leavesLight: 0xaea468,
      leavesDry: 0x8a7a48,
      leavesDryLight: 0xbba868,
      leavesPale: 0x8a8c5a,
      leavesPaleLight: 0xb9b87c,
      grass: 0xa8925a,
      grassLight: 0xd2bc80,
      hull: 0xb99a72,
      hullLight: 0xe2c79c,
      flowerCool: 0xd65a7a,
    },

    sunlight: 1.05,
    skylight: 1,
    sunColor: 0xffdcae,
    ambientColor: 0xb9c2ee,
    sky: 0x5f9ccc,
    haze: 0xe8d2ae,
    clouds: 0.15,
    moons: [
      { size: 0.13, heading: -0.16, elevation: 0.13, color: 0xf0dcc0, shade: 0xc9a98c },
      { size: 0.05, heading: 0.12, elevation: 0.17, color: 0xe8b8a0, shade: 0xb98878 },
    ],

    scatter: [
      { prop: PropId.Spire, spacing: 26, open: 0.08, forest: 0.4 },
      { prop: PropId.Boulder, spacing: 28, open: 0.16, forest: 0.3 },
      { prop: PropId.Bones, spacing: 90, open: 0.25, forest: 0.1 },
      { prop: PropId.Cactus, spacing: 10, open: 0.025, forest: 0.16 },
      { prop: PropId.DeadTree, spacing: 24, open: 0.05, forest: 0.08 },
      { prop: PropId.Rock, spacing: 11, open: 0.1, forest: 0.22 },
      { prop: PropId.Bush, spacing: 10, open: 0.05, forest: 0.12 },
      { prop: PropId.Grass, spacing: 5, open: 0.12, forest: 0.12 },
      { prop: PropId.Pebbles, spacing: 8, open: 0.14, forest: 0.25 },
    ],
  },

  [PlanetId.Ice]: {
    name: 'Ice planet',
    relief: 1.15,
    mountains: { height: 200 },
    forestThreshold: 0.2,
    river: { type: RiverTypeId.Ice, chance: 0.8, color: 0x9cc8da, foam: 0xeef7fa },
    fields: [PropId.SolarPanel],

    ground: {
      lowland: 0xb9c8d2,
      highland: 0xdde6ea,
      forest: 0x9fb4c0,
      dirt: 0x93a0aa,
      rock: 0x6f7c8a,
      paved: 0x8b929a,
      marking: 0xe89a4a,
      scorch: 0x5c5f66,
      furrow: 0x858280,
      ridge: 0xc6cfd4,
      shore: 0xa9bcc6,
      riverbed: 0x86aabb,
    },
    props: {
      rock: 0x74808c,
      rockLight: 0xe3ebef,
      strata: 0x8496a4,
      moss: 0xe3ebef,
      crystal: 0x7fb4d0,
      crystalLight: 0xd8eef6,
      crystalCore: 0x9fe0ff,
      barkDead: 0x6c6a70,
      leaves: 0x6f8f98,
      leavesLight: 0xdce8ec,
      leavesDry: 0x7a949a,
      leavesDryLight: 0xdfe8ea,
      leavesPale: 0x86a4aa,
      leavesPaleLight: 0xe6eef0,
      grass: 0x8fa6a8,
      grassLight: 0xc4d4d4,
      hull: 0xa8b0b6,
      hullLight: 0xe9eff1,
      metalLight: 0xdfe7ea,
      cargoLight: 0xe0e7e8,
      charLight: 0xc9d2d6,
      solarLight: 0x5f86c0,
      trimLight: 0xe6eaea,
      boneLight: 0xe9eff1,
    },

    sunlight: 1,
    skylight: 1.05,
    sunColor: 0xffe6d0,
    ambientColor: 0xa4baf2,
    sky: 0x7fa9cf,
    haze: 0xd8e5ee,
    clouds: 0.6,
    moons: [{ size: 0.09, heading: 0.14, elevation: 0.15, color: 0xf4f8fa, shade: 0xb4c8d8 }],

    scatter: [
      { prop: PropId.Crystal, spacing: 9, open: 0.012, forest: 0.3, shore: 0.03 },
      { prop: PropId.Spire, spacing: 22, open: 0.02, forest: 0.22 },
      { prop: PropId.Boulder, spacing: 30, open: 0.2, forest: 0.16 },
      { prop: PropId.Bones, spacing: 120, open: 0.12, forest: 0.05 },
      { prop: PropId.DeadTree, spacing: 22, open: 0.02, forest: 0.05 },
      { prop: PropId.Rock, spacing: 12, open: 0.09, forest: 0.16, shore: 0.25 },
      { prop: PropId.Shards, spacing: 9, open: 0.05, forest: 0.4, shore: 0.1 },
      { prop: PropId.Bush, spacing: 13, open: 0.03, forest: 0.05 },
      { prop: PropId.Grass, spacing: 6, open: 0.07, forest: 0.03 },
      { prop: PropId.Pebbles, spacing: 11, open: 0.07, forest: 0.07, shore: 0.25 },
    ],
  },

  [PlanetId.Volcanic]: {
    name: 'Volcanic planet',
    relief: 1.1,
    mountains: { height: 170 },
    volcano: true,
    forestThreshold: 0.16,
    river: { type: RiverTypeId.Lava, chance: 1, color: 0x3a2c2c, foam: 0xff6414 },
    fields: [PropId.SolarPanel],

    ground: {
      lowland: 0x504f56,
      highland: 0x68646a,
      forest: 0x3f3e46,
      dirt: 0x5c4c48,
      rock: 0x3f3a40,
      paved: 0x7d7b80,
      marking: 0xe8a03c,
      scorch: 0x2e2a2c,
      furrow: 0x4a3d38,
      ridge: 0x6a5850,
      shore: 0x403838,
      riverbed: 0x5a3428,
    },
    cracks: { size: 15, cover: 0.3, color: 0xff6414, glow: 1 },
    props: {
      rock: 0x47424a,
      rockLight: 0x6f686c,
      strata: 0x5c4c4a,
      moss: 0x6f686c,
      barkDead: 0x3c3436,
      bark: 0x3c3436,
      leaves: 0x6a4a48,
      leavesLight: 0x9a6a58,
      leavesDry: 0x6e5040,
      leavesDryLight: 0xa67c50,
      leavesPale: 0x745a50,
      leavesPaleLight: 0xa88468,
      grass: 0x7a6248,
      grassLight: 0xae8a58,
      hull: 0x7a7678,
      hullLight: 0xa8a29e,
      power: 0xffb14a,
      glyph: 0xff5a3a,
    },

    sunlight: 0.85,
    skylight: 1.15,
    sunColor: 0xffc09a,
    ambientColor: 0xc4a8c8,
    sky: 0x5a4452,
    haze: 0xa06a58,
    clouds: 0.75,
    stars: 0.25,
    moons: [{ size: 0.1, heading: -0.17, elevation: 0.15, color: 0xd88a6a, shade: 0x8a4a40 }],

    scatter: [
      { prop: PropId.Basalt, spacing: 12, open: 0.02, forest: 0.42, shore: 0.06 },
      { prop: PropId.Vent, spacing: 26, open: 0.08, forest: 0.14, shore: 0.1 },
      { prop: PropId.Boulder, spacing: 28, open: 0.2, forest: 0.2 },
      { prop: PropId.DeadTree, spacing: 13, open: 0.03, forest: 0.18 },
      { prop: PropId.Spire, spacing: 30, open: 0.03, forest: 0.12 },
      { prop: PropId.Rock, spacing: 10, open: 0.13, forest: 0.2, shore: 0.3 },
      { prop: PropId.Grass, spacing: 7, open: 0.07, forest: 0.1 },
      { prop: PropId.Pebbles, spacing: 8, open: 0.14, forest: 0.2, shore: 0.4 },
    ],
  },

  [PlanetId.Forest]: {
    name: 'Forest moon',
    relief: 1.15,
    mountains: { height: 130 },
    forestThreshold: 0.02,
    river: { type: RiverTypeId.Water, chance: 0.8, color: 0x4c7f8c, foam: 0xd4ebe4 },
    fields: [PropId.SolarPanel, PropId.Grain, PropId.Podplant],

    ground: {
      lowland: 0x41704a,
      highland: 0x74875a,
      forest: 0x4c5344,
      dirt: 0x7a6549,
      rock: 0x7b7a70,
      paved: 0x8c8f8a,
      marking: 0xe0b84c,
      scorch: 0x463f34,
      furrow: 0x5c4b38,
      ridge: 0x756248,
      shore: 0x9a9270,
      riverbed: 0x466a5c,
    },
    props: {
      bark: 0x74452f,
      needles: 0x2c5c38,
      needlesLight: 0x4a7f3e,
      needlesTip: 0x6a9a48,
      rockLight: 0x8f9c68,
      cargo: 0x5f6a4a,
      hull: 0xa2a796,
      hullLight: 0xcdd0bc,
    },

    sunlight: 1,
    skylight: 1,
    sunColor: 0xffe0b4,
    ambientColor: 0xa9c8f0,
    sky: 0x6fa8cc,
    haze: 0xbdd6cc,
    clouds: 0.45,
    moons: [
      { size: 0.3, heading: -0.1, elevation: 0.1, color: 0xc8d8d4, shade: 0x8fb0b4, banded: true },
      { size: 0.035, heading: 0.2, elevation: 0.18, color: 0xf0ece0, shade: 0xb8b4a8 },
    ],

    scatter: [
      { prop: PropId.Redwood, spacing: 12, open: 0.012, forest: 0.36 },
      { prop: PropId.Boulder, spacing: 32, open: 0.16, forest: 0.14 },
      { prop: PropId.Pine, spacing: 7, open: 0.012, forest: 0.14 },
      { prop: PropId.Log, spacing: 22, open: 0.02, forest: 0.3 },
      { prop: PropId.Rock, spacing: 13, open: 0.07, forest: 0.12, shore: 0.25 },
      { prop: PropId.Bush, spacing: 9, open: 0.05, forest: 0.16, shore: 0.12 },
      { prop: PropId.Fern, spacing: 5, open: 0.05, forest: 0.36, shore: 0.15 },
      { prop: PropId.Reeds, spacing: 2.8, open: 0, forest: 0, shore: 0.35 },
      { prop: PropId.Flowers, spacing: 8, open: 0.08, forest: 0.05 },
      { prop: PropId.Grass, spacing: 4.2, open: 0.26, forest: 0.12, shore: 0.2 },
      { prop: PropId.Pebbles, spacing: 11, open: 0.06, forest: 0.05, shore: 0.35 },
    ],
  },

  [PlanetId.Swamp]: {
    name: 'Swamp planet',
    relief: 0.55,
    mountains: { height: 90 },
    forestThreshold: 0.05,
    river: { type: RiverTypeId.Water, chance: 1, color: 0x466b58, foam: 0x9fc8a0 },
    fields: [PropId.Podplant, PropId.SolarPanel],

    ground: {
      lowland: 0x4c625c,
      highland: 0x68786a,
      forest: 0x48505c,
      dirt: 0x5f5648,
      rock: 0x5c6664,
      paved: 0x7d8580,
      marking: 0xd8b050,
      scorch: 0x38383a,
      furrow: 0x4a4238,
      ridge: 0x685c48,
      shore: 0x6c6a50,
      riverbed: 0x3c5046,
    },
    props: {
      bark: 0x5a4a48,
      barkDead: 0x5e5650,
      rock: 0x62706c,
      rockLight: 0x7f9a7a,
      strata: 0x566460,
      leaves: 0x3f6c60,
      leavesLight: 0x6a9a78,
      leavesDry: 0x5a6a48,
      leavesDryLight: 0x94a060,
      leavesPale: 0x4f7c74,
      leavesPaleLight: 0x86b094,
      grass: 0x4f7a5c,
      grassLight: 0x86a870,
      reed: 0x6c8458,
      crop: 0x5a6a80,
      cropLight: 0x90a0b8,
      cap: 0x8c4468,
      capLight: 0xc8708c,
      hull: 0x8f9a92,
      hullLight: 0xbcc6ba,
      flowerCool: 0xc070d0,
    },

    sunlight: 0.8,
    skylight: 1.15,
    sunColor: 0xffe6bc,
    ambientColor: 0xa0d0d0,
    sky: 0x7fa8a0,
    haze: 0xa9c4b4,
    clouds: 0.75,
    moons: [{ size: 0.12, heading: 0.13, elevation: 0.14, color: 0xdce8d0, shade: 0xa0b89c }],

    scatter: [
      { prop: PropId.Gnarltree, spacing: 11, open: 0.02, forest: 0.34, shore: 0.12 },
      { prop: PropId.Mushroom, spacing: 9, open: 0.025, forest: 0.26, shore: 0.08 },
      { prop: PropId.Boulder, spacing: 36, open: 0.12, forest: 0.12 },
      { prop: PropId.Log, spacing: 20, open: 0.03, forest: 0.24 },
      { prop: PropId.DeadTree, spacing: 18, open: 0.05, forest: 0.12, shore: 0.1 },
      { prop: PropId.Rock, spacing: 14, open: 0.05, forest: 0.08, shore: 0.2 },
      { prop: PropId.GlowPod, spacing: 7, open: 0.05, forest: 0.28, shore: 0.16 },
      { prop: PropId.Bush, spacing: 9, open: 0.07, forest: 0.16, shore: 0.15 },
      { prop: PropId.Fern, spacing: 6, open: 0.06, forest: 0.26, shore: 0.15 },
      { prop: PropId.Reeds, spacing: 2.4, open: 0.012, forest: 0.02, shore: 0.6 },
      { prop: PropId.Grass, spacing: 4.4, open: 0.24, forest: 0.14, shore: 0.25 },
    ],
  },

  [PlanetId.Prairie]: {
    name: 'Prairie planet',
    relief: 0.95,
    mountains: { height: 160, terrace: 45 },
    forestThreshold: 0.2,
    river: { type: RiverTypeId.Water, chance: 0.8, color: 0x4c8fa8, foam: 0xe6f0f4 },
    fields: [PropId.Grain, PropId.Podplant, PropId.SolarPanel],

    ground: {
      lowland: 0x4a8c86,
      highland: 0x8fae88,
      forest: 0x4c6c7c,
      dirt: 0x8a7078,
      rock: 0x7c7488,
      paved: 0x96949c,
      marking: 0xeac25c,
      scorch: 0x4a4048,
      furrow: 0x5e4c58,
      ridge: 0x7c6674,
      shore: 0xc2b4b0,
      riverbed: 0x4c7a8c,
    },
    props: {
      bark: 0x5c4450,
      barkPale: 0xe2d6d8,
      rock: 0x7f778c,
      rockLight: 0xb4aab8,
      strata: 0x6c6478,
      moss: 0x74a096,
      leaves: 0xa8485e,
      leavesLight: 0xe08484,
      leavesDry: 0x7c4c8a,
      leavesDryLight: 0xb480b8,
      leavesPale: 0xc07858,
      leavesPaleLight: 0xf0b888,
      grass: 0x3f8a88,
      grassLight: 0x86c4ac,
      reed: 0x5a8c84,
      reedHead: 0xa8485e,
      crop: 0xb08a4c,
      cropLight: 0xe6c674,
      flowerWarm: 0xffb070,
      flowerCool: 0xe070a0,
    },

    sunlight: 1,
    skylight: 1,
    sunColor: 0xffdcc0,
    ambientColor: 0xb8b8f4,
    sky: 0x8a94d0,
    haze: 0xeccfcc,
    clouds: 0.4,
    moons: [
      { size: 0.17, heading: -0.12, elevation: 0.15, color: 0xf0d0b0, shade: 0xc08c90, banded: true, ringed: true },
      { size: 0.045, heading: 0.17, elevation: 0.13, color: 0xe8e4f0, shade: 0xa8a0c0 },
    ],

    scatter: [
      { prop: PropId.Boulder, spacing: 34, open: 0.2, forest: 0.12 },
      { prop: PropId.Oak, spacing: 8, open: 0.022, forest: 0.34 },
      { prop: PropId.Birch, spacing: 7, open: 0.01, forest: 0.2, shore: 0.1 },
      { prop: PropId.Spire, spacing: 40, open: 0.08, forest: 0.04 },
      { prop: PropId.Log, spacing: 22, open: 0.01, forest: 0.16 },
      { prop: PropId.Rock, spacing: 13, open: 0.07, forest: 0.1, shore: 0.25 },
      { prop: PropId.Bush, spacing: 8, open: 0.05, forest: 0.2, shore: 0.12 },
      { prop: PropId.Reeds, spacing: 2.6, open: 0, forest: 0, shore: 0.4 },
      { prop: PropId.Flowers, spacing: 6, open: 0.14, forest: 0.05 },
      { prop: PropId.Grass, spacing: 4, open: 0.34, forest: 0.14, shore: 0.2 },
      { prop: PropId.Pebbles, spacing: 11, open: 0.07, forest: 0.05, shore: 0.4 },
    ],
  },

  [PlanetId.Salt]: {
    name: 'Salt planet',
    relief: 0.6,
    mountains: { height: 210, terrace: 60 },
    forestThreshold: 0.24,
    river: { type: RiverTypeId.Water, chance: 0.35, color: 0xa85a50, foam: 0xf4e4e0 },
    fields: [PropId.SolarPanel],

    ground: {
      lowland: 0xd3cec8,
      highland: 0xe8e4de,
      forest: 0xc4a49c,
      dirt: 0xa04c40,
      rock: 0x8a4038,
      paved: 0x9a9698,
      marking: 0xe0a050,
      scorch: 0x5a3430,
      furrow: 0x7c3c34,
      ridge: 0xa85a4c,
      shore: 0xc88c80,
      riverbed: 0x8c4038,
    },
    cracks: { size: 19, cover: 0.55, color: 0xb87466, glow: 0 },
    props: {
      rock: 0x8e4a42,
      rockLight: 0xe0d4cc,
      strata: 0xb06a5c,
      moss: 0xe0d4cc,
      crystal: 0xa83c48,
      crystalLight: 0xe88a88,
      crystalCore: 0xff6a70,
      barkDead: 0x7a5a54,
      leaves: 0x9a5a50,
      leavesLight: 0xd0988a,
      leavesDry: 0xa07058,
      leavesDryLight: 0xd8b098,
      leavesPale: 0xb0807a,
      leavesPaleLight: 0xe0bcb4,
      grass: 0xb0685c,
      grassLight: 0xdca898,
      hull: 0xa8a4a4,
      hullLight: 0xdedad8,
      power: 0xff8a5a,
      glyph: 0xff5a6a,
    },

    sunlight: 1,
    skylight: 1,
    sunColor: 0xffe8d4,
    ambientColor: 0xb0c0f0,
    sky: 0x74a4cc,
    haze: 0xe6dcd8,
    clouds: 0.35,
    moons: [
      { size: 0.08, heading: -0.14, elevation: 0.17, color: 0xf0e8e4, shade: 0xc0a8a4 },
      { size: 0.16, heading: 0.16, elevation: 0.09, color: 0xe0a89c, shade: 0xb07468, banded: true },
    ],

    scatter: [
      { prop: PropId.Crystal, spacing: 10, open: 0.012, forest: 0.32, shore: 0.05 },
      { prop: PropId.Spire, spacing: 26, open: 0.035, forest: 0.2 },
      { prop: PropId.Boulder, spacing: 32, open: 0.14, forest: 0.18 },
      { prop: PropId.Bones, spacing: 100, open: 0.16, forest: 0.05 },
      { prop: PropId.Rock, spacing: 12, open: 0.07, forest: 0.16, shore: 0.2 },
      { prop: PropId.Shards, spacing: 9, open: 0.05, forest: 0.35, shore: 0.1 },
      { prop: PropId.Grass, spacing: 8, open: 0.04, forest: 0.05 },
      { prop: PropId.Pebbles, spacing: 11, open: 0.06, forest: 0.12, shore: 0.3 },
    ],
  },
}

export const CAMERA = {
  /** Metres from the camera beyond which nothing is drawn; reaches past the `BACKDROP` to the moons (`MOON_DISTANCE`). */
  viewDistance: 3000,

  minDistance: 10,
  maxDistance: 250,

  /** Radians above the horizon at `minDistance`: zoomed in, the view is nearly level, as from among the soldiers. */
  nearPitch: 0.2,
  /** Radians above the horizon at `maxDistance`: zoomed out, the view looks steeply down over the battlefield. */
  farPitch: 1.0,
  /** Metres the camera always keeps above the ground under it, lifting its pitch over hills. */
  groundClearance: 1.5,

  yaw: Math.PI / 4,
  panSpeed: 1.2,
  rotateSpeed: 2,
  edgePanPx: 12,
  /** Per second, how quickly the camera closes in on the units it follows; lower glides more softly but trails further behind. */
  followRate: 5,
}

/** Sun, sky light and post-processing behind the miniature look (see docs/design/art-style.md). */
export const LIGHTING = {
  /** Lux. Each of the `PLANETS` has its own colors, and scales the brightness of its sun and sky. */
  sunIlluminance: 6500,
  /** Direction the sunlight travels; a fairly low sun casts long, readable shadows. */
  sunDirection: [-1, -1, -0.6] as const,

  ambientBrightness: 420,

  /** Metres from the camera that receive shadows, enough to cover the view at `CAMERA.maxDistance`. */
  shadowDistance: 350,
  /** Shadow maps (cascades), the first one sharp and the rest coarser; each draws the soldiers again. */
  shadowCascades: 2,
  /** Metres the sharp shadows reach: at least `min`, and `perZoom` times the camera's distance. */
  sharpShadows: { min: 60, perZoom: 1.4 },

  /** Metres around a point that ambient occlusion searches for nearby geometry. */
  occlusionRadius: 1.5,
}

/** Air between the camera and the land: far ground fades into the planet's `haze`, and cloud shadows drift over the field. */
export const ATMOSPHERE = {
  /** Metres from the camera where the haze starts, and where it is thickest. */
  haze: [320, 1300] as const,
  /** Share of the haze color at its thickest, from 0 to 1. */
  hazeStrength: 0.85,

  /** Metres across a cloud shadow. */
  cloudSize: 170,
  /** Metres per second. */
  cloudSpeed: 5,
  /** Share of the light a cloud takes away. */
  cloudShade: 0.24,
}

/** Ground the commanded side doesn't see, see `SIGHT`. */
export const FOG_OF_WAR = {
  /** Share of its light it keeps, and of its color it loses. */
  light: 0.5,
  fade: 0.55,
  /** Share of the planet's haze that veils it, so dark ground doesn't turn black. */
  veil: 0.06,
  /** Flat steps from clear to fogged. */
  steps: 3,
  /** Metres beyond the map edge over which it clears up. */
  fadeOut: 200,
  /** Per second, how quickly it moves to what is seen now; lower rolls in and out more softly. */
  rate: 5,
}

/** Metres from the map center to the moons in the sky, beyond every mountain. */
export const MOON_DISTANCE = 2200

/** Lava, crystals, lights and screens: paint that shines by itself, day or night. */
export const GLOW = {
  /** Brightness of a fully glowing color; above 1 it burns out towards white. */
  brightness: 1.35,
  /** Strength of the soft halo around glowing things, and how bright a pixel must be to get one; 0 saves its cost. */
  bloom: 0.12,
  bloomThreshold: 1,
}

/** Radians per second a radar dish turns. */
export const RADAR_SPEED = 0.6

/** Final-image grading; section vectors are [shadows, midtones, highlights]. */
export const COLOR_GRADING = {
  saturation: [1.1, 1.2, 1.05] as [number, number, number],
  contrast: [1.05, 1.08, 1] as [number, number, number],
  gain: [1, 1, 1.04] as [number, number, number],
}

/** Lighting snaps to this many brightness bands on the ground, props and soldiers. */
export const CEL_SHADING = { steps: 4 }

/** Dark band around each soldier's silhouette so units read against the ground. */
export const SOLDIER_OUTLINE = {
  /** sRGB hex. */
  color: 0x1a2016,
  /** Device pixels. */
  width: 2,
}

/** Miniature look: the top and bottom of the screen blur, strongest when zoomed in. */
export const TILT_SHIFT = {
  /** Fraction of the screen height, centered, that stays sharp. */
  focusBand: 0.35,
  /** Blur radius in CSS pixels at the top and bottom edges at `CAMERA.minDistance`. */
  maxBlurPx: 6,
  /** Camera distance in metres beyond which there is no blur. */
  fadeDistance: 120,
}

/** Game speeds the speed keys step through, slowest first; at most 4 since Shallot runs at most 4 fixed steps a frame. */
export const GAME_SPEEDS: readonly number[] = [0.25, 0.5, 1, 2, 4]

export const DRAG_THRESHOLD_PX = 4
/** Pixels a right-drag must travel to become a frontage order; larger than `DRAG_THRESHOLD_PX` so click jitter can't turn units. */
export const FRONTAGE_DRAG_THRESHOLD_PX = 16
export const CLICK_SELECT_RADIUS_PX = 20
export const DOUBLE_CLICK_MS = 300

export const SELECTION_RING = {
  /** Metres outside the body. */
  margin: 0.05,
  lift: 0.08,
  segments: 24,
  /** Device pixels. */
  width: 4,
  /** White like the selected unit cards in the HUD. */
  color: 0xffffff,
  /** Metres from the ring to the dark edges inside and outside it, which keep it visible on snow and pale ground. */
  edge: 0.12,
}

/** Metres above the top of a unit's soldiers that its health bar floats. */
export const HEALTH_BAR_LIFT = 1.2

export const KEYS = {
  panForward: ['KeyW', 'ArrowUp'],
  panBack: ['KeyS', 'ArrowDown'],
  panLeft: ['KeyA', 'ArrowLeft'],
  panRight: ['KeyD', 'ArrowRight'],
  rotateLeft: ['KeyQ'],
  rotateRight: ['KeyE'],
  follow: ['KeyF', 'Delete'],

  selectAll: ['KeyA'],
  split: ['KeyX'],
  join: ['KeyC'],
  shieldWall: ['KeyV'],
  turtle: ['KeyB'],
  artillery: ['KeyG'],
  cancel: ['Escape'],

  switchSide: ['KeyT'],
  lodDebug: ['KeyL'],

  pause: ['Space', 'KeyP', 'Pause'],
  speedUp: ['Equal', 'NumpadAdd'],
  speedDown: ['Minus', 'NumpadSubtract'],

  ctrl: ['ControlLeft', 'ControlRight'],
  shift: ['ShiftLeft', 'ShiftRight'],
} satisfies Record<string, readonly string[]>
