import { describe, expect, it } from 'vitest'
import type { Kept } from './find'
import { checksInWords, checksOf, everyItem, holdsInWords, madeBy, questionItems, resultItems, runsOn, tryInWords, waitingInWords, type Item } from './foryou'
import type { Ask } from './kinds/ask'
import type { Line } from './kinds/line'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'

const dateCreated = '2026-01-01T00:00:00Z'
const task = (key: string, more: Partial<Task> = {}): Kept<Task> => ({ key, data: { name: `Task ${key}`, status: 'Open', from: 'you', dateCreated, ...more } })
const ask = (key: string, on?: string): Kept<Ask> => ({ key, data: { question: `${key}? More words.`, from: 'codex', task: on, dateCreated } })
const run = (key: string, on: string, started: string, more: Partial<Run> = {}): Kept<Run> => ({ key, data: { task: on, agent: 'codex', outcome: 'Delivered', started, ...more } as Run })
const line = (checks?: string[]): Kept<Line> => ({ key: 'l1', data: { name: 'Fix a bug', review: 'EveryResult', from: 'you', dateCreated, checks } })

describe('questions', () => {
  it('stand first when other work waits for them, and keep their order', () => {
    const items = questionItems([ask('one'), ask('two', 'a'), ask('three'), ask('four', 'b')], [task('a'), task('b'), task('c', { blockedBy: ['a', 'b'] })])
    expect(items.map((item) => item.key)).toEqual(['two', 'four', 'one', 'three'])
    expect(items[0]).toMatchObject({ kind: 'question', title: 'two?', from: 'codex', task: 'a', holds: [{ key: 'c' }] })
  })
})

describe('the checks of a result', () => {
  const checks = checksOf(line(['Tests pass', 'Read by a person', 'Links work']), run('r', 'a', dateCreated, { checksPassed: ['Tests pass', 'Links work', 'A check of an older line'] }))
  it('start with those that the agent does not say it did', () => {
    expect(checks).toEqual([{ text: 'Read by a person', passed: false }, { text: 'Tests pass', passed: true }, { text: 'Links work', passed: true }])
  })
  it('are none without a line, and all open without a run', () => {
    expect(checksOf(undefined, undefined)).toEqual([])
    expect(checksOf(line(), undefined)).toEqual([])
    expect(checksOf(line(['Tests pass']), undefined)).toEqual([{ text: 'Tests pass', passed: false }])
  })
  it('are told in words', () => {
    expect(checksInWords(checks)).toBe('2 of 3 checks pass')
    expect(checksInWords(checks.slice(1))).toBe('all 2 checks pass')
    expect(checksInWords(checks.slice(1, 2))).toBe('the check passes')
    expect(checksInWords([])).toBeUndefined()
  })
})

describe('results', () => {
  const runs = [run('second', 'a', '2026-01-03T00:00:00Z', { ended: '2026-01-04T00:00:00Z' }), run('first', 'a', '2026-01-02T00:00:00Z'), run('other', 'b', '2026-01-05T00:00:00Z')]
  it('know their runs, the oldest first', () => expect(runsOn('a', runs).map(({ key }) => key)).toEqual(['first', 'second']))
  it('name who made them, with a run and without one', () => {
    expect(madeBy(task('a'), runs[0])).toEqual({ from: 'codex', at: '2026-01-04T00:00:00Z' })
    expect(madeBy(task('a'), runs[1])).toEqual({ from: 'codex', at: '2026-01-02T00:00:00Z' })
    expect(madeBy(task('a', { claimedBy: 'claude', dateModified: '2026-01-09T00:00:00Z' }), undefined)).toEqual({ from: 'claude', at: '2026-01-09T00:00:00Z' })
    expect(madeBy(task('a', { for: 'cursor' }), undefined)).toEqual({ from: 'cursor', at: dateCreated })
    expect(madeBy(task('a'), undefined).from).toBe('An agent')
  })
  it('stand first when other work waits for them, then the newest', () => {
    const all = [task('a', { status: 'Review', line: 'l1' }), task('b', { status: 'Review' }), task('c', { status: 'Review' }), task('d', { blockedBy: ['c'] })]
    const items = resultItems(all.slice(0, 3), all, runs, [line(['Tests pass'])])
    expect(items.map((item) => item.key)).toEqual(['c', 'b', 'a'])
    expect(items[2]).toMatchObject({ kind: 'result', title: 'Task a', from: 'codex', at: '2026-01-04T00:00:00Z', checks: '0 of 1 checks pass' })
    expect(items[1]!.checks).toBeUndefined()
  })
})

describe('what waits, in words', () => {
  const item = (key: string, holds = 0): Item => ({ key, kind: 'question', title: key, from: 'codex', at: dateCreated, holds: Array.from({ length: holds }, (_, i) => task(String(i))) })
  const words = (...items: Item[]) => waitingInWords(items)
  it('counts them, and says what holds up other work', () => {
    expect(words()).toBe('Nothing waits for you.')
    expect(words(item('a'))).toBe('One thing waits for you.')
    expect(words(item('a', 1))).toBe('One thing waits for you. It holds up other work.')
    expect(words(item('a', 1), item('b'))).toBe('Two things wait for you. One of them holds up other work.')
    expect(words(item('a', 1), item('b', 3), item('c'))).toBe('Three things wait for you. Two of them hold up other work.')
    expect(words(item('a', 1), item('b', 1))).toBe('Two things wait for you. They all hold up other work.')
    expect(words(...Array.from({ length: 13 }, (_, i) => item(String(i))))).toBe('13 things wait for you.')
  })
  it('puts questions before results, and what holds up work before both', () => {
    expect(everyItem([item('question 1', 1), item('question 2')], [item('result 1', 1), item('result 2')]).map(({ key }) => key)).toEqual(['question 1', 'result 1', 'question 2', 'result 2'])
  })
  it('counts the tasks behind one, and the tries', () => {
    expect([0, 1, 2].map((n) => holdsInWords(item('a', n).holds))).toEqual(['', '1 task waits', '2 tasks wait'])
    expect([0, 1, 2, 5, 6].map(tryInWords)).toEqual(['', '', 'second try', 'fifth try', 'try 6'])
  })
})
