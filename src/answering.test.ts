import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UNDO_MS, answerText, answering } from './answering'

const answer = (ask: string, text = 'Yes') => ({ ask, text, typed: '' })

describe('answering', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  const start = () => { const written: string[] = []; return { written, box: answering((ask, text) => written.push(`${ask}: ${text}`)) } }

  it('writes an answer only when the time to take it back is over', () => {
    const { written, box } = start()
    box.give(answer('a'))
    vi.advanceTimersByTime(UNDO_MS - 1)
    expect(written).toEqual([])
    expect(box.held.value.map((one) => one.ask)).toEqual(['a'])
    vi.advanceTimersByTime(1)
    expect(written).toEqual(['a: Yes'])
    expect(box.held.value).toEqual([])
  })

  it('never writes an answer that was taken back, and gives back what was typed', () => {
    const { written, box } = start()
    box.give({ ask: 'a', text: 'Yes: but later', typed: 'but later' })
    expect(box.undo()).toEqual({ ask: 'a', text: 'Yes: but later', typed: 'but later' })
    vi.advanceTimersByTime(UNDO_MS * 2)
    expect(written).toEqual([])
    expect(box.undo()).toBeUndefined()
  })

  it('takes back the last of several, and each keeps its own time', () => {
    const { written, box } = start()
    box.give(answer('a'))
    vi.advanceTimersByTime(3000)
    box.give(answer('b'))
    expect(box.undo()?.ask).toBe('b')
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
})

describe('answerText', () => {
  it('puts the note after the option, and takes words without an option', () => {
    expect(answerText('Yes', ' after lunch ')).toBe('Yes: after lunch')
    expect(answerText('Yes', '  ')).toBe('Yes')
    expect(answerText(undefined, 'Ask me tomorrow')).toBe('Ask me tomorrow')
    expect(answerText(undefined, ' ')).toBe('')
  })
})
