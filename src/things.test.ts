import { afterEach, expect, test, vi } from 'vitest'
import { FILE_KINDS, describe, drawn } from './things'

const THING = 'https://app.hypersona.org/p/sam/r/1f'
const META = 'https://app.hypersona.org/p/sam/m/1f'
const link = (kind: string, more = '') => ({ 'Content-Type': 'image/png', Link: `<${kind}>; rel="http://purl.org/dc/terms/conformsTo", <${META}>; rel="describedby"${more}` })
const answers = (all: Record<string, () => Response>) => vi.fn(async (iri: RequestInfo | URL) => {
  const answer = all[String(iri)]
  if (!answer) throw new TypeError('Failed to fetch')
  return answer()
})
afterEach(() => vi.unstubAllGlobals())

test('says what a thing is from its kind, and what it is called from its metadata', async () => {
  const about = `<${THING}> <http://purl.org/dc/terms/title> "Mail.md" ; <http://purl.org/dc/terms/description> "A mail" ; <http://purl.org/dc/terms/source> <https://example.org/x> .`
  const fetcher = answers({ [THING]: () => new Response(null, { headers: link('https://hypersona.org/shapehub/files/1.0.0#Image') }), [META]: () => new Response(about) })
  expect(await describe(fetcher, THING)).toEqual({ iri: THING, title: 'Mail', kind: 'Image', mediaType: 'image/png', description: 'A mail', source: 'https://example.org/x' })
  expect(fetcher).toHaveBeenCalledWith(THING, expect.objectContaining({ method: 'HEAD' }))
})

test('calls a photo a photo, although it is an image too', async () => {
  const headers = link(FILE_KINDS.Image, `, <${FILE_KINDS.Photo}>; rel="type"`)
  expect(await describe(answers({ [THING]: () => new Response(null, { headers }), [META]: () => new Response(null, { status: 404 }) }), THING)).toMatchObject({ kind: 'Photo', title: '1f', untitled: true })
})

test('tells what is gone from what could not be read, and asks nobody else', async () => {
  expect(await describe(answers({ [THING]: () => new Response(null, { status: 404 }) }), THING)).toMatchObject({ gone: true })
  const there = () => new Response(null, { headers: link(FILE_KINDS.Image) })
  // Without the metadata too: a picture must not lose its name for as long as the page is open.
  for (const fetcher of [answers({}), answers({ [THING]: () => new Response(null, { status: 503 }) }), answers({ [THING]: there }), answers({ [THING]: there, [META]: () => new Response(null, { status: 502 }) })]) {
    expect(await describe(fetcher, THING)).toEqual({ iri: THING, title: '1f', untitled: true, later: true })
  }
  expect(await describe(answers({ [THING]: () => new Response(null, { status: 403 }) }), THING)).toEqual({ iri: THING, title: '1f', untitled: true })
  const never = answers({})
  expect(await describe(never, 'https://example.org/a/page')).toEqual({ iri: 'https://example.org/a/page', title: 'page', untitled: true })
  expect(never).not.toHaveBeenCalled()
  const elsewhere = answers({ [THING]: () => new Response(null, { headers: { Link: '<https://example.org/meta>; rel="describedby"' } }) })
  await describe(elsewhere, THING)
  expect(elsewhere).toHaveBeenCalledTimes(1)
})

test('draws a picture once to know its size, and gives back no file that is none', async () => {
  let picture = true
  const revoked = vi.fn()
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: () => 'blob:1', revokeObjectURL: revoked }))
  vi.stubGlobal('Image', class { naturalWidth = 1440; naturalHeight = 900; decode = () => (picture ? Promise.resolve() : Promise.reject(new Error('no picture'))) })
  const sent = (status: number, type = 'image/png') => answers({ [THING]: () => new Response('x', { status, headers: { 'Content-Type': type } }) })
  expect(await drawn(sent(200), THING)).toEqual({ url: 'blob:1', ratio: 1.6 })
  expect(revoked).not.toHaveBeenCalled()
  picture = false
  expect(await drawn(sent(200), THING)).toEqual({ lost: 'broken' })
  expect(revoked).toHaveBeenCalledWith('blob:1')
  expect(await drawn(sent(200, 'image/svg+xml'), THING)).toEqual({ lost: 'broken' })
  expect(await drawn(sent(404), THING)).toEqual({ lost: 'gone' })
  expect(await drawn(sent(500), THING)).toEqual({ lost: 'later' })
  expect(await drawn(answers({}), THING)).toEqual({ lost: 'later' })
})
