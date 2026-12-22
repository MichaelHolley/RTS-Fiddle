import './style.css'
import { runApp, shallotDark } from '@dylanebert/shallot'
import type { World } from '@dylanebert/shallot'
import { RtsPlugin } from './app'
import { BattleSetup } from './battleSetup'
import { mountUi } from './ui/hud'

/** `?seed=` in the URL replays that map. */
function applyUrlSeed(world: World): void {
  const seed = Number.parseInt(new URLSearchParams(location.search).get('seed') ?? '', 10)
  if (Number.isInteger(seed)) world.resource(BattleSetup).seed = seed
}

const bootstrap = document.querySelector<HTMLElement>('[data-shallot-bootstrap]') ?? undefined
await runApp({ plugins: [RtsPlugin], loading: shallotDark({ bootstrap }), setup: applyUrlSeed, ui: mountUi })
