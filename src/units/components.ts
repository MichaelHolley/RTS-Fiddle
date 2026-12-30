import { component, entity, f32, i32, u32, vec3 } from '@dylanebert/shallot'

/** `type` is a `UnitTypeId`, `faction` a `FactionId`. */
export const Unit = component('Unit', {
  type: u32,
  faction: u32,
  center: vec3,
  destination: vec3,
  facing: f32,
  files: u32,
  ranks: u32,
})

export const Selected = component('Selected', {})
/** On a unit ordered to attack the enemy unit `target`; see `attack.ts`. */
export const AttackOrder = component('AttackOrder', { target: entity })
/** On a unit ordered together with slower units: the metres per second it marches at until its next order. */
export const MarchSpeed = component('MarchSpeed', { speed: f32 })
/** On a unit holding a formation; `type` is a `FormationId`. */
export const HeldFormation = component('HeldFormation', { type: u32 })

export const Soldier = component('Soldier', { unit: entity, slotX: f32, slotZ: f32 })
/** `turn` counts down the ticks a soldier sticks to the side it is passing an obstacle on, its sign being that side. */
export const MoveTarget = component('MoveTarget', { x: f32, z: f32, heading: f32, turn: i32 })

/** `running` and `covering` (shield overhead) are 0 or 1 and, with `phase`, make up the pose as of the last tick. */
export const SoldierAnimation = component('SoldierAnimation', {
  phase: f32,
  cycleLength: f32,
  lastX: f32,
  lastZ: f32,
  lastHeading: f32,
  running: u32,
  covering: u32,
})

/**
 * `cooldown` is the seconds until the soldier's next blow or shot. A walker fires and stomps at the same time, so
 * `stomp` counts down to its next blow and `cooldown` only to its next shot.
 */
export const Combatant = component('Combatant', { health: f32, cooldown: f32, stomp: f32 })
