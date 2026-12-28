import { describe, expect, it } from 'vitest'
import type { Kept } from './find'
import type { Ask } from './kinds/ask'
import type { Task } from './kinds/task'
import { behind, saidBefore, splitQuestion } from './questions'

const title = (question: string) => splitQuestion(question).title

describe('splitQuestion', () => {
  it('takes the first sentence with its question mark as the headline', () => {
    expect(splitQuestion('Posts: are they good? They are **ready**.\n\n- one')).toEqual({ title: 'Posts: are they good?', links: [], rest: 'They are **ready**.\n\n- one' })
    expect(title('The posts are ready. Are they good? Say so.')).toBe('The posts are ready. Are they good?')
    expect(title('**May it go out?** Yes or no.')).toBe('May it go out?')
  })
  it('is not fooled by a question mark in an address or a number at the start', () => {
    expect(splitQuestion('Read https://example.org/?a=1 first. Then say yes.')).toMatchObject({ title: 'Read https://example.org/?a=1 first.', rest: 'Then say yes.' })
    expect(title('105. Tell me when the agreement is signed. It is one page.')).toBe('105. Tell me when the agreement is signed.')
  })
  it('takes a heading, or the whole paragraph without an end', () => {
    expect(splitQuestion('# Floor plan\nWhich one do you want?')).toEqual({ title: 'Floor plan', links: [], rest: 'Which one do you want?' })
    expect(title('Pick a floor plan')).toBe('Pick a floor plan')
  })
  it('keeps the links of a headline, which shows words only', () => {
    expect(splitQuestion('Is [the plan](https://example.org/plan) good?')).toEqual({ title: 'Is the plan good?', links: [{ href: 'https://example.org/plan', name: 'the plan' }], rest: '' })
  })
  it('cuts a text without a short first sentence, and then shows all of it below', () => {
    const long = 'word '.repeat(100).trim()
    const { title: cut, rest } = splitQuestion(long)
    expect(cut).toMatch(/^word .*word…$/)
    expect(cut.length).toBeLessThanOrEqual(181)
    expect(rest).toBe(long)
  })
})

const task = (key: string, more: Partial<Task> = {}): Kept<Task> => ({ key, data: { name: key, status: 'Open', from: 'you', dateCreated: '2026-01-01T00:00:00Z', ...more } })
const ask = (key: string, on?: string, at = '2026-01-02T00:00:00Z'): Kept<Ask> => ({ key, data: { question: `${key}?`, from: 'codex', task: on, dateCreated: at } })

describe('behind', () => {
  it('knows which open tasks wait for a task', () => {
    const waits = behind([task('t1'), task('t2'), task('t3', { blockedBy: ['t2'] }), task('t4', { blockedBy: ['t1'], status: 'Done' })])
    expect([...waits].map(([key, held]) => [key, held.map((t) => t.key)])).toEqual([['t2', ['t3']]])
  })
})

describe('saidBefore', () => {
  const rows = {
    updates: [{ key: 'u1', resource: 'r1', data: { text: 'On it', from: 'you', task: 't1', dateCreated: '2026-01-03T00:00:00Z' } }, { key: 'u2', data: { text: 'Other', from: 'codex', task: 't2', dateCreated: '2026-01-03T00:00:00Z' } }],
    asks: [ask('a', 't1'), ask('b', 't1', '2026-01-04T00:00:00Z'), ask('c', 't2')],
    answers: [{ key: 'w1', data: { ask: 'b', text: 'Yes', dateCreated: '2026-01-05T00:00:00Z' } }, { key: 'w2', data: { ask: 'c', text: 'No', dateCreated: '2026-01-05T00:00:00Z' } }],
    runs: [
      { key: 'r1', data: { task: 't1', line: 'l', agent: 'codex', outcome: 'Delivered' as const, started: '2026-01-06T00:00:00Z', summary: 'Done' } },
      { key: 'r2', data: { task: 't1', line: 'l', agent: 'codex', outcome: 'Running' as const, started: '2026-01-07T00:00:00Z', summary: 'Busy' } },
    ],
  }
  it('lists what was said on the same task, the newest first, without the question itself', () => {
    expect(saidBefore('t1', 'a', rows).map((s) => [s.key, s.who, s.how])).toEqual([['r1', 'codex', 'finished'], ['w1', 'you', 'answered'], ['b', 'codex', 'asked'], ['u1', 'you', 'said']])
  })
  it('leaves out the result that is open itself', () => {
    expect(saidBefore('t1', 'r1', rows).map((s) => s.key)).toEqual(['w1', 'b', 'u1', 'a'])
  })
  it('has nothing for a question about no task', () => { expect(saidBefore(undefined, 'a', rows)).toEqual([]) })
})
