import { createClient } from '@hypersona-org/sdk'
import { openFileSync, type FileData, type SyncOptions } from '@hypersona-org/sdk/sync'
import type { StorageAdapter } from '@tanstack/offline-transactions'
import { beforeEach, describe, expect, it } from 'vitest'
import type { MemoryDetails } from './kinds/memoryDetails'
import { byKind, kindShown, memoryFile, pickedKind, saysTheSame, type MemoryKind } from './memories'

const KIND = 'https://hypersona.org/ns/notes#memoryKind'
const FACT = 'https://hypersona.org/ns/notes#Fact'

// A stand-in for the server: one storage with one memory. It checks no access.
const BASE = 'http://hypersona.test'
const STORAGE = `${BASE}/p/one/storage`
const HOME = `${BASE}/p/one/r/root`
const FILE = `${BASE}/p/one/r/memory`
const LWS = 'application/ld+json; profile="https://www.w3.org/ns/lws/v1"'
let metadata: string
let version: number

const answer = (body: string, headers: Record<string, string> = {}) => new Response(body, { headers: { 'Content-Type': LWS, ...headers } })
const server: typeof fetch = async (input, init) => {
  const url = String(input)
  if (url === STORAGE) {
    return answer(JSON.stringify({ service: [{ type: 'StorageRoot', serviceEndpoint: HOME }, { type: 'TypeSearchService', serviceEndpoint: `${BASE}/search` }] }))
  }
  if (url === `${BASE}/search`) return answer(JSON.stringify({ type: 'ContainerPage', totalItems: 1, items: [{ id: FILE, type: ['DataResource'], modified: '1' }] }))
  const known = new Headers(init?.headers).get('If-None-Match')
  if (url === FILE) {
    return known === '"1"'
      ? new Response(null, { status: 304 })
      : answer('Likes tea', { 'Content-Type': 'text/markdown', ETag: '"1"', Link: `<${FILE}/meta>; rel="describedby"` })
  }
  if (url === `${FILE}/meta` && init?.method === 'PUT') {
    if (new Headers(init.headers).get('If-Match') !== `"${version}"`) return new Response(null, { status: 412 })
    metadata = String(init.body)
    version += 1
    return new Response(null, { status: 204, headers: { ETag: `"${version}"` } })
  }
  if (url === `${FILE}/meta`) {
    return known === `"${version}"` ? new Response(null, { status: 304 }) : answer(metadata, { 'Content-Type': 'text/turtle', ETag: `"${version}"` })
  }
  return new Response(null, { status: 404 })
}

class Device implements StorageAdapter {
  readonly values = new Map<string, string>()
  async get(key: string) { return this.values.get(key) ?? null }
  async set(key: string, value: string) { this.values.set(key, value) }
  async delete(key: string) { this.values.delete(key) }
  async keys() { return [...this.values.keys()] }
  async clear() { this.values.clear() }
}

const until = async (holds: () => boolean) => {
  for (let i = 0; i < 500 && !holds(); i++) await new Promise((resolve) => setTimeout(resolve, 10))
  expect(holds()).toBe(true)
}

