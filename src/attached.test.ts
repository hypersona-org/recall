import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useAttached } from './attached'
import type { Named } from './markdown'
import type { Drawn } from './pictures'
import type { Attachment } from './things'

const mine = (name: string) => `https://app.hypersona.org/p/sam/r/${name}`
const FRAME = 'https://www.figma.com/design/KEY123/Mail'
const links = (...names: string[]): Named[] => names.map((name) => ({ href: name.includes(':') ? name : mine(name) }))
let online = () => {}
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('addEventListener', (_: string, listener: () => void) => { online = listener })
  vi.stubGlobal('removeEventListener', () => { online = () => {} })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
const settled = async () => { for (let i = 0; i < 8; i++) await nextTick() }

function board(kept: Record<string, Partial<Attachment>>, closed = false, drawn: () => Drawn = () => ({ url: 'blob:1', ratio: 2 })) {
  return {
    rows: { tasks: ref<{ key: string }[]>([]), memories: ref<{ key: string }[]>([]) },
    describe: vi.fn(async (iri: string): Promise<Attachment> => ({ iri, title: 'x', ...(kept[iri.split('/').at(-1)!] ?? { gone: true }) })),
    picture: vi.fn(async () => drawn()),
    picturesClosed: vi.fn(async () => closed),
  }
}
const image = (title: string, more = {}): Partial<Attachment> => ({ title, kind: 'Image', mediaType: 'image/png', ...more })
const use = (from: ReturnType<typeof board>, all: () => Named[], text = '') => { const scope = effectScope(); return { ...scope.run(() => useAttached(from, all, () => text))!, stop: () => scope.stop() } }

test('takes the pictures out of the links, with the page each was made on', async () => {
  const from = board({ a: image('Short', { source: FRAME }), b: image('Amount'), doc: { title: 'Notes', kind: 'Document', mediaType: 'text/markdown' }, bad: { kind: 'Image', mediaType: 'image/svg+xml' } })
  const { pictures, links: rest, closed } = use(from, () => links('a', FRAME, 'doc', 'b', 'bad', 'https://example.org/x'), `[B](${mine('b')})`)
  expect(rest.value).toHaveLength(6)
  await settled()
  expect(pictures.value.map((p) => [p.name, p.url, p.ratio])).toEqual([['Amount', 'blob:1', 2], ['Short', 'blob:1', 2]])
  expect(rest.value).toEqual(links('doc', 'bad', 'https://example.org/x'))
  expect(closed.value).toBe(0)
  expect(from.describe).toHaveBeenCalledTimes(4)
})

test('counts what it cannot open only while pictures are not allowed', async () => {
  const shut = use(board({}, true), () => links('a', 'b', 'https://example.org/x'))
  await settled()
  expect([shut.closed.value, shut.links.value]).toEqual([2, links('https://example.org/x')])
  const allowed = use(board({}), () => links('a'))
  await settled()
  expect([allowed.closed.value, allowed.links.value]).toEqual([0, links('a')])
})

test('reads what is attached later, and tries again what could not be loaded', async () => {
  let down = true
  const from = board({ a: image('A'), b: image('B') }, false, () => (down ? { lost: 'later' } : { url: 'blob:2', ratio: 1 }))
  const all = ref(links('a'))
  const { pictures, again } = use(from, () => all.value)
  await settled()
  all.value = links('a', 'b')
  await settled()
  expect(pictures.value.map((p) => p.lost)).toEqual(['later', 'later'])
  again()
  await settled()
  expect(pictures.value.map((p) => p.lost)).toEqual(['later', 'later'])
  down = false
  again()
  await settled()
  expect(pictures.value.map((p) => p.url)).toEqual(['blob:2', 'blob:2'])
})

test('asks again by itself for what it could not even name, after a while and when the connection is back', async () => {
  let down = true
  const from = board({ a: image('A'), doc: { title: 'Notes', kind: 'Document' } })
  const answer = from.describe.getMockImplementation()!
  from.describe.mockImplementation(async (iri) => (down ? { iri, title: 'x', untitled: true, later: true } : answer(iri)))
  const { pictures, links: rest, waiting, stop } = use(from, () => links('a', 'doc', 'https://example.org/x'))
  await settled()
  expect([pictures.value.length, waiting.value, rest.value]).toEqual([0, 2, links('https://example.org/x')])
  await vi.advanceTimersByTimeAsync(5_000)
  expect(from.describe).toHaveBeenCalledTimes(4)
  await vi.advanceTimersByTimeAsync(9_999)
  expect(from.describe).toHaveBeenCalledTimes(4)
  down = false
  online()
  await settled()
  expect(pictures.value.map((p) => [p.name, p.url])).toEqual([['A', 'blob:1']])
  expect([waiting.value, rest.value]).toEqual([0, links('doc', 'https://example.org/x')])
  stop()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(from.describe).toHaveBeenCalledTimes(6)
})

test('does not ask for a task or a memory it has on the device, also one that comes in later', async () => {
  const from = board({})
  from.describe.mockImplementation(async (iri) => ({ iri, title: 'x', untitled: true, later: true }))
  from.rows.tasks.value = [{ key: mine('task') }]
  const { links: rest, waiting, stop } = use(from, () => links('task', 'memory'))
  await settled()
  expect([rest.value, waiting.value]).toEqual([links('task'), 1])
  from.rows.memories.value = [{ key: mine('memory') }]
  await settled()
  expect([rest.value, waiting.value]).toEqual([links('task', 'memory'), 0])
  expect(from.describe.mock.calls).toEqual([[mine('memory')]])
  stop()
})

test('changes nothing after its screen is closed', async () => {
  const from = board({ a: image('A') })
  const { pictures, stop } = use(from, () => links('a'))
  stop()
  await settled()
  expect(pictures.value).toEqual([])
  expect(from.picture).not.toHaveBeenCalled()
})
