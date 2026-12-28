import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UNDO_MS, answerText, answering, type Held } from './answering'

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
    expect(box.undo()).toEqual({ key: 'a', to: 'claude', text: 'Yes: but later', typed: 'but later' })
    vi.advanceTimersByTime(UNDO_MS * 2)
    expect(written).toEqual([])
    expect(box.undo()).toBeUndefined()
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

describe('answerText', () => {
  it('puts the note after the option, and takes words without an option', () => {
    expect(answerText('Yes', ' after lunch ')).toBe('Yes: after lunch')
    expect(answerText('Yes', '  ')).toBe('Yes')
    expect(answerText(undefined, 'Ask me tomorrow')).toBe('Ask me tomorrow')
    expect(answerText(undefined, ' ')).toBe('')
  })
})
