export interface MeleeStats {
  /** Health taken from the enemy soldier per blow. */
  damage: number
  /** Seconds between blows. */
  interval: number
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
}

export interface UnitType {
  name: string
  /** Soldiers in a full-strength unit. */
  size: number
  startFiles: number

  /** Metres per second the unit marches as a block. */
  speed: number
  /** GLB of the soldier's baked frames, see `docs/pipeline/soldier-model.md`. */
  model: string

  /** Health of one soldier. */
  health: number
  melee: MeleeStats
  /** Present on unit types that fire lasers. */
  ranged?: RangedStats
}

export const UnitTypeId = { Trooper: 0, Vanguard: 1 } as const
export type UnitTypeId = (typeof UnitTypeId)[keyof typeof UnitTypeId]

export const UNIT_TYPES: Record<UnitTypeId, UnitType> = {
  [UnitTypeId.Trooper]: {
    name: 'Trooper',
    size: 50,
    startFiles: 10,
    speed: 5,
    model: '/models/trooper.glb',
    health: 30,
    melee: { damage: 4, interval: 1.5 },
    ranged: { range: 60, damage: 10, interval: 2.5, accuracy: 0.4 },
  },

  [UnitTypeId.Vanguard]: {
    name: 'Vanguard',
    size: 40,
    startFiles: 10,
    speed: 4,
    model: '/models/vanguard.glb',
    health: 60,
    melee: { damage: 12, interval: 1.2 },
  },
}

