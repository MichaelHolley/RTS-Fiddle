import type { World } from '@dylanebert/shallot'
import { GAME_SPEEDS } from '../config'
import { hudButton, part, setLabel } from './dom'
import { icon, ICONS } from './pixelArt'

/** Pause and game-speed buttons mirroring the speed keys; picking a speed also resumes, as in Total War. */
export function mountSpeedControls(container: HTMLElement, world: World): () => void {
  const panel = part(container, 'plastic', 'div')
  panel.id = 'speed'

  const pause = hudButton(panel, 'speed-pause')
  pause.title = 'Space'
  pause.append(icon(ICONS.pause), icon(ICONS.resume))
  pause.addEventListener('click', () => (world.time.paused ? world.resume() : world.pause()))

  const speeds = GAME_SPEEDS.map((speed) => {
    const button = hudButton(panel, 'speed-step')
    button.textContent = `${speed}×`
    button.ariaLabel = `Speed ${speed}×`
    button.title = '+ and - change speed'
    button.addEventListener('click', () => {
      world.setTimeScale(speed)
      world.resume()
    })
    return { button, speed }
  })

  const notice = part(container, '', 'div')
  notice.id = 'paused'
  notice.role = 'status'
  part(notice, 'paused-title', 'div').textContent = 'Paused'
  part(notice, 'paused-hint', 'div').textContent = 'Give orders now, press Space to resume'

  return () => {
    const { paused, scale } = world.time
    setLabel(pause, paused ? 'Resume' : 'Pause')
    panel.classList.toggle('paused', paused)
    notice.classList.toggle('visible', paused)
    for (const { button, speed } of speeds) button.classList.toggle('active', speed === scale)
  }
}
