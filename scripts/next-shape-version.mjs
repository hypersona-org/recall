// Pull requests check the shape package at the version it would be released as, since hypersona.json holds the last
// released version until the shapes release pull request raises it, and a check of a published version does nothing.
// When that version is published on BASE, this raises it in the workspace copy of hypersona.json (never committed) as
// the pull request's title says: a breaking change (type! or BREAKING CHANGE) the major, feat the minor, else the patch.
// A grant covers every version with the same major, so a check at the wrong major would pass a change it must refuse.
import { readFileSync, writeFileSync } from 'node:fs'

const file = 'hypersona.json'
const base = (process.env.BASE ?? '').replace(/\/+$/, '')
const title = process.env.TITLE ?? ''
const body = process.env.BODY ?? ''
const manifest = JSON.parse(readFileSync(file, 'utf8'))
const { name, version } = manifest.publish
const address = `${base}/shapes/${encodeURIComponent(manifest.developer)}/${encodeURIComponent(name)}/${encodeURIComponent(version)}`
const response = await fetch(address, { headers: { accept: 'text/turtle' } })
if (response.status !== 200) {
  console.log(`${name} ${version} is not published on ${base} (${response.status}): checking it as it is.`)
  process.exit(0)
}
const [major, minor, patch] = version.split('.').map(Number)
const breaking = /^[a-z]+(\([^)]*\))?!:/i.test(title) || /^BREAKING[ -]CHANGE:/m.test(body)
const next = breaking ? `${major + 1}.0.0` : /^feat(\([^)]*\))?:/i.test(title) ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`
manifest.publish.version = next
writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`${name} ${version} is published on ${base}: checking this change as ${next}, from the pull request's title.`)
