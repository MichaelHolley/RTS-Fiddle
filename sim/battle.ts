import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { Transform } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import { pointerMove, pressButton, pressKey, releaseButton, releaseKey } from '@dylanebert/shallot/input'
import { attachTexture, captureTexture, worldToViewport } from '@dylanebert/shallot/rendering'
import { openGpuApp } from '@dylanebert/shallot/testing/gpu'
import { RtsPlugin } from '../src/app'
import { BattleSetup } from '../src/battleSetup'
import { CameraOrbit } from '../src/camera/rtsCamera'
import { CAMERA, FactionId, KEYS } from '../src/config'
import { orderAttack } from '../src/input/commands'
import { SelectionRequest } from '../src/input/selection'
import { UnitActionRequest } from '../src/input/unitActions'
import type { UnitActionId } from '../src/input/unitActions'
import { RtsView } from '../src/scene/world'
import { FogOfWar } from '../src/ui/fogOfWar'
import { surfaceHeight, Terrain, terrainHeight } from '../src/terrain/heightmap'
import { AttackOrder, Combatant, Soldier, Unit } from '../src/units/components'
import type { Point } from '../src/units/formation'
import { bodyOf } from '../src/units/movement'
import { createChecks } from './checks'
import { encodePng } from './png'

const TICKS_PER_SECOND = 60
const FRAME_SECONDS = 1 / 60
const VIEW = { width: 1280, height: 720 }

/** Slow enough that drawing never advances the battle. Not a pause, so a scenario can press the pause key. */
const FROZEN_TIME_SCALE = 1e-9
/** Fewer distinct colors than this in a frame means nothing was drawn. */
const MIN_FRAME_COLORS = 64

/** Camera distance per metre of radius that keeps a group of soldiers in view. */
const FIT_DISTANCE = 2.2
const FIT_MIN_DISTANCE = 40
/** Close enough that neighbouring soldiers are well apart on screen, so a click hits the one it is aimed at. */
const CLICK_DISTANCE = 40

/** Two seconds, long enough for the camera to glide across the map. */
const CAMERA_SETTLE_FRAMES = 120

const UNITS = [Unit]
const SOLDIERS = [Soldier, Combatant]

export interface BattleOptions {
  /** Path prefix of the screenshots. */
  output: string
  setup: Partial<BattleSetup>
  /** Simulated seconds to take a screenshot at. */
  shotTimes: readonly number[]
}

interface Failure {
  check: string
  detail: string
  /** Simulated seconds when it first happened. */
  at: number
  count: number
}

/**
 * Plays the real game without a browser: the battle runs as fast as the CPU allows, orders go through the game's own
 * mouse and keyboard handling, and frames come from its renderer. Drawing never advances the battle, so looking at it
 * doesn't change the outcome.
 */
export class Battle {
  readonly world: World
  readonly failures = new Map<string, Failure>()
  readonly shots: string[] = []
  readonly tickTimes: number[] = []
  readonly startStrength: readonly number[]

  private readonly options: BattleOptions
  private readonly check: (seconds: number) => void
  private readonly close: () => void

  private constructor(world: World, options: BattleOptions, close: () => void) {
    this.world = world
    this.options = options
    this.close = close
    this.check = createChecks(world, (check, detail) => this.fail(check, detail))
    this.startStrength = this.strength()
  }

  static async open(options: BattleOptions): Promise<Battle> {
    const app = await openGpuApp({
      plugins: [
        RtsPlugin,
        {
          name: 'SimView',
          dependencies: [RtsPlugin],
          initialize: (world) => void attachTexture(world, world.resource(RtsView).camera, VIEW),
        },
      ],
      setup: (world) => void Object.assign(world.resource(BattleSetup), options.setup),
    })

    const { world } = app
    world.setTimeScale(FROZEN_TIME_SCALE)
    return new Battle(world, options, () => app.dispose())
  }

  dispose(): void {
    this.close()
  }

  /** Simulated seconds since the start. */
  get seconds(): number {
    return this.tickTimes.length / TICKS_PER_SECOND
  }

  /** Records a failure; repeats of the same `check` are counted, keeping the first detail. */
  fail(check: string, detail: string): void {
    const known = this.failures.get(check)
    if (known) known.count++
    else this.failures.set(check, { check, detail, at: this.seconds, count: 1 })
  }

  expect(what: string, ok: boolean, detail = ''): void {
    if (!ok) this.fail(what, detail)
  }

  // --- Reading the battlefield ---

  units(faction?: FactionId): number[] {
    const factions = this.world.storage(Unit).faction
    return [...this.world.query(UNITS)].filter((unit) => faction === undefined || factions.get(unit) === faction)
  }

