import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UNDO_MS, answerText, answering, reviewLeft, type Held } from './answering'

const answer = (key: string, text = 'Yes') => ({ key, to: 'claude', text, typed: '' })

describe('answering', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  const start = () => {
    const written: string[] = []
    const noted = new Set<string>()
    const notes = { keep: (one: Held) => { noted.add(one.key) }, drop: (key: string) => { noted.delete(key) } }
    let stored = () => {}
    const box = answering(({ key, text }) => { written.push(`${key}: ${text}`); return new Promise<void>((resolve) => { stored = resolve }) }, notes)
    return { written, noted, box, stored: () => stored() }
  }

  it('writes an answer only when the time to take it back is over', () => {
    const { written, box } = start()
    box.give(answer('a'))
    vi.advanceTimersByTime(UNDO_MS - 1)
    expect(written).toEqual([])
    expect(box.held.value.map((one) => one.key)).toEqual(['a'])
    vi.advanceTimersByTime(1)
    expect(written).toEqual(['a: Yes'])
    expect(box.held.value).toEqual([])
  })

  it('never writes an answer that was taken back, and gives back what was typed', () => {
    const { written, box } = start()
    box.give({ key: 'a', to: 'claude', text: 'Yes: but later', typed: 'but later' })
    expect(box.undo()).toEqual({ key: 'a', to: 'claude', text: 'Yes: but later', typed: 'but later', at: new Date().toISOString() })
    vi.advanceTimersByTime(UNDO_MS * 2)
    expect(written).toEqual([])
    expect(box.undo()).toBeUndefined()
  })

  it('leaves what can not be done any more for the person to see, until they have seen it', () => {
    const kept: string[] = []
    const box = answering(() => undefined, { keep: () => {}, drop: (key) => { kept.push(key) } })
    box.give({ key: 'm', to: '', text: 'Noor pays', typed: '', forget: { body: 'Noor pays' } })
    vi.advanceTimersByTime(UNDO_MS)
    expect(box.held.value).toEqual([])
    expect(box.unsent.value).toMatchObject([{ key: 'm', unsent: 'new', forget: { body: 'Noor pays' } }])
    expect(kept).toEqual([])
    box.forget(box.unsent.value[0]!)
    expect(box.unsent.value).toEqual([])
    expect(kept).toEqual(['m'])
  })

  it('keeps the note of one that was refused while it was written', async () => {
    const { noted, box, stored } = start()
    box.give(answer('m'))
    vi.advanceTimersByTime(UNDO_MS)
    box.leave({ ...answer('m'), unsent: 'new' })
    stored()
    await vi.runAllTimersAsync()
    expect(noted).toEqual(new Set(['m']))
  })

  it('takes back the last of several, and each keeps its own time', () => {
    const { written, box } = start()
    box.give(answer('a'))
    vi.advanceTimersByTime(3000)
    box.give(answer('b'))
    expect(box.undo()?.key).toBe('b')
    vi.advanceTimersByTime(UNDO_MS - 3000)
    expect(written).toEqual(['a: Yes'])
  })

  it('takes one answer per question, also when it is pressed twice', () => {
    const { written, box } = start()
    box.give(answer('a'))
    box.give(answer('a', 'No'))
    vi.runAllTimers()
    expect(written).toEqual(['a: Yes'])
  })

  it('writes everything at once when the page is left, and only once', () => {
    const { written, box } = start()
    box.give(answer('a'))
    box.give(answer('b', 'No'))
    box.settle()
    expect(written).toEqual(['a: Yes', 'b: No'])
    vi.runAllTimers()
    expect(written).toHaveLength(2)
  })

  it('notes an answer on the device until it is stored or taken back', async () => {
    const { noted, box, stored } = start()
    box.give(answer('a'))
    expect([...noted]).toEqual(['a'])
    box.undo()
    expect([...noted]).toEqual([])
    box.give(answer('b'))
    box.settle()
    await vi.runAllTimersAsync()
    expect([...noted]).toEqual(['b'])
    stored()
    await vi.runAllTimersAsync()
    expect([...noted]).toEqual([])
  })
})

describe('a review that can not be sent any more', () => {
  const review = { ...answer('t', 'Say how many'), typed: 'Say how many', verdict: 'SentBack' as const, run: 'r' }
  const start = () => {
    const noted = new Map<string, Held>()
    const box = answering(() => undefined, { keep: (one) => { noted.set(one.key, one) }, drop: (key) => { noted.delete(key) } }, 0)
    return { noted, box }
  }

  it('is kept until the person has seen it and is done with it', async () => {
    const { noted, box } = start()
    box.give(review)
    box.settle()
    expect(box.held.value).toEqual([])
    expect(box.unsent.value).toEqual([{ ...review, at: expect.any(String), unsent: 'new' }])
    box.see(box.unsent.value[0]!)
    expect(box.unsent.value.map((one) => one.unsent)).toEqual(['seen'])
    expect(noted.get('t')).toEqual(box.unsent.value[0])
    box.see(box.unsent.value[0]!)
    expect(box.unsent.value).toHaveLength(1)
    box.forget(box.unsent.value[0]!)
    expect(box.unsent.value).toEqual([])
    expect(noted.size).toBe(0)
  })

  it('is taken over from a page that is gone', () => {
    const { noted, box } = start()
    box.leave({ ...review, unsent: 'new' })
    expect(box.unsent.value.map((one) => one.key)).toEqual(['t'])
    expect([...noted.keys()]).toEqual(['t'])
  })
})

describe('reviewLeft', () => {
  const review: Held = { key: 't', to: 'claude', text: 'More', typed: 'More', verdict: 'SentBack', run: 'r' }

  it('leaves everything to write while the result waits, and nothing when it does not', () => {
    expect(reviewLeft(review, { waits: true, said: false, reviewed: false })).toEqual({ words: true, review: true, task: true })
    expect(reviewLeft(review, { waits: false, said: false, reviewed: false })).toBeUndefined()
  })

  it('leaves only what is not stored yet', () => {
    expect(reviewLeft(review, { waits: true, said: true, reviewed: false })).toEqual({ words: false, review: true, task: true })
    expect(reviewLeft(review, { waits: true, said: true, reviewed: true })).toEqual({ words: false, review: false, task: true })
    expect(reviewLeft(review, { waits: false, said: true, reviewed: false })).toEqual({ words: false, review: true, task: false })
  })

  it('has no words or review to write without words or a run', () => {
    expect(reviewLeft({ ...review, typed: ' ', run: undefined }, { waits: true, said: false, reviewed: false })).toEqual({ words: false, review: false, task: true })
  })
})

describe('answerText', () => {
  it('puts the note after the option, and takes words without an option', () => {
    expect(answerText('Yes', ' after lunch ')).toBe('Yes: after lunch')
    expect(answerText('Yes', '  ')).toBe('Yes')
    expect(answerText(undefined, 'Ask me tomorrow')).toBe('Ask me tomorrow')
    expect(answerText(undefined, ' ')).toBe('')
  })
})
