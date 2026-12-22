import { join } from 'node:path'
import { plugin } from 'bun'
import { shallot } from '@dylanebert/shallot/bun'

const PUBLIC = join(import.meta.dir, '../public')

// The same shader transform `vite.config.ts` applies for the browser.
await plugin(shallot({ root: import.meta.dir }))

// The game loads assets by site path (`/models/…`), which only a web server resolves.
const browserFetch = globalThis.fetch
const assetFetch = (input: string | URL | Request, init?: RequestInit): Promise<Response> =>
  typeof input === 'string' && input.startsWith('/')
    ? Promise.resolve(new Response(Bun.file(join(PUBLIC, input))))
    : browserFetch(input, init)

globalThis.fetch = Object.assign(assetFetch, browserFetch)
