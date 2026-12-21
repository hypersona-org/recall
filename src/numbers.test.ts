import { LwsError, type Entity } from '@hypersona-org/sdk'
import { describe, expect, it } from 'vitest'
import type { Numbering } from './kinds/numbering'
import { numberingOf, takeNumber } from './numbers'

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
