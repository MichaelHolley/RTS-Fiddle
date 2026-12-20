import type { World } from '@dylanebert/shallot'
import { GAME_SPEEDS } from '../config'

/** Pause and game-speed buttons mirroring the speed keys; picking a speed also resumes, as in Total War. */
export function mountSpeedControls(container: HTMLElement, world: World): () => void {
  const panel = document.createElement('div')
  panel.id = 'speed'
  container.append(panel)
  const button = (label: string, title: string, onClick: () => void): HTMLButtonElement => {
    const element = document.createElement('button')
    element.type = 'button'
    element.tabIndex = -1
    element.textContent = label
    element.title = title
    // A focused button would also be clicked by Space, undoing the pause key.
    element.addEventListener('mousedown', (event) => event.preventDefault())
    element.addEventListener('click', onClick)
    panel.append(element)
    return element
  }
  const pause = button('❚❚', 'Pause (Space)', () => (world.time.paused ? world.resume() : world.pause()))
  const speeds = GAME_SPEEDS.map((speed) =>
    button(`${speed}×`, 'Game speed (+/-)', () => {
      world.setTimeScale(speed)
      world.resume()
    }),
  )
  const banner = document.createElement('div')
  banner.id = 'paused-banner'
  banner.textContent = 'Paused'
  container.append(banner)

  return () => {
    const { paused, scale } = world.time
    pause.classList.toggle('active', paused)
    panel.classList.toggle('paused', paused)
    banner.classList.toggle('visible', paused)
    speeds.forEach((element, index) => element.classList.toggle('active', GAME_SPEEDS[index] === scale))
  }
}
