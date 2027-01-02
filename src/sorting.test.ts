import { describe, expect, it } from 'vitest'
import { sorterIn } from './sorting'

const device = (held: Record<string, string> = {}) => {
  const all = new Map(Object.entries(held))
  return { getItem: (key: string) => all.get(key) ?? null, setItem: (key: string, value: string) => { all.set(key, value) }, removeItem: (key: string) => { all.delete(key) }, all } as unknown as Storage & { all: Map<string, string> }
}
const TODAY = new Date('2027-01-07T10:00')
const TOMORROW = new Date('2027-01-08T07:00')

describe('how the questions are sorted on this device', () => {
  it('starts with what is needed first, by date', () => expect(sorterIn(device(), 'a').read()).toEqual({ order: 'needed', group: 'date' }))
  it('keeps what the person picked, for this persona only', () => {
    const store = device()
    sorterIn(store, 'a').keep({ order: 'priority', group: 'project' })
    expect(sorterIn(store, 'a').read()).toEqual({ order: 'priority', group: 'project' })
    expect(sorterIn(store, 'b').read().order).toBe('needed')
  })
  it('reads what it does not know as the first choice', () => {
    for (const held of ['{"order":"toString","group":"colour"}', 'null', '{']) expect(sorterIn(device({ 'recall.questions a': held }), 'a').read()).toEqual({ order: 'needed', group: 'date' })
  })
  it('sets a question aside until tomorrow, or until the person takes it back', () => {
    const one = sorterIn(device(), 'a')
    one.setAside('x', TODAY)
    one.setAside('y', TODAY)
    one.keep({ order: 'newest', group: 'kind' })
    expect([...one.aside(TODAY)]).toEqual(['x', 'y'])
    one.takeBack('x')
    expect([...one.aside(TODAY)]).toEqual(['y'])
    expect([...one.aside(TOMORROW)]).toEqual([])
    one.setAside('z', TOMORROW)
    expect([...one.aside(TOMORROW)]).toEqual(['z'])
  })
  it('goes on without a place to keep it, and forgets when Recall is disconnected', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('full') }, removeItem: () => {} } as unknown as Storage
    expect(() => sorterIn(full, 'a').keep({ order: 'newest', group: 'date' })).not.toThrow()
    const store = device()
    sorterIn(store, 'a').setAside('x')
    sorterIn(store, 'a').forget()
    expect(store.all.size).toBe(0)
  })
})
