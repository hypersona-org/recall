import { createClient } from '@hypersona-org/sdk'
import { openFileSync, type SyncOptions } from '@hypersona-org/sdk/sync'
import type { StorageAdapter } from '@tanstack/offline-transactions'
import { beforeEach, describe, expect, it } from 'vitest'
import { MEMORY_1_0, clearOldMemories, oldMemoryFile } from './old-memories'

// A stand-in for the server: one storage with one memory. It checks no access.
const BASE = 'http://hypersona.test'
const STORAGE = `${BASE}/p/one/storage`
const ROOT = `${BASE}/p/one/r/root`
const FILE = `${BASE}/p/one/r/memory`
const LWS = 'application/ld+json; profile="https://www.w3.org/ns/lws/v1"'
let text: string
let version: number
let writable: boolean

const answer = (body: unknown, headers: Record<string, string> = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { headers: { 'Content-Type': LWS, ...headers } })
const server: typeof fetch = async (input, init) => {
  const url = String(input)
  if (init?.method === 'PUT') {
    if (!writable) throw new TypeError('Failed to fetch')
    text = String(init.body)
    version += 1
    return new Response(null, { status: 204, headers: { ETag: `"${version}"` } })
  }
  if (url === STORAGE) {
    return answer({ service: [{ type: 'StorageRoot', serviceEndpoint: ROOT }, { type: 'TypeSearchService', serviceEndpoint: `${BASE}/search` }] })
  }
  if (url === `${BASE}/search`) return answer({ type: 'ContainerPage', totalItems: 1, items: [{ id: FILE, type: ['DataResource'], modified: '1' }] })
  if (url === FILE) return answer(text, { 'Content-Type': 'text/markdown', ETag: `"${version}"`, Link: `<${FILE}/meta>; rel="describedby"` })
  if (url === `${FILE}/meta`) {
    return answer(`<${FILE}> <http://purl.org/dc/terms/conformsTo> <${MEMORY_1_0}> .`, { 'Content-Type': 'text/turtle', ETag: '"1"' })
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
  for (let i = 0; i < 1500 && !holds(); i++) await new Promise((resolve) => setTimeout(resolve, 10))
  expect(holds()).toBe(true)
}

describe('the device copy Recall 1.0.1 kept of its old memories', () => {
  let copies: Device
  let outbox: Device
  let marks: Map<string, string>
  const done = { getItem: (key: string) => marks.get(key) ?? null, setItem: (key: string, value: string) => { marks.set(key, value) } }
  const client = createClient({ base: BASE, persona: 'one', fetch: server })
  const device = (leads = true): SyncOptions<never> => ({
    store: copies, outbox, live: false, broadcast: false, refreshEvery: 0,
    onlineDetector: { subscribe: () => () => undefined, notifyOnline: () => undefined, isOnline: () => true, dispose: () => undefined },
    leaderElection: { requestLeadership: async () => leads, releaseLeadership: () => undefined, isLeader: () => leads, onLeadershipChange: () => () => undefined },
  })
  const clear = (leads = true, changed?: () => void) => clearOldMemories(client, STORAGE, Promise.resolve(), done, changed, device(leads))
  const held = () => [...copies.values.values(), ...outbox.values.values()].join('\n')

  /** Opens the read as 1.0.1 did, changes the memory when asked, and closes the app. */
  const asIn101 = async (change?: string) => {
    const old = openFileSync(client, oldMemoryFile, { ...device(), anywhere: true })
    await old.ready
    await until(() => held().includes('Likes tea'))
    if (change !== undefined) {
      old.update(FILE, { body: change })
      await until(() => outbox.values.size > 0)
    }
    old.close()
  }

  beforeEach(() => {
    text = 'Likes tea'
    version = 1
    writable = true
    copies = new Device()
    outbox = new Device()
    marks = new Map()
  })

  it('is gone after the next visit, and is not looked for again', async () => {
    await asIn101()
    await clear().tried
    expect(held()).toBe('')
    expect(marks.size).toBe(1)

    await asIn101()
    await clear().tried
    expect(held()).toContain('Likes tea')
  })

  it('stays while a change in it is not stored, and goes once it is', { timeout: 20_000 }, async () => {
    writable = false
    await asIn101('Likes coffee')
    let counted = 0
    const offline = clear(true, () => { counted = Math.max(counted, offline.pending()) })
    await offline.tried
    expect(counted).toBeGreaterThan(0)
    expect(held()).toContain('Likes coffee')
    expect(marks.size).toBe(0)

    writable = true
    await until(() => text === 'Likes coffee')
    await clear().tried
    expect(held()).toBe('')
    expect(marks.size).toBe(1)
  })

  it('stays while a change waits in another tab, which this tab does not count', async () => {
    writable = false
    await asIn101('Likes coffee')
    const second = clear(false)
    await second.tried
    expect(second.pending()).toBe(0)
    expect(outbox.values.size).toBeGreaterThan(0)
    expect(held()).toContain('Likes coffee')
    expect(marks.size).toBe(0)
  })

  it('goes with a disconnect: before the visit cleared it, and when an older tab wrote it again', async () => {
    await asIn101()
    await clearOldMemories(client, STORAGE, new Promise(() => undefined), done, undefined, device()).disconnect()
    expect(held()).toBe('')

    await clear().tried
    await asIn101()
    const later = clear()
    await later.tried
    await later.disconnect()
    expect(held()).toBe('')
  })
})
