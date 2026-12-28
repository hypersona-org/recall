import { describe, expect, it } from 'vitest'
import { notesIn } from './notes'

const answer = (ask: string, text = 'Yes') => ({ ask, text, typed: '' })

function device() {
  const kept = new Map<string, string>()
  const store = {
    get length() { return kept.size },
    key: (i: number) => [...kept.keys()][i] ?? null,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => { kept.set(key, value) },
    removeItem: (key: string) => { kept.delete(key) },
  } as unknown as Storage
  return { kept, store }
}

/** Web Locks as far as the notes use them: `die` lets go of what a page holds, as a closed page does. */
function browser() {
  const held = new Map<string, (() => unknown)[]>()
  const request = (name: string, run: () => unknown) => new Promise((done) => {
    const queue = held.get(name)
    if (queue) { queue.push(() => { done(run()) }); return }
    held.set(name, [])
    done(run())
  })
  const die = (page: string) => { const waiting = held.get(`recall.page ${page}`) ?? []; held.delete(`recall.page ${page}`); waiting.forEach((run) => run()) }
  return { locks: { request } as unknown as Pick<LockManager, 'request'>, die }
}

describe('notesIn', () => {
  it('gives the note of a page that is gone to the next page, once', () => {
    const { store } = device()
    const { locks, die } = browser()
    notesIn(store, 'sam', 'one', locks).keep(answer('a'))
    const taken: string[] = []
    const two = notesIn(store, 'sam', 'two', locks)
    two.adopt((one) => taken.push(`two ${one.ask} ${one.text}`))
    notesIn(store, 'sam', 'three', locks).adopt((one) => taken.push(`three ${one.ask}`))
    expect(taken).toEqual([])
    die('one')
    expect(taken).toEqual(['two a Yes'])
    two.drop('a')
    expect(store.length).toBe(0)
  })

  it('gives a page that is open the note of one that opened later', () => {
    const { store } = device()
    const { locks, die } = browser()
    const taken: string[] = []
    const one = notesIn(store, 'sam', 'one', locks)
    const look = () => { one.adopt(({ ask }) => taken.push(ask)) }
    look()
    const two = notesIn(store, 'sam', 'two', locks)
    two.keep(answer('a'))
    look()
    two.keep(answer('b'))
    look()
    expect(taken).toEqual([])
    die('two')
    expect(taken).toEqual(['a', 'b'])
  })

  it('says whether the write had begun, also after a second page that is gone', () => {
    const { store } = device()
    const one = notesIn(store, 'sam', 'one', undefined)
    one.keep(answer('a'))
    one.keep(answer('b'))
    one.keep(answer('b'), true)
    const taken: string[] = []
    notesIn(store, 'sam', 'two', undefined).adopt(({ ask }, sent) => taken.push(`two ${ask} ${sent}`))
    notesIn(store, 'sam', 'three', undefined).adopt(({ ask }, sent) => taken.push(`three ${ask} ${sent}`))
    expect(taken).toEqual(['two a false', 'two b true', 'three a false', 'three b true'])
  })

  it('leaves alone what was taken back, another page\'s note and another persona\'s', () => {
    const { store } = device()
    const { locks, die } = browser()
    const one = notesIn(store, 'sam', 'one', locks)
    one.keep(answer('a'))
    one.keep(answer('b'))
    notesIn(store, 'work', 'one', locks).keep(answer('c'))
    const taken: string[] = []
    const two = notesIn(store, 'sam', 'two', locks)
    two.adopt(({ ask }) => taken.push(ask))
    two.drop('b')
    one.drop('a')
    die('one')
    expect(taken).toEqual(['b'])
  })

  it('takes over at once where the browser has no locks, and does not take its own', () => {
    const { store } = device()
    notesIn(store, 'sam', 'one', undefined).keep(answer('a'))
    const two = notesIn(store, 'sam', 'two', undefined)
    const taken: string[] = []
    two.adopt(({ ask }) => taken.push(ask))
    notesIn(store, 'sam', 'three', undefined).keep(answer('b'))
    two.adopt(({ ask }) => taken.push(ask))
    expect(taken).toEqual(['a'])
  })

  it('goes on with a full device and with a note it cannot read, and forgets everything when asked', () => {
    const { store, kept } = device()
    kept.set('recall.held sam x', '{')
    kept.set('something else', '1')
    const notes = notesIn(store, 'sam', 'one', undefined)
    notes.adopt(() => { throw new Error('nothing to take') })
    notesIn({ ...store, setItem() { throw new Error('full') } } as Storage, 'sam', 'two', undefined).keep(answer('a'))
    notes.keep(answer('b'))
    notes.clear()
    expect([...kept.keys()]).toEqual(['something else'])
  })
})
