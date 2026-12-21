import { describe, expect, it } from 'vitest'
import { kindAddress, kindNamed, memoryFile } from './memories'

describe('memories', () => {
  it('names the kind an address stands for, and gives the address back', () => {
    for (const kind of ['Preference', 'Fact', 'Project', 'Person'] as const) expect(kindNamed(kindAddress(kind))).toBe(kind)
    expect(kindAddress('Fact')).toBe('https://hypersona.org/ns/notes#Fact')
  })
  it('shows a memory without a kind, or with one Recall does not know, as having none', () => {
    expect(kindNamed()).toBeUndefined()
    expect(kindNamed('https://hypersona.org/ns/notes#Dream')).toBeUndefined()
  })
  it('opens with only the kinds of detail the SDK keeps in metadata, or no memory would ever be stored', () => {
    for (const property of Object.values(memoryFile.details!)) expect(['enum', 'node']).not.toContain(property.kind)
  })
})
