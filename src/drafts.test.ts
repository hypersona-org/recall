import { describe, expect, it } from 'vitest'
import { joined } from './drafts'

describe('joined', () => {
  it('puts words that were not sent before what is there', () => {
    expect(joined(' Say how many. ')).toBe('Say how many.')
    expect(joined('Say how many.', 'And which.')).toBe('Say how many.\n\nAnd which.')
  })
})
