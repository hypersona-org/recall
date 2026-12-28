import { describe, expect, it } from 'vitest'
import { draftOf, drafts, joined } from './drafts'

describe('joined', () => {
  it('puts words that were not sent before what is there', () => {
    expect(joined(' Say how many. ')).toBe('Say how many.')
    expect(joined('Say how many.', 'And which.')).toBe('Say how many.\n\nAnd which.')
  })
})

describe('draftOf', () => {
  it('finds what was typed before the row was stored', () => {
    const currentKey = (key: string) => (key === 'new' ? 'stored' : key)
    expect(draftOf('memory', 'stored', currentKey)).toBe('memory stored')
    drafts.set('memory new', 'Noor pays')
    expect(draftOf('memory', 'stored', currentKey)).toBe('memory new')
    expect(draftOf('memory', 'other', currentKey)).toBe('memory other')
    drafts.clear()
  })
})
