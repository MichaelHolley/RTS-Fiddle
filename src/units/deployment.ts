import { ARMY_DISTANCE, CAMERA, DEPLOY_CLEAR_RADIUS, FactionId } from '../config'
import type { Point } from './formation'

export interface Deployment {
  origin: Point
  facing: number
}

/** The armies face each other `ARMY_DISTANCE` apart across the map center; Blue faces away from the starting camera. */
export function deployment(faction: FactionId): Deployment {
  const facing = CAMERA.yaw + Math.PI * (faction + 1)
  const back = ARMY_DISTANCE / 2
  return { origin: { x: -Math.sin(facing) * back, z: -Math.cos(facing) * back }, facing }
}

const ORIGINS = Object.values(FactionId).map((faction) => deployment(faction).origin)

/** Whether something reaching `radius` metres around a position would stand where an army deploys. */
export function nearDeployment(x: number, z: number, radius: number): boolean {
  return ORIGINS.some((origin) => Math.hypot(x - origin.x, z - origin.z) < DEPLOY_CLEAR_RADIUS + radius)
}