  soldiers(unit?: number): number[] {
    const owner = this.world.storage(Soldier).unit
    return [...this.world.query(SOLDIERS)].filter((eid) => unit === undefined || owner.get(eid) === unit)
  }

  /** Living soldiers, indexed by `FactionId`. */
  strength(): number[] {
    const { faction } = this.world.storage(Unit)
    const owner = this.world.storage(Soldier).unit

    const strength = Object.values(FactionId).map(() => 0)
    for (const eid of this.world.query(SOLDIERS)) strength[faction.get(owner.get(eid))]++
    return strength
  }

  center(unit: number): Point {
    const { center } = this.world.storage(Unit)
    return { x: center.x.get(unit), z: center.z.get(unit) }
  }

  /** Whether the unit has reached its destination. */
  halted(unit: number): boolean {
    const { destination } = this.world.storage(Unit)
    const { x, z } = this.center(unit)
    return x === destination.x.get(unit) && z === destination.z.get(unit)
  }

  /** Hash of every soldier's unit, position and health: equal fingerprints mean the same battle. */
  fingerprint(): string {
    const owner = this.world.storage(Soldier).unit
    const { health } = this.world.storage(Combatant)
    const { translation } = this.world.storage(Transform)

    const hash = new Bun.CryptoHasher('sha1')
    for (const eid of this.world.query(SOLDIERS)) {
      hash.update(
        new Float64Array([eid, owner.get(eid), translation.x.get(eid), translation.z.get(eid), health.get(eid)]),
      )
    }

    return hash.digest('hex').slice(0, 12)
  }

  // --- Time ---

  async run(seconds: number): Promise<void> {
    const ticks = Math.round(seconds * TICKS_PER_SECOND)
    for (let i = 0; i < ticks; i++) await this.tick()
  }

  /** Runs until `done`, checked every simulated second; not getting there within `limit` seconds is a failure. */
  async runUntil(what: string, limit: number, done: () => boolean): Promise<void> {
    const end = this.seconds + limit
    while (!done()) {
      if (this.seconds >= end) {
        this.fail(what, `not after ${limit} s`)
        return
      }
      await this.run(1)
    }
  }

  /** Both sides attack whatever enemy unit is nearest until one is wiped out. */
  async fight(limit: number): Promise<void> {
    await this.runUntil('the battle ends', limit, () => {
      this.attackNearest()
      return this.strength().some((soldiers) => soldiers === 0)
    })
  }

  private async tick(): Promise<void> {
    if (this.tickTimes.length === 0) await this.takeTimedShot()

    const start = performance.now()
    this.world.tick()
    this.tickTimes.push(performance.now() - start)

    if (this.tickTimes.length % TICKS_PER_SECOND === 0) this.check(this.seconds)
    await this.takeTimedShot()
  }

  private async takeTimedShot(): Promise<void> {
    const ticks = this.tickTimes.length
    if (!this.options.shotTimes.some((at) => Math.round(at * TICKS_PER_SECOND) === ticks)) return

    await this.shot(`${Number(this.seconds.toFixed(2))}s`)
  }

  private attackNearest(): void {
    const { faction } = this.world.storage(Unit)
    const units = this.units().map((unit) => ({ unit, faction: faction.get(unit), ...this.center(unit) }))

    for (const own of units) {
      if (this.world.has(own.unit, AttackOrder)) continue

      let target = -1
      let nearest = Infinity
      for (const other of units) {
        const distance = Math.hypot(other.x - own.x, other.z - own.z)
        if (other.faction === own.faction || distance >= nearest) continue
        nearest = distance
        target = other.unit
      }

      orderAttack(this.world, [own.unit], target)
    }
  }

  // --- Playing: each of these takes no simulated time, like orders given while the game is paused ---

  /** Selects units the way a click on their HUD cards does. */
  select(units: readonly number[]): void {
    this.world.resource(SelectionRequest).units = [...units]
    this.frame()
  }

  /** Runs a unit action the way a click on its HUD button does. */
  clickAction(action: UnitActionId): void {
    this.world.resource(UnitActionRequest).action = action
    this.frame()
  }

  /** Left-clicks one of the unit's soldiers. */
  clickUnit(unit: number): void {
    this.pointAtUnit(unit)
    this.press('left')
  }

  /** Right-clicks the ground: the selection moves there. */
  move(to: Point): void {
    this.look(to, CAMERA.maxDistance)
    this.pointAt(to)
    this.press('right')
  }

  /** Right-clicks one of the unit's soldiers: the selection attacks it. */
  attack(unit: number): void {
    this.pointAtUnit(unit)
    this.press('right')
  }

  /** Right-drags along the ground: the selection forms its front rank on that line. */
  dragFrontage(from: Point, to: Point): void {
    this.look({ x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }, CAMERA.maxDistance)
    this.pointAt(from)
    this.press('right', () => this.pointAt(to))
  }

