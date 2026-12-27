import { addPath, pixelSvg } from './pixelArt'

const WIDTH = 40
const HEIGHT = 20

/** Largest distance between pips. Wide units pack their files tighter and deep ones their ranks, so a thin line stays visible. */
const MAX_PITCH = 4
/** Machines are few, so each gets a pip that shows its bulk. */
const MAX_WALKER_PITCH = 16
/** Pip left edge and width as shares of the pitch, on whole pixels at `MAX_PITCH`. Ranged infantry stands slimmer. */
const PIP = { melee: { left: 0, width: 0.75 }, ranged: { left: 0.25, width: 0.5 } }
const PIP_HEIGHT = 0.75

interface FormationGlyph {
  root: SVGSVGElement
  update(files: number, soldiers: number, fullStrength: number): void
}

/**
 * A unit seen from above, front rank on top: one pip per living soldier in the unit's current files and ranks, and an
 * empty socket for every casualty, rear ranks first.
 */
export function formationGlyph(ranged: boolean, walker = false): FormationGlyph {
  const root = pixelSvg(WIDTH, HEIGHT)
  root.classList.add('formation')

  const sockets = addPath(root, 'sockets')
  const pips = addPath(root, 'pips')

  const maxPitch = walker ? MAX_WALKER_PITCH : MAX_PITCH
  const pip = ranged ? PIP.ranged : PIP.melee
  let drawn = ''

  return {
    root,
    update(files, soldiers, fullStrength) {
      const key = `${files} ${soldiers} ${fullStrength}`
      if (drawn === key) return
      drawn = key

      const slots = Math.max(soldiers, fullStrength)
      const columns = Math.max(Math.min(files, slots), 1)
      const ranks = Math.ceil(slots / columns)
      const filePitch = Math.min(maxPitch, WIDTH / columns)
      const rankPitch = Math.min(maxPitch, HEIGHT / ranks)
      const left = (WIDTH - columns * filePitch) / 2

      const block = (count: number): string => {
        let path = ''
        for (let i = 0; i < count; i++) {
          const rank = Math.floor(i / columns)
          const inRank = Math.min(columns, count - rank * columns)
          const file = (i % columns) + Math.floor((columns - inRank) / 2)

          const x = left + (file + pip.left) * filePitch
          path += `M${x} ${rank * rankPitch}h${pip.width * filePitch}v${PIP_HEIGHT * rankPitch}h${-pip.width * filePitch}z`
        }
        return path
      }

      sockets.setAttribute('d', block(slots))
      pips.setAttribute('d', block(soldiers))
    },
  }
}
