import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { FactionId, FACTIONS, UNIT_TYPES, UnitTypeId } from '../src/config'
import { Battle } from './battle'
import { SCENARIOS } from './scenarios'
import type { Scenario } from './scenarios'

const OUTPUT = join(import.meta.dir, 'out')
const DEFAULT_SEED = '1'

const USAGE = `Plays battles without a browser, checks them and saves screenshots to sim/out.

bun run sim [scenario…] [options]     all scenarios by default; exits with 1 if a check fails

Scenarios:
${Object.entries(SCENARIOS)
  .map(([name, { description }]) => `  ${name.padEnd(10)}${description}`)
  .join('\n')}
  file.ts   Any file inside the repo whose default export is a \`Scenario\`; sim/out is ignored by git

Options:
  --seed 1,2,3                  Maps and dice to play, default ${DEFAULT_SEED}
  --blue vanguard:3,trooper:2   Army instead of the scenario's, front line first; also --red
  --shots 0,30,60               Also save a screenshot at these simulated seconds`

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`)
  process.exit(2)
}

function parseNumbers(option: string, text: string): number[] {
  const numbers = text.split(',').map(Number)
  if (text === '' || numbers.some((number) => !Number.isFinite(number) || number < 0)) {
    fail(`--${option}: "${text}" is not a list of numbers`)
  }

  return numbers
}

function parseArmy(text: string): UnitTypeId[] {
  return text.split(',').flatMap((entry) => {
    const [name, count = '1'] = entry.split(':')
    const type = Object.values(UnitTypeId).find((id) => UNIT_TYPES[id].name.toLowerCase() === name.toLowerCase())
    if (type === undefined || !/^\d+$/.test(count)) fail(`"${entry}" is not a unit type and count`)

    return Array<UnitTypeId>(Number(count)).fill(type)
  })
}

async function loadScenario(name: string): Promise<Scenario> {
  if (name.endsWith('.ts')) return ((await import(resolve(name))) as { default: Scenario }).default
  return SCENARIOS[name] ?? fail(`Unknown scenario "${name}"`)
}

function outcome(battle: Battle): string {
  const factions = Object.values(FactionId)
  const strength = battle.strength()
  const armies = factions.map((id) => `${FACTIONS[id].name} ${battle.startStrength[id]} → ${strength[id]}`).join(', ')

  const standing = factions.filter((id) => strength[id] > 0)
  const fought = factions.every((id) => battle.startStrength[id] > 0)
  const winner = fought && standing.length === 1 ? `, ${FACTIONS[standing[0]].name} wins` : ''

  return `${armies} after ${battle.seconds.toFixed(0)} s${winner}`
}

function tickSummary(times: readonly number[]): string {
  if (times.length === 0) return 'none'

  const sorted = times.toSorted((a, b) => a - b)
  const average = times.reduce((sum, time) => sum + time, 0) / times.length
  const p99 = sorted[Math.floor(sorted.length * 0.99)]

  return `average ${average.toFixed(2)} ms, 99% under ${p99.toFixed(2)} ms, slowest ${sorted.at(-1)!.toFixed(2)} ms`
}

/** Plays one scenario on one seed, prints its report and returns whether it passed. */
async function play(name: string, scenario: Scenario, seed: number): Promise<boolean> {
  const label = `${name.replace(/^.*\/|\.ts$/g, '')}-seed${seed}`
  const armies = {
    [FactionId.Blue]: scenario.armies?.[FactionId.Blue] ?? FACTIONS[FactionId.Blue].army,
    [FactionId.Red]: scenario.armies?.[FactionId.Red] ?? FACTIONS[FactionId.Red].army,
  }

  if (values.blue !== undefined) armies[FactionId.Blue] = parseArmy(values.blue)
  if (values.red !== undefined) armies[FactionId.Red] = parseArmy(values.red)

  const battle = await Battle.open({ output: join(OUTPUT, label), setup: { seed, armies }, shotTimes })

  try {
    await scenario.play(battle)
  } catch (error) {
    battle.fail('crashed', error instanceof Error ? (error.stack ?? error.message) : String(error))
  }

  const failures = [...battle.failures.values()]
  console.log(`${failures.length === 0 ? 'PASS' : 'FAIL'} ${label}`)
  for (const { check, detail, at, count } of failures) {
    console.log(`  ✗ ${check}${detail && `: ${detail}`} (at ${at.toFixed(0)} s${count > 1 ? `, ${count} times` : ''})`)
  }
  console.log(`  outcome      ${outcome(battle)}`)
  console.log(`  tick time    ${tickSummary(battle.tickTimes)}`)
  console.log(`  fingerprint  ${battle.fingerprint()}`)
  for (const path of battle.shots) console.log(`  screenshot   ${path}`)

  battle.dispose()
  return failures.length === 0
}

function parseOptions() {
  try {
    return parseArgs({
      allowPositionals: true,

      options: {
        seed: { type: 'string', default: DEFAULT_SEED },
        blue: { type: 'string' },
        red: { type: 'string' },
        shots: { type: 'string' },
        help: { type: 'boolean' },
      },
    })
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error))
  }
}

const { values, positionals } = parseOptions()
if (values.help) {
  console.log(USAGE)
  process.exit(0)
}

const names = positionals.length > 0 ? positionals : Object.keys(SCENARIOS)
const seeds = parseNumbers('seed', values.seed)
const shotTimes = values.shots === undefined ? [] : parseNumbers('shots', values.shots)
const scenarios = await Promise.all(names.map(async (name) => ({ name, scenario: await loadScenario(name) })))

let passed = true
for (const { name, scenario } of scenarios) {
  for (const seed of seeds) passed = (await play(name, scenario, seed)) && passed
}

process.exit(passed ? 0 : 1)
