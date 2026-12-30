const SVG = 'http://www.w3.org/2000/svg'

/** SVG path of a pixel drawing: one string per row, `#` for a filled pixel. */
function pixelPath(rows: readonly string[]): string {
  return rows
    .flatMap((row, y) =>
      [...row.matchAll(/#+/g)].map(({ index, 0: run }) => `M${index} ${y}h${run.length}v1h-${run.length}z`),
    )
    .join('')
}

const SWORD = pixelPath([
  '.......##',
  '......###',
  '.....###.',
  '....###..',
  '#..###...',
  '##.##....',
  '.##......',
  '####.....',
  '##.##....',
])

const CARBINE = pixelPath([
  '.........',
  '..####...',
  '.........',
  '#########',
  '#######..',
  '##.##....',
  '#...#....',
  '....##...',
  '.........',
])

export const ICONS = {
  melee: SWORD,
  ranged: CARBINE,

  split: pixelPath([
    '....#....',
    '....#....',
    '..#.#.#..',
    '.##.#.##.',
    '###.#.###',
    '.##.#.##.',
    '..#.#.#..',
    '....#....',
    '....#....',
  ]),
  join: pixelPath([
    '...###...',
    '...###...',
    '...###...',
    '#..###..#',
    '##.###.##',
    '#..###..#',
    '...###...',
    '...###...',
    '...###...',
  ]),
  shieldWall: pixelPath([
    '.........',
    '##.###.##',
    '##.###.##',
    '##.#.#.##',
    '#..#.#..#',
    '##.#.#.##',
    '##.###.##',
    '##.###.##',
    '.........',
  ]),
  turtle: pixelPath([
    '.........',
    '...###...',
    '.##.#.##.',
    '###.#.###',
    '.........',
    '#.##.##.#',
    '#.##.##.#',
    '#.##.##.#',
    '.........',
  ]),
  camera: pixelPath([
    '.##.##...',
    '.##.##...',
    '.........',
    '######..#',
    '######.##',
    '#########',
    '######.##',
    '######..#',
    '.........',
  ]),
  artillery: pixelPath([
    '....#....',
    '..#####..',
    '.#..#..#.',
    '.#.....#.',
    '###.#.###',
    '.#.....#.',
    '.#..#..#.',
    '..#####..',
    '....#....',
  ]),

  pause: pixelPath([
    '.........',
    '.###.###.',
    '.###.###.',
    '.###.###.',
    '.###.###.',
    '.###.###.',
    '.###.###.',
    '.###.###.',
    '.........',
  ]),
  resume: pixelPath([
    '.........',
    '..##.....',
    '..####...',
    '..######.',
    '..#######',
    '..######.',
    '..####...',
    '..##.....',
    '.........',
  ]),
}

export const ICON_SIZE = 9

/** What a unit is doing, drawn ahead of its front rank: a facing arrow, spearheads or a clashing battle line. */
export const STATE_MARKS: Record<string, string> = {
  Moving: pixelPath([
    '..................####..................',
    '................########................',
    '..............####....####..............',
    '............####........####............',
  ]),

  Attacking: pixelPath([
    '........##.........##.........##........',
    '.......####.......####.......####.......',
    '......######.....######.....######......',
    '.....########...########...########.....',
  ]),

  Melee: pixelPath(['#'.repeat(40), '#'.repeat(40), '###.'.repeat(10), '.#..'.repeat(10)]),
}

export const STATE_MARK_SIZE = { width: 40, height: 4 }

/** An SVG that fills its CSS box; its paths take their color from CSS. */
export function pixelSvg(width: number, height: number): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
  svg.setAttribute('aria-hidden', 'true')
  return svg
}

export function addPath(svg: SVGSVGElement, className = '', shape = ''): SVGPathElement {
  const path = document.createElementNS(SVG, 'path')
  path.setAttribute('class', className)
  path.setAttribute('d', shape)

  svg.append(path)
  return path
}

export function icon(shape: string): SVGSVGElement {
  const svg = pixelSvg(ICON_SIZE, ICON_SIZE)
  svg.classList.add('icon')
  addPath(svg, '', shape)
  return svg
}
