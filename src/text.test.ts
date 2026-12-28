import { describe, expect, it } from 'vitest'
import { inUtc, linkTargets, memoryText, moment } from './text'

describe('memoryText', () => {
  it('takes the title from front matter and leaves the front matter out', () => {
    expect(memoryText('---\ntitle: Works from Gent on Fridays\nkind: fact\n---\nSet in November.\n'))
      .toEqual({ title: 'Works from Gent on Fridays', text: 'Set in November.' })
  })
  it('uses a name with words, or the description when the name is a slug', () => {
    expect(memoryText('---\nname: Coffee without sugar\n---\nbody').title).toBe('Coffee without sugar')
    expect(memoryText('---\nname: coffee-order\ndescription: "Orders a flat white"\n---\nbody').title).toBe('Orders a flat white')
    expect(memoryText('---\nname: coffee-order\n---\n').title).toBe('coffee order')
  })
  it('falls back to the first line with words after the front matter, like Hypersona names a text file', () => {
    expect(memoryText('---\nmetadata: {}\n---\n\n# Sam is a sister\nBirthday 14 March'))
      .toEqual({ title: 'Sam is a sister', text: 'Birthday 14 March' })
    expect(memoryText('- Lives in Gent').title).toBe('Lives in Gent')
  })
  it('never shows the front matter fence as a title', () => {
    expect(memoryText('---\n---\n').title).toBe('')
    expect(memoryText('---').title).toBe('')
    expect(memoryText(undefined).title).toBe('')
  })
  it('shortens a long title', () => {
    expect(memoryText('x'.repeat(200)).title).toHaveLength(120)
  })
})

describe('linkTargets', () => {
  it('reads each target of a Link header in order', () => {
    expect(linkTargets('<https://shapehub.org/hypersona/todo@1.5.0#Todo>; rel="type", <http://www.w3.org/ns/ldp#Resource>; rel="type"'))
      .toEqual(['https://shapehub.org/hypersona/todo@1.5.0#Todo', 'http://www.w3.org/ns/ldp#Resource'])
  })
  it('leaves out empty and unclosed targets', () => {
    expect(linkTargets('<>; <<a>; <b')).toEqual(['<a'])
    expect(linkTargets('')).toEqual([])
  })
})

describe('moment', () => {
  const now = new Date(2026, 0, 6, 12, 0)
  const at = (...date: [number, number, number, number, number]) => moment(new Date(...date).toISOString(), now)
  it('names the day only when it is not today', () => {
    expect(at(2026, 0, 6, 9, 5)).toBe('09:05')
    expect(at(2026, 0, 5, 23, 59)).toBe('yesterday, 23:59')
    expect(at(2025, 11, 24, 16, 10)).toBe('24 Dec, 16:10')
  })
})

describe('inUtc', () => {
  it('writes times with an offset as they sort, and leaves the rest', () => {
    expect(inUtc({ dateCreated: '2026-01-06T17:09:38+01:00', started: '2026-01-06T16:29:00Z', due: '2026-01-06T00:00:00+01:00' }))
      .toEqual({ dateCreated: '2026-01-06T16:09:38.000Z', started: '2026-01-06T16:29:00.000Z', due: '2026-01-06T00:00:00+01:00' })
    const same = { dateCreated: '2026-01-06T16:09:38.000Z', learned: 'soon' }
    expect(inUtc(same)).toBe(same)
  })
})
