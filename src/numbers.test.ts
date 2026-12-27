import { LwsError, type Entity } from '@hypersona-org/sdk'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Numbering } from './kinds/numbering'
import { numberer, numberingOf, takeNumber } from './numbers'

const numbering = (resource: string, next: number, dateCreated = '2026-12-21T10:00:00Z'): Entity<Numbering> =>
  ({ resource, id: resource, etag: '1', data: { next, dateCreated }, raw: { text: '', mediaType: 'application/ld+json' } })

/** A stored Numbering that refuses a write under an older version, as Hypersona does, and answers a moment later. */
function store(...documents: Entity<Numbering>[]) {
  const held = new Map(documents.map((each) => [each.resource, each]))
  const moment = () => new Promise((done) => setTimeout(done))
  return {
    held,
    list: async () => { await moment(); return [...held.values()] },
    read: async (resource: string) => { await moment(); return held.get(resource)! },
    update: async (entity: Entity<Numbering>, data: Numbering) => {
      await moment()
      if (held.get(entity.resource)!.etag !== entity.etag) throw new LwsError({ status: 412 })
      const stored = { ...entity, data, etag: String(Number(entity.etag) + 1) }
      held.set(entity.resource, stored)
      return stored
    },
  }
}

describe('takeNumber', () => {
  it('gives the next number and moves on by one', async () => {
    const numberings = store(numbering('/n', 7))
    expect(await takeNumber(numberings)).toBe(7)
    expect(await takeNumber(numberings)).toBe(8)
    expect(numberings.held.get('/n')!.data.next).toBe(9)
  })
  it('never gives two that ask at the same moment the same number', async () => {
    const numberings = store(numbering('/n', 1))
    const taken = await Promise.all(Array.from({ length: 10 }, () => takeNumber(numberings)))
    expect([...taken].sort((a, b) => a! - b!)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })
  it('gives none on a board without a Numbering', async () => {
    expect(await takeNumber(store())).toBeUndefined()
  })
  it('passes on any other refusal, and stops when it never gets a turn', async () => {
    const refusing = (status: number) => ({
      ...store(numbering('/n', 1)), update: async () => { throw new LwsError({ status }) },
    })
    await expect(takeNumber(refusing(403))).rejects.toMatchObject({ status: 403 })
    await expect(takeNumber(refusing(412))).rejects.toThrow('Try again')
  })
})

describe('numberingOf', () => {
  it('picks the one made first, and the same one for every reader when two were made at once', () => {
    const later = numbering('/a', 1, '2026-12-21T11:00:00Z')
    const first = numbering('/c', 1, '2026-12-21T10:00:00Z')
    const same = numbering('/b', 1, '2026-12-21T12:00:00+02:00')
    expect(numberingOf([later, first])).toBe(first)
    expect(numberingOf([first, later, same])).toBe(same)
    expect(numberingOf([same, later, first])).toBe(same)
  })
})

describe('numberer', () => {
  afterEach(() => { vi.useRealTimers() })
  const board = () => {
    const held = new Map<string, { data: { number?: number } }>([['a', { data: {} }], ['b', { data: {} }]])
    return { held, rows: held, currentKey: (key: string) => key, update: (key: string, patch: { number: number }) => { held.get(key)!.data = patch } }
  }
  const settled = () => new Promise((done) => setTimeout(done))

  it('numbers new tasks in the order they were made', async () => {
    const tasks = board()
    let next = 7
    const { give } = numberer(async () => next++, tasks)
    give('a')
    give('b')
    await settled()
    expect([...tasks.held.values()].map((t) => t.data.number)).toEqual([7, 8])
  })

  it('numbers a task that was made without a connection later', async () => {
    const tasks = board()
    let online = false
    const { give, retry } = numberer(async () => { if (!online) throw new TypeError('Failed to fetch'); return 7 }, tasks)
    give('a')
    await settled()
    expect(tasks.held.get('a')!.data.number).toBeUndefined()
    online = true
    await retry()
    expect(tasks.held.get('a')!.data.number).toBe(7)
  })

  it('asks again by itself after a while when Hypersona could not give one', async () => {
    vi.useFakeTimers()
    const tasks = board()
    let asked = 0
    const { give } = numberer(async () => { if (++asked < 3) throw new LwsError({ status: 503 }); return 7 }, tasks)
    give('a')
    await vi.advanceTimersByTimeAsync(4_900)
    expect(asked).toBe(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(asked).toBe(2)
    await vi.advanceTimersByTimeAsync(9_000)
    expect(asked).toBe(2)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(tasks.held.get('a')!.data.number).toBe(7)
    await vi.advanceTimersByTimeAsync(300_000)
    expect(asked).toBe(3)
  })

  it('follows a task to the address it got meanwhile', async () => {
    const tasks = { ...board(), currentKey: () => 'b' }
    numberer(async () => 7, tasks).give('a')
    await settled()
    expect(tasks.held.get('b')!.data.number).toBe(7)
  })

  it('leaves tasks alone that are gone or have a number, and stops when it may not take one', async () => {
    const tasks = board()
    tasks.held.get('a')!.data.number = 3
    let asked = 0
    const allowed = numberer(async () => 7, tasks)
    allowed.give('gone')
    allowed.give('a')
    await settled()
    expect(tasks.held.get('a')!.data.number).toBe(3)
    const refused = numberer(async () => { asked++; throw new LwsError({ status: 403 }) }, tasks)
    refused.give('b')
    await settled()
    await refused.retry()
    expect(asked).toBe(1)
    expect(tasks.held.get('b')!.data.number).toBeUndefined()
  })
})