describe('memories', () => {
  let copies: Device
  let outbox: Device
  const client = createClient({ base: BASE, persona: 'one', fetch: server })
  const openMemories = () => openFileSync(client, memoryFile, {
    anywhere: true, store: copies, outbox, onConflict: pickedKind, live: false, broadcast: false, refreshEvery: 0,
    onlineDetector: { subscribe: () => () => undefined, notifyOnline: () => undefined, isOnline: () => true, dispose: () => undefined },
    leaderElection: { requestLeadership: async () => true, releaseLeadership: () => undefined, isLeader: () => true, onLeadershipChange: () => () => undefined },
  } satisfies Partial<SyncOptions<FileData<MemoryDetails>>>)
  const kinds = (memories: ReturnType<typeof openMemories>) => memories.rows.toArray.map((row) => row.data.kind as string | undefined)

  beforeEach(() => {
    copies = new Device()
    outbox = new Device()
    version = 1
    metadata = `<${FILE}> <http://purl.org/dc/terms/conformsTo> <${memoryFile.iri}> ; <${KIND}> <${FACT}> .`
  })

  it('tells whether a memory changed since the person forgot it', () => {
    const then = { body: 'Noor pays.', kind: 'Fact' }
    expect(saysTheSame(then, { body: 'Noor pays.\n', kind: FACT })).toBe(true)
    expect(saysTheSame(then, { body: 'Noor pays, but not in May.', kind: 'Fact' })).toBe(false)
    expect(saysTheSame(then, { body: 'Noor pays.', kind: 'Person' })).toBe(false)
    expect(saysTheSame(then, { body: 'Noor pays.' })).toBe(false)
  })

  it('reads a kind by its name, and writes the address it stands for', async () => {
    const memories = openMemories()
    await memories.ready
    expect(kinds(memories)).toEqual(['Fact'])
    memories.update(FILE, { kind: 'Person' })
    await until(() => version === 2)
    expect(metadata).toContain('https://hypersona.org/ns/notes#Person')
    expect(metadata).not.toContain(FACT)
    memories.close()
  })

  /** Leaves a device copy as Recall 1.1.2 made it, with the kind as its address. */
  const copyFromBefore = async () => {
    const before = openMemories()
    await before.ready
    await until(() => [...copies.values.values()].some((copy) => copy.includes('"kind":"Fact"')))
    before.close()
    for (const [key, copy] of copies.values) copies.values.set(key, copy.replaceAll('"kind":"Fact"', `"kind":"${FACT}"`))
  }
  const DREAM = 'https://hypersona.org/ns/notes#Dream'

  it('names the kind in a device copy from before, which holds its address', async () => {
    await copyFromBefore()
    const memories = openMemories()
    await memories.ready
    await memories.refresh()
    // Nothing changed at the server, so the memory is not read again and the row still holds the address.
    expect(kinds(memories)).toEqual([FACT])
    expect(kinds(memories).map(kindShown)).toEqual(['Fact'])
    memories.close()
  })

  it('stores a kind picked on such a row when something else of the memory changed at the server since', async () => {
    await copyFromBefore()
    const memories = openMemories()
    await memories.ready
    await memories.refresh()
    metadata = metadata.replace(' .', ' ; <https://schema.org/about> "tea" .')
    version = 2
    memories.update(FILE, { kind: 'Person' })
    await until(() => metadata.includes('https://hypersona.org/ns/notes#Person'))
    expect(metadata).toContain('"tea"')
    expect(metadata).not.toContain(FACT)
    memories.close()
  })

  it('leaves the stored kind when someone else changed it', () => {
    const conflict = { key: FILE, property: 'kind', mine: 'Person' } as const
    expect(pickedKind({ ...conflict, base: FACT, theirs: 'Fact' })).toBe('mine')
    expect(pickedKind({ ...conflict, base: FACT, theirs: 'Project' })).toBeUndefined()
    expect(pickedKind({ ...conflict, base: DREAM, theirs: 'https://hypersona.org/ns/notes#Idea' })).toBeUndefined()
    expect(pickedKind({ ...conflict, property: 'about', base: 'you', theirs: 'you' })).toBeUndefined()
  })

  it('shows a memory without a kind, or with one Recall does not know, as having none', () => {
    expect(kindShown('Fact')).toBe('Fact')
    expect(kindShown()).toBeUndefined()
    expect(kindShown(DREAM)).toBeUndefined()
  })
})

it('puts memories under their kind, the newest first, and those without one last', () => {
  const memory = (key: string, kind?: string, learned?: string) => ({ key, data: { kind: kind as MemoryKind | undefined, learned } })
  const groups = byKind([memory('a', 'Fact', '2026-01-01'), memory('b', 'https://hypersona.org/ns/notes#Preference'), memory('c'), memory('d', 'Fact', '2026-02-01'), memory('e', 'https://example.org/Other')])
  expect(groups.map(({ name, items }) => [name, ...items.map((one) => one.key)])).toEqual([['How you like things done', 'b'], ['Facts', 'd', 'a'], ['Everything else', 'c', 'e']])
})
