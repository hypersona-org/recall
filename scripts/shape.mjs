// Recall's kinds. The board kinds (Project, Task, Update, Ask, Answer, Decision, Line, Run, Review) are Recall's own package, published
// from this repository under a developer name; Memory (notes 1.1.0) and Event (calendar 1.0.0) ship with Hypersona.
//
//   node scripts/shape.mjs --base https://app.hypersona.org --developer laurens          writes shape/board.ttl
//   node scripts/shape.mjs --base https://app.hypersona.org --developer laurens --bind   also regenerates src/kinds/
//
// --bind reads each kind's JSON Schema and JSON-LD context from what that Hypersona serves, so the committed bindings
// are ShapeHub's, and CI checks they still match. SHAPEHUB=<folder> reads them from a folder laid out the same way
// ({developer}/board/1.0.0/Task.schema.json, notes/1.1.0/...) instead, before the package is published.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: { base: { type: 'string' }, developer: { type: 'string' }, bind: { type: 'boolean' } } })
const base = (values.base ?? process.env.HYPERSONA_BASE_URL ?? '').replace(/\/$/, '')
const developer = values.developer ?? process.env.SHAPE_DEVELOPER
if (!/^https:\/\//.test(base) || !/^[a-z0-9-]+$/.test(developer ?? '')) {
  console.error('Give --base https://... and --developer <name>')
  process.exit(2)
}

const VERSION = '1.0.0'
const turtle = readFileSync('shape/board.template.ttl', 'utf8').replaceAll('BASE/shapes/DEV/', `${base}/shapes/${developer}/`)
writeFileSync('shape/board.ttl', turtle)
console.log(`Wrote shape/board.ttl for ${base}/shapes/${developer}/board/${VERSION}`)

if (values.bind) {
  const local = process.env.SHAPEHUB
  const board = (name) => [`${developer}/board/${VERSION}`, name, `${base}/shapes/${developer}/board/${VERSION}#${name}`, 'board', VERSION]
  const shared = (slug, version, name) => [`${slug}/${version}`, name, `https://hypersona.org/shapehub/${slug}/${version}#${name}`, slug, version]
  const KINDS = [
    board('Project'), board('Task'), board('Update'), board('Ask'), board('Answer'), board('Decision'),
    board('Line'), board('Run'), board('Review'),
    shared('notes', '1.1.0', 'MemoryDetails'), shared('calendar', '1.0.0', 'Event'),
  ]
  const read = async (path) => {
    if (local) return readFileSync(`${local}/${path}`, 'utf8')
    const response = await fetch(`${base}/shapes/${path}`)
    if (!response.ok) throw new Error(`${base}/shapes/${path} answered ${response.status}`)
    return response.text()
  }
  mkdirSync('shape/served', { recursive: true })
  mkdirSync('src/kinds', { recursive: true })
  for (const [path, name, iri, slug, version] of KINDS) {
    const files = [`${name}.schema.json`, `${name}.context.jsonld`]
    for (const file of files) writeFileSync(`shape/served/${slug}-${file}`, await read(`${path}/${file}`))
    execFileSync('npx', ['hypersona-typegen', '--schema', `shape/served/${slug}-${files[0]}`,
      '--context', `shape/served/${slug}-${files[1]}`, '--slug', slug, '--version', version, '--iri', iri,
      '--import', '@hypersona-org/sdk', '--out', `src/kinds/${name[0].toLowerCase()}${name.slice(1)}.ts`], { stdio: 'inherit' })
  }
}