/** The starting army both factions field: 500 soldiers. */
export const ARMY: readonly UnitTypeId[] = [
  ...Array<UnitTypeId>(5).fill(UnitTypeId.Vanguard),
  ...Array<UnitTypeId>(6).fill(UnitTypeId.Trooper),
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

/** The two sides; both are player-controlled in the demo. Blue deploys in front of the starting camera. */
export const FACTIONS: Record<FactionId, Faction> = {
  [FactionId.Blue]: { name: 'Blue', army: ARMY, color: 0x4da6ff },
  [FactionId.Red]: { name: 'Red', army: ARMY, color: 0xff3b30 },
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
/** Radians per second a soldier can turn. */
export const SOLDIER_TURN_SPEED = Math.PI * 3

export const SOLDIER_RADIUS = 0.5
export const SOLDIER_CENTER_HEIGHT = 0.9

export const SOLDIER_LOD_DISTANCE = 35
/** Metres from the camera beyond which soldiers show the cheapest `far_` frames; a soldier there is ~30 px tall. */
export const SOLDIER_FAR_DISTANCE = 80

export const RUN_CYCLE_LENGTH = 3
export const RUN_CYCLE_JITTER = 0.15
export const RUN_MIN_SPEED = 1

export const FORMATION_SPACING = 1.5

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

export const LASER_BOLT = {
  /** Metres per second. */
  speed: 90,
  /** Metres from the bolt's head to its tail. */
  length: 2.5,
  /** Screen pixels. */
  width: 3,
  /** Metres above the soldier's feet the bolt leaves the rifle. */
  muzzleHeight: 1.43,
}

export const MAP_SIZE = 800

/** Procedural elevation, generated from `BattleSetup.seed`; each biome scales its relief. */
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
  mountainHeight: 150,
  /** Metres past the edge that trees still grow. */
  treeReach: 260,
  /** Pixels per side of its ground color texture. */
  textureSize: 512,
}

/** A shallow river soldiers wade through; the road crosses it at a gravel ford. */
export const RIVER = {
  /** Metres from the middle of the river to its bank, and the share it widens and narrows by. */
  halfWidth: 7,
  widthVariation: 0.4,
  /** Metres of water in the middle, and at the ford. */
  depth: 0.75,
  fordDepth: 0.2,
  /** Metres from the bank over which the valley climbs back to the surrounding hills. */
  valley: 90,
  /** Metres it bends to either side over `wavelength` metres. */
  meander: 34,
  wavelength: 240,
  /** Farthest it passes from the map center, between the armies. */
  maxOffset: 45,
}

export const ROAD = { halfWidth: 2.6, meander: 26, wavelength: 260 }

/** Farm plots around a site that has them. */
export const FIELD = {
  /** Metres along and across the furrows. */
  length: [34, 48] as const,
  width: [22, 32] as const,
  /** Metres from the site's edge to a field's center. */
  distance: [22, 60] as const,
  /** Metres between crop rows, and between plants in a row. */
  rowSpacing: 2.2,
  plantSpacing: 1.7,
  /** Chance each stretch of a field's border has its wall or fence. */
  borderChance: 0.7,
  /** Metres between border pieces, so units can file into the field. */
  borderGap: 2.5,
}

/** Forests grow where a noise field of this wavelength rises above the biome's `forestThreshold` (-1 to 1). */
export const FOREST = { wavelength: 220 }

/** Minimum clear gap between obstacles, wider than a soldier so no two obstacles form a dead end. */
export const OBSTACLE_GAP = SOLDIER_RADIUS * 2 + 0.4

/** No obstacles within this many metres of either army's deployment center. */
export const DEPLOY_CLEAR_RADIUS = 100

export const PropId = {
  Boulder: 0,
  Rock: 1,
  Oak: 2,
  Birch: 3,
  Pine: 4,
  Poplar: 5,
  DeadTree: 6,
  Stump: 7,
  Log: 8,

  Cottage: 9,
  Barn: 10,
  Windmill: 11,
  Well: 12,
  Haystack: 13,
  Cart: 14,
  Fence: 15,
  FieldWall: 16,

  BrokenTower: 17,
  RuinWall: 18,
  Pillar: 19,
  Menhir: 20,
  Tent: 21,
  Campfire: 22,

  Grass: 23,
  Flowers: 24,
  Bush: 25,
  Reeds: 26,
  Pebbles: 27,
  Wheat: 28,
  Cabbage: 29,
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
  [PropId.Oak]: { name: 'Oak', scale: [0.3, 0.45], solid: { radius: 1 } },
  [PropId.Birch]: { name: 'Birch', scale: [0.2, 0.3], solid: { radius: 1 } },
  [PropId.Pine]: { name: 'Pine', scale: [0.25, 0.4], solid: { radius: 1 } },
  [PropId.Poplar]: { name: 'Poplar', scale: [0.25, 0.38], solid: { radius: 1 } },
  [PropId.DeadTree]: { name: 'Dead tree', scale: [0.25, 0.4], solid: { radius: 1 } },
  [PropId.Stump]: { name: 'Stump', scale: [0.35, 0.55], solid: { radius: 1 } },
  [PropId.Log]: { name: 'Log', scale: [0.3, 0.42], solid: { radius: 1, halfLength: 5 } },

  [PropId.Cottage]: { name: 'Cottage', scale: [0.95, 1.1], solid: { radius: 2.7, halfLength: 1.6 } },
  [PropId.Barn]: { name: 'Barn', scale: [0.95, 1.05], solid: { radius: 3, halfLength: 2.9 } },
  [PropId.Windmill]: { name: 'Windmill', scale: [1, 1.15], solid: { radius: 3.2 } },
  [PropId.Well]: { name: 'Well', scale: [1, 1], solid: { radius: 1.1 } },
  [PropId.Haystack]: { name: 'Haystack', scale: [1.1, 1.7], solid: { radius: 1 } },
  [PropId.Cart]: { name: 'Cart', scale: [0.95, 1.1], solid: { radius: 0.9, halfLength: 0.9 } },
  [PropId.Fence]: { name: 'Fence', scale: [1, 1], solid: { radius: 0.2, halfLength: 2.5 } },
  [PropId.FieldWall]: { name: 'Field wall', scale: [0.95, 1.1], solid: { radius: 0.45, halfLength: 2.7 } },

  [PropId.BrokenTower]: { name: 'Broken tower', scale: [1, 1.2], solid: { radius: 3.4 } },
  [PropId.RuinWall]: { name: 'Ruined wall', scale: [0.95, 1.2], solid: { radius: 0.6, halfLength: 3 } },
  [PropId.Pillar]: { name: 'Pillar', scale: [0.9, 1.1], solid: { radius: 0.7 } },
  [PropId.Menhir]: { name: 'Standing stone', scale: [0.8, 1.15], solid: { radius: 0.9 } },
  [PropId.Tent]: { name: 'Tent', scale: [0.95, 1.15], solid: { radius: 1.7, halfLength: 0.6 } },
  [PropId.Campfire]: { name: 'Campfire', scale: [1, 1], solid: { radius: 0.9 } },

  [PropId.Grass]: { name: 'Grass', scale: [0.7, 1.4], shadowless: true },
  [PropId.Flowers]: { name: 'Flowers', scale: [0.8, 1.3], shadowless: true },
  [PropId.Bush]: { name: 'Bush', scale: [0.7, 1.4] },
  [PropId.Reeds]: { name: 'Reeds', scale: [0.8, 1.3], shadowless: true },
  [PropId.Pebbles]: { name: 'Pebbles', scale: [0.7, 1.5], shadowless: true },
  [PropId.Wheat]: { name: 'Wheat', scale: [0.85, 1.1], shadowless: true },
  [PropId.Cabbage]: { name: 'Cabbage', scale: [0.8, 1.2], shadowless: true },
}

export interface SitePart {
  prop: PropId
  count: readonly [number, number]
  /** Metres from the site's center; pieces spread evenly around it. */
  distance: readonly [number, number]
  /** Turned at random instead of facing the site's center. */
  scattered?: boolean
}

export interface SiteType {
  name: string
  /** Chance from 0 to 1 that a map has one. */
  chance: number
  /** Metres it stands to the side of the line between the armies. */
  offset: readonly [number, number]
  /** Metres from its center that are levelled and kept free of scattered props. */
  radius: number
  /** How much of its ground is trodden to bare earth, from 0 to 1. */
  trodden: number
  /** Most farm fields laid out around it. */
  fields: number
  /** What the edges of its fields are lined with. */
  border?: PropId
  /** Placed in order: earlier parts claim space first. */
  parts: readonly SitePart[]
}

export const SiteId = { Hamlet: 0, Mill: 1, Ruin: 2, StoneCircle: 3, Camp: 4 } as const
export type SiteId = (typeof SiteId)[keyof typeof SiteId]

/** Landmarks worth fighting around. */
export const SITE_TYPES: Record<SiteId, SiteType> = {
  [SiteId.Hamlet]: {
    name: 'Hamlet',
    chance: 0.8,
    offset: [25, 120],
    radius: 38,
    trodden: 0.75,
    fields: 4,
    border: PropId.FieldWall,
    parts: [
      { prop: PropId.Well, count: [1, 1], distance: [0, 2] },
      { prop: PropId.Cottage, count: [5, 7], distance: [15, 25] },
      { prop: PropId.Barn, count: [1, 2], distance: [27, 32] },
      { prop: PropId.Haystack, count: [3, 5], distance: [10, 34], scattered: true },
      { prop: PropId.Cart, count: [2, 3], distance: [8, 30], scattered: true },
      { prop: PropId.Fence, count: [9, 12], distance: [34, 37] },
      { prop: PropId.Poplar, count: [3, 5], distance: [24, 36], scattered: true },
    ],
  },
  [SiteId.Mill]: {
    name: 'Mill',
    chance: 0.65,
    offset: [50, 240],
    radius: 17,
    trodden: 0.5,
    fields: 2,
    border: PropId.Fence,
    parts: [
      { prop: PropId.Windmill, count: [1, 1], distance: [0, 1], scattered: true },
      { prop: PropId.Haystack, count: [2, 4], distance: [8, 14], scattered: true },
      { prop: PropId.Cart, count: [1, 1], distance: [7, 10], scattered: true },
      { prop: PropId.Fence, count: [5, 6], distance: [15, 16] },
    ],
  },
  [SiteId.Ruin]: {
    name: 'Ruin',
    chance: 0.65,
    offset: [20, 240],
    radius: 24,
    trodden: 0.3,
    fields: 0,
    parts: [
      { prop: PropId.BrokenTower, count: [1, 1], distance: [0, 3], scattered: true },
      { prop: PropId.RuinWall, count: [5, 6], distance: [16, 18] },
      { prop: PropId.Pillar, count: [5, 8], distance: [8, 12], scattered: true },
      { prop: PropId.Rock, count: [5, 8], distance: [6, 22], scattered: true },
    ],
  },
  [SiteId.StoneCircle]: {
    name: 'Stone circle',
    chance: 0.5,
    offset: [20, 240],
    radius: 15,
    trodden: 0.35,
    fields: 0,
    parts: [
      { prop: PropId.Menhir, count: [9, 11], distance: [11, 11.6] },
      { prop: PropId.Campfire, count: [1, 1], distance: [0, 0] },
    ],
  },
  [SiteId.Camp]: {
    name: 'Camp',
    chance: 0.5,
    offset: [60, 260],
    radius: 18,
    trodden: 0.6,
    fields: 0,
    parts: [
      { prop: PropId.Campfire, count: [1, 1], distance: [0, 0] },
      { prop: PropId.Tent, count: [5, 7], distance: [9, 12] },
      { prop: PropId.Cart, count: [1, 2], distance: [13, 16], scattered: true },
      { prop: PropId.Stump, count: [3, 4], distance: [3, 4], scattered: true },
    ],
  },
}

/** Paint shared by every prop, as sRGB hex. A `Light` color goes on faces that point up; biomes repaint some of these. */
export const PROP_COLORS = {
  bark: 0x6b4a32,
  barkPale: 0xd9d3c0,
  barkDead: 0x7d6a58,
  needles: 0x24603a,
  needlesLight: 0x3a843c,
  needlesTip: 0x3a843c,
  rock: 0x8f897f,
  rockLight: 0xb9b2a5,
  moss: 0x7d8a5a,

  leaves: 0x3b7d2b,
  leavesLight: 0x6fae3a,
  leavesDry: 0x5a812a,
  leavesDryLight: 0x9cbb45,
  leavesPale: 0x5f9a3a,
  leavesPaleLight: 0x9fcb55,

  wood: 0x7d6044,
  woodLight: 0xa88a62,
  woodDark: 0x4a3324,
  plaster: 0xd8c7a0,
  thatch: 0x94794c,
  thatchLight: 0xbda063,
  slate: 0x7a5548,
  slateLight: 0xa3705a,
  canvas: 0xc9b58c,
  canvasLight: 0xe8dcb8,
  hay: 0xa88b45,
  hayLight: 0xd3b765,
  shadow: 0x2b2320,
  ember: 0xff8a2a,

  grass: 0x4c8a30,
  grassLight: 0x86b544,
  reed: 0x7f9440,
  reedHead: 0x6e4526,
  wheat: 0xb89a48,
  wheatLight: 0xe0c66e,
  cabbage: 0x4e9150,
  cabbageLight: 0x8cc46a,
  flowerWarm: 0xf2c53d,
  flowerCool: 0x9a7be0,
  flowerPale: 0xf6efe4,
}
export type PropColor = keyof typeof PROP_COLORS

/** Ground paint, as sRGB hex. */
export interface GroundColors {
  lowland: number
  highland: number
  /** Under the trees. */
  forest: number
  /** Moderately steep slopes and trodden earth. */
  dirt: number
  /** The steepest slopes. */
  rock: number
  road: number
  /** Turned earth and the ridges between furrows. */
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

export interface Biome {
  name: string
  /** Multiplies `TERRAIN.relief`. */
  relief: number
  /** Forests cover less land the higher this is, see `FOREST`. */
  forestThreshold: number
  /** Chance from 0 to 1 that a map has a river. */
  riverChance: number
  /** A frozen river is ice soldiers walk on. */
  frozen?: boolean

  ground: GroundColors
  /** Repaints of `PROP_COLORS`. */
  props: Partial<Record<PropColor, number>>
  water: number
  foam: number

  sunColor: number
  ambientColor: number
  /** Sky overhead, and the haze that distant land fades into at the horizon. */
  sky: number
  haze: number
  /** Share of the sky the clouds fill, from 0 to 1. */
  clouds: number

  /** Placed in table order: earlier entries claim space first. */
  scatter: readonly Scatter[]
}

export const BiomeId = { Meadow: 0, Autumn: 1, Steppe: 2, Winter: 3 } as const
export type BiomeId = (typeof BiomeId)[keyof typeof BiomeId]

/** The land and season a map is set in, picked by its seed. */
export const BIOMES: Record<BiomeId, Biome> = {
  [BiomeId.Meadow]: {
    name: 'Meadow',
    relief: 1,
    forestThreshold: 0.18,
    riverChance: 0.8,

    ground: {
      lowland: 0x4d8a34,
      highland: 0x92a046,
      forest: 0x3f6330,
      dirt: 0x92805c,
      rock: 0x8a857a,
      road: 0xa8946e,
      furrow: 0x69573f,
      ridge: 0x827050,
      shore: 0xb3aa80,
      riverbed: 0x4f7a6a,
    },
    props: {},
    water: 0x4c869c,
    foam: 0xd8f0ee,

    sunColor: 0xffdcae,
    ambientColor: 0xa9c2ff,
    sky: 0x5c9ed8,
    haze: 0xc3d9e2,
    clouds: 0.5,

    scatter: [
      { prop: PropId.Boulder, spacing: 34, open: 0.2, forest: 0.12 },
      { prop: PropId.Oak, spacing: 8, open: 0.025, forest: 0.36 },
      { prop: PropId.Birch, spacing: 7, open: 0.01, forest: 0.14, shore: 0.1 },
      { prop: PropId.Pine, spacing: 5, open: 0.004, forest: 0.3 },
      { prop: PropId.Log, spacing: 22, open: 0.01, forest: 0.25 },
      { prop: PropId.Stump, spacing: 14, open: 0.01, forest: 0.12 },
      { prop: PropId.Rock, spacing: 13, open: 0.07, forest: 0.12, shore: 0.25 },
      { prop: PropId.Bush, spacing: 8, open: 0.05, forest: 0.24, shore: 0.12 },
      { prop: PropId.Reeds, spacing: 2.6, open: 0, forest: 0, shore: 0.4 },
      { prop: PropId.Flowers, spacing: 6, open: 0.13, forest: 0.03 },
      { prop: PropId.Grass, spacing: 4.2, open: 0.3, forest: 0.12, shore: 0.2 },
      { prop: PropId.Pebbles, spacing: 11, open: 0.08, forest: 0.05, shore: 0.4 },
    ],
  },

  [BiomeId.Autumn]: {
    name: 'Autumn',
    relief: 1.15,
    forestThreshold: 0.08,
    riverChance: 0.8,

    ground: {
      lowland: 0x72833e,
      highland: 0x9f9654,
      forest: 0x7c7048,
      dirt: 0x86725a,
      rock: 0x827b74,
      road: 0x9c8868,
      furrow: 0x5f4f3e,
      ridge: 0x786650,
      shore: 0xa69c78,
      riverbed: 0x4b6c64,
    },
    props: {
      leaves: 0x9e5a34,
      leavesLight: 0xcb8446,
      leavesDry: 0x9c8440,
      leavesDryLight: 0xcfb45c,
      leavesPale: 0xb39a48,
      leavesPaleLight: 0xdcc870,
      grass: 0x8f8a36,
      grassLight: 0xc4b04e,
      flowerCool: 0xc25a8a,
      moss: 0x8a8050,
    },
    water: 0x47788a,
    foam: 0xe2ecdf,

    sunColor: 0xffd3a0,
    ambientColor: 0xb4bcf0,
    sky: 0x7aa6cc,
    haze: 0xe6d3b8,
    clouds: 0.6,

    scatter: [
      { prop: PropId.Boulder, spacing: 34, open: 0.2, forest: 0.12 },
      { prop: PropId.Oak, spacing: 8, open: 0.035, forest: 0.42 },
      { prop: PropId.Birch, spacing: 6, open: 0.012, forest: 0.26, shore: 0.1 },
      { prop: PropId.Pine, spacing: 7, open: 0.003, forest: 0.1 },
      { prop: PropId.Log, spacing: 20, open: 0.015, forest: 0.3 },
      { prop: PropId.Stump, spacing: 13, open: 0.015, forest: 0.18 },
      { prop: PropId.DeadTree, spacing: 20, open: 0.02, forest: 0.08 },
      { prop: PropId.Rock, spacing: 13, open: 0.07, forest: 0.12, shore: 0.25 },
      { prop: PropId.Bush, spacing: 8, open: 0.05, forest: 0.22, shore: 0.1 },
      { prop: PropId.Reeds, spacing: 2.6, open: 0, forest: 0, shore: 0.4 },
      { prop: PropId.Flowers, spacing: 9, open: 0.06, forest: 0.03 },
      { prop: PropId.Grass, spacing: 4.2, open: 0.3, forest: 0.1, shore: 0.2 },
      { prop: PropId.Pebbles, spacing: 11, open: 0.08, forest: 0.05, shore: 0.4 },
    ],
  },

  [BiomeId.Steppe]: {
    name: 'Steppe',
    relief: 0.75,
    forestThreshold: 0.42,
    riverChance: 0.55,

    ground: {
      lowland: 0x959c58,
      highland: 0xbdb27c,
      forest: 0x7d8648,
      dirt: 0xa88e6c,
      rock: 0xa08c78,
      road: 0xc0a884,
      furrow: 0x7c664a,
      ridge: 0x9a825e,
      shore: 0xcabc94,
      riverbed: 0x5d8a78,
    },
    props: {
      rock: 0xa07f62,
      rockLight: 0xd0ae86,
      leaves: 0x66803a,
      leavesLight: 0x9aab4e,
      leavesDry: 0x86863a,
      leavesDryLight: 0xbdb355,
      leavesPale: 0x7c9440,
      leavesPaleLight: 0xb5bf60,
      grass: 0x9e9850,
      grassLight: 0xcfc47e,
      moss: 0xa08a5c,
      flowerCool: 0xd65a4a,
    },
    water: 0x4c9c9c,
    foam: 0xe9f2dc,

    sunColor: 0xffddb0,
    ambientColor: 0xb6c4f2,
    sky: 0x4f9adb,
    haze: 0xeadfc2,
    clouds: 0.3,

    scatter: [
      { prop: PropId.Boulder, spacing: 28, open: 0.3, forest: 0.2 },
      { prop: PropId.Poplar, spacing: 8, open: 0.006, forest: 0.3, shore: 0.12 },
      { prop: PropId.Oak, spacing: 11, open: 0.012, forest: 0.25 },
      { prop: PropId.DeadTree, spacing: 24, open: 0.08, forest: 0.1 },
      { prop: PropId.Rock, spacing: 11, open: 0.13, forest: 0.12, shore: 0.25 },
      { prop: PropId.Bush, spacing: 9, open: 0.09, forest: 0.2, shore: 0.2 },
      { prop: PropId.Reeds, spacing: 2.6, open: 0, forest: 0, shore: 0.45 },
      { prop: PropId.Flowers, spacing: 11, open: 0.06, forest: 0.03 },
      { prop: PropId.Grass, spacing: 4, open: 0.34, forest: 0.25, shore: 0.25 },
      { prop: PropId.Pebbles, spacing: 9, open: 0.14, forest: 0.1, shore: 0.4 },
    ],
  },

  [BiomeId.Winter]: {
    name: 'Winter',
    relief: 1.2,
    forestThreshold: 0.14,
    riverChance: 0.8,
    frozen: true,

    ground: {
      lowland: 0xb9c8d2,
      highland: 0xdde6ea,
      forest: 0x9aa9a8,
      dirt: 0x8d8984,
      rock: 0x7b8088,
      road: 0x8f8880,
      furrow: 0x858280,
      ridge: 0xc6cfd4,
      shore: 0xa9b4b6,
      riverbed: 0x86aabb,
    },
    props: {
      needles: 0x3a665a,
      needlesLight: 0x7fa39c,
      needlesTip: 0xe6eef0,
      rock: 0x7c8086,
      rockLight: 0xe3ebef,
      moss: 0xe3ebef,
      leaves: 0x6e6a50,
      leavesLight: 0xd6e0e4,
      leavesDry: 0x7c6a48,
      leavesDryLight: 0xdfe6e6,
      leavesPale: 0x8c8064,
      leavesPaleLight: 0xe2e9ea,
      woodLight: 0xccd2d2,
      thatchLight: 0xe6edf0,
      slateLight: 0xe6edf0,
      canvasLight: 0xeef2f2,
      hayLight: 0xe4e4d4,
      grass: 0x9c9670,
      grassLight: 0xc9c6a4,
      wheat: 0xa3925c,
      wheatLight: 0xd8d4b8,
      cabbage: 0x7b9080,
      cabbageLight: 0xdfe8e8,
      reed: 0xa39a6c,
    },
    water: 0x9cc8da,
    foam: 0xeef7fa,

    sunColor: 0xffe2c8,
    ambientColor: 0xa4baf2,
    sky: 0x8fb4d2,
    haze: 0xdce6ec,
    clouds: 0.7,

    scatter: [
      { prop: PropId.Boulder, spacing: 32, open: 0.22, forest: 0.12 },
      { prop: PropId.Pine, spacing: 4.8, open: 0.01, forest: 0.42 },
      { prop: PropId.Birch, spacing: 10, open: 0.008, forest: 0.12, shore: 0.1 },
      { prop: PropId.DeadTree, spacing: 14, open: 0.03, forest: 0.12 },
      { prop: PropId.Log, spacing: 22, open: 0.01, forest: 0.25 },
      { prop: PropId.Stump, spacing: 13, open: 0.015, forest: 0.18 },
      { prop: PropId.Rock, spacing: 12, open: 0.09, forest: 0.14, shore: 0.25 },
      { prop: PropId.Bush, spacing: 10, open: 0.04, forest: 0.14, shore: 0.1 },
      { prop: PropId.Reeds, spacing: 3, open: 0, forest: 0, shore: 0.35 },
      { prop: PropId.Grass, spacing: 5.5, open: 0.14, forest: 0.06, shore: 0.1 },
      { prop: PropId.Pebbles, spacing: 12, open: 0.05, forest: 0.03, shore: 0.2 },
    ],
  },
}

export const CAMERA = {
  /** Metres from the camera beyond which nothing is drawn; reaches the far end of the `BACKDROP`. */
  viewDistance: 2600,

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
}

/** Sun, sky light and post-processing behind the miniature look (see docs/design/art-style.md). */
export const LIGHTING = {
  /** Lux. The colors of the sun, sky light and sky belong to each of the `BIOMES`. */
  sunIlluminance: 6500,
  /** Direction the sunlight travels; a fairly low sun casts long, readable shadows. */
  sunDirection: [-1, -1, -0.6] as const,

  ambientBrightness: 420,

  /** Metres from the camera that receive shadows, enough to cover the view at `CAMERA.maxDistance`. */
  shadowDistance: 350,
  /** Metres covered by the sharpest shadow cascade. */
  firstShadowCascade: 30,

  /** Metres around a point that ambient occlusion searches for nearby geometry. */
  occlusionRadius: 1.5,
}

/** Air between the camera and the land: far ground fades into the biome's `haze`, and cloud shadows drift over the field. */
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

/** Metres per second the river's ripples drift. */
export const RIVER_FLOW = 1.3

/** Radians per second a windmill's sails turn. */
export const WINDMILL_SPEED = 0.5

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
  radius: 0.55,
  lift: 0.03,
  segments: 24,
  width: 2,
  /** White like the selected unit cards in the HUD. */
  color: 0xffffff,
}

export const KEYS = {
  panForward: ['KeyW', 'ArrowUp'],
  panBack: ['KeyS', 'ArrowDown'],
  panLeft: ['KeyA', 'ArrowLeft'],
  panRight: ['KeyD', 'ArrowRight'],
  rotateLeft: ['KeyQ'],
  rotateRight: ['KeyE'],

  selectAll: ['KeyA'],
  split: ['KeyX'],
  join: ['KeyC'],
  lodDebug: ['KeyL'],

  pause: ['Space', 'KeyP', 'Pause'],
  speedUp: ['Equal', 'NumpadAdd'],
  speedDown: ['Minus', 'NumpadSubtract'],

  ctrl: ['ControlLeft', 'ControlRight'],
  shift: ['ShiftLeft', 'ShiftRight'],
} satisfies Record<string, readonly string[]>