  /** Aims the commanded side's artillery and left-clicks the ground: the shell is on its way. */
  strike(at: Point): void {
    this.look(at, CAMERA.maxDistance)
    this.key(KEYS.artillery[0])
    this.pointAt(at)
    this.press('left')
  }

  /** Presses a key by `KeyboardEvent.code`, optionally with others held. */
  key(code: string, ...held: readonly string[]): void {
    for (const other of held) pressKey(this.world, other)

    pressKey(this.world, code)
    this.frame()

    for (const other of [code, ...held]) releaseKey(this.world, other)
    this.frame()
  }

  private press(button: 'left' | 'right', drag?: () => void): void {
    pressButton(this.world, button)
    this.frame()

    if (drag) {
      drag()
      this.frame()
    }

    releaseButton(this.world, button)
    this.frame()
  }

  private pointAt({ x, z }: Point, height = 0): void {
    const y = surfaceHeight(this.world.resource(Terrain), x, z) + height
    const screen = worldToViewport(this.world, this.world.resource(RtsView).camera, [x, y, z])
    if (!screen || screen[0] < 0 || screen[0] > VIEW.width || screen[1] < 0 || screen[1] > VIEW.height) {
      throw new Error(`(${x.toFixed(1)}, ${z.toFixed(1)}) is not on screen`)
    }

    pointerMove(this.world, screen[0], screen[1])
  }

  private pointAtUnit(unit: number): void {
    const [soldier] = this.soldiers(unit)
    if (soldier === undefined) throw new Error(`unit ${unit} has no soldiers`)

    const { translation } = this.world.storage(Transform)
    const at = { x: translation.x.get(soldier), z: translation.z.get(soldier) }

    this.look(at, CLICK_DISTANCE)
    this.pointAt(at, bodyOf(this.world, unit).centerHeight)
  }

  // --- Looking ---

  /** Points the camera at the ground from `distance` metres, at the tilt the game gives that zoom. */
  look({ x, z }: Point, distance: number): void {
    const orbit = this.world.resource(CameraOrbit)
    orbit.pan = { x, y: terrainHeight(this.world.resource(Terrain), x, z), z }
    orbit.distance = Math.min(Math.max(distance, CAMERA.minDistance), CAMERA.maxDistance)

    // Jump there instead of gliding.
    orbit.shown = null
    this.world.resource(FogOfWar).shown = null

    // Away from the edges, where the pointer would pan the camera.
    pointerMove(this.world, { x: VIEW.width / 2, y: VIEW.height / 2, hover: true })
    this.frame()
  }

  /** Where the camera looks once it has had time to finish gliding. */
  settledView(): Point {
    for (let i = 0; i < CAMERA_SETTLE_FRAMES; i++) this.frame()

    const { x, z } = this.world.resource(CameraOrbit).pan
    return { x, z }
  }

  /** Frames every soldier of `units`. */
  lookAtUnits(units: readonly number[]): void {
    const { center, radius } = this.bounds(units)
    this.look(center, Math.max(radius * FIT_DISTANCE, FIT_MIN_DISTANCE))
  }

  /** Saves a frame from the given camera; by default of everyone, or of Blue while the armies are too far apart for one. */
  async shot(label: string, view?: { at: Point; distance: number }): Promise<void> {
    if (view) this.look(view.at, view.distance)
    else {
      const everyone = this.units()
      const fits = this.bounds(everyone).radius * FIT_DISTANCE <= CAMERA.maxDistance
      const blue = this.units(FactionId.Blue)

      this.lookAtUnits(fits || blue.length === 0 ? everyone : blue)
    }

    const { width, height, rgba } = await captureTexture(this.world, this.world.resource(RtsView).camera)
    const colors = new Set(new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.byteLength / 4))
    if (colors.size < MIN_FRAME_COLORS) this.fail('blank frame', `"${label}" has ${colors.size} colors`)

    const path = `${this.options.output}-${label}.png`
    await mkdir(dirname(path), { recursive: true })
    await Bun.write(path, encodePng(width, height, rgba))
    this.shots.push(path)
  }

  private bounds(units: readonly number[]): { center: Point; radius: number } {
    const wanted = new Set(units)
    const owner = this.world.storage(Soldier).unit
    const { translation } = this.world.storage(Transform)

    const members = this.soldiers().filter((eid) => wanted.has(owner.get(eid)))
    const xs = members.map((eid) => translation.x.get(eid))
    const zs = members.map((eid) => translation.z.get(eid))

    const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    return {
      center: { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 },
      radius: Math.hypot(maxX - minX, maxZ - minZ) / 2,
    }
  }

  /** Runs the game's input, camera and drawing once without advancing the battle. */
  private frame(): void {
    this.world.step(FRAME_SECONDS)
  }
}
