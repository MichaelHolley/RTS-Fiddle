import { copyFile, mkdir, rm } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { parseArgs } from 'node:util'
import { RUN_CYCLE_LENGTH } from '../../src/config'
import { parseGlb } from '../../src/scene/gltf'
import { checkModel, RUN_FRAMES } from './checks'

const ROOT = join(import.meta.dir, '../..')
const OUTPUT = join(import.meta.dir, 'out')
const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender'

interface LegacyModel {
  /** What its objects are named after. */
  name: string
  /** Its idle action; without one it stands in the rest pose. */
  idle?: string
  /** Share of the LOD mesh's triangles kept for the far mesh. */
  farRatio: number
  /** Bone whose parts the far mesh doesn't simplify, for thin shapes like a rifle. */
  farKeep?: string
}

/** Models built by script as one mesh, by `.blend` name. A model built from pieces needs no entry. */
const LEGACY_MODELS: Record<string, LegacyModel> = {
  trooper: { name: 'Trooper', idle: 'Aim', farRatio: 0.22, farKeep: 'gun' },
  vanguard: { name: 'Vanguard', farRatio: 0.2 },
}

const USAGE = `Exports a soldier model, checks it and renders a preview.

bun run model <name|file.blend> [--check]

  <name>    assets/<name>.blend, exported to public/models/<name>.glb if it passes
  <file>    Any other .blend, for trying things out; never touches public/
  --check   Leave public/ as it is

Set BLENDER to the Blender executable if it isn't in /Applications.`

interface Report {
  errors: string[]
  warnings: string[]
}

async function blender(script: string, args: string[], blend?: string): Promise<string> {
  const child = Bun.spawn(
    [
      BLENDER,
      '--background',
      '--factory-startup',
      ...(blend ? [blend] : []),
      '--python-exit-code',
      '1',
      '--python',
      join(import.meta.dir, script),
      '--',
      ...args,
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  )

  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  if (code !== 0) throw new Error(`Blender failed on ${script}:\n${stdout}${stderr}`)
  return stdout
}

async function exportModel(blend: string, name: string, output: string): Promise<Report> {
  const options = { runFrames: RUN_FRAMES, cycleLength: RUN_CYCLE_LENGTH, output, legacy: LEGACY_MODELS[name] }
  const stdout = await blender('export.py', [JSON.stringify(options)], blend)

  const line = stdout.split('\n').find((text) => text.startsWith('MODEL_REPORT '))
  if (!line) throw new Error(`export.py gave no report:\n${stdout}`)
  return JSON.parse(line.slice('MODEL_REPORT '.length)) as Report
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { check: { type: 'boolean' }, help: { type: 'boolean' } },
})
if (values.help || positionals.length !== 1) {
  console.log(USAGE)
  process.exit(values.help ? 0 : 2)
}

const [target] = positionals
const isFile = target.endsWith('.blend')
const name = target.replace(/^.*\/|\.blend$/g, '')
const blend = isFile ? target : join(ROOT, 'assets', `${name}.blend`)
if (!(await Bun.file(blend).exists())) {
  console.error(`${blend} doesn't exist`)
  process.exit(2)
}

const glb = join(OUTPUT, `${name}.glb`)
const preview = join(OUTPUT, `${name}.png`)
await mkdir(OUTPUT, { recursive: true })
await Promise.all([rm(glb, { force: true }), rm(preview, { force: true })])

const { errors, warnings } = await exportModel(blend, isFile ? '' : name, glb)
if (await Bun.file(glb).exists()) {
  errors.push(...checkModel(await parseGlb(await Bun.file(glb).arrayBuffer())))
  await blender('preview.py', [glb, preview])
}

console.log(`${errors.length === 0 ? 'PASS' : 'FAIL'} ${name}`)
for (const error of errors) console.log(`  ✗ ${error}`)
for (const warning of warnings) console.log(`  ! ${warning}`)
if (await Bun.file(preview).exists()) console.log(`  preview   ${preview}`)
if (errors.length > 0) process.exit(1)

if (isFile || values.check) {
  console.log(`  model     ${glb}`)
} else {
  const published = join(ROOT, 'public/models', `${name}.glb`)
  await copyFile(glb, published)
  console.log(`  exported  ${relative(ROOT, published)}`)
}
