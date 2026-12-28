import { describe, expect, it } from 'vitest'
import { byPriority, commentCounts, cyclesAround, noFilters, notReady, passesFilters, picked, pieces, plain, search, snippet, taskNumber, whoHas, type Kept } from './find'
import type { Cycle } from './kinds/cycle'
import type { Task } from './kinds/task'
import type { Update } from './kinds/update'

const task = (key: string, data: Partial<Task> = {}): Kept<Task> => ({ key, data: { name: key, status: 'Open', from: 'you', dateCreated: '2026-01-05T09:00:00Z', ...data } })
const comment = (key: string, on: string | undefined, text: string, dateCreated = '2026-01-05T09:00:00Z'): Kept<Update> => ({ key, data: { text, from: 'claude', dateCreated, ...(on ? { task: on } : {}) } })

describe('search', () => {
  const tasks = [task('a', { name: 'Order the seed catalogue', number: 12 }), task('b', { name: 'Compare quotes', externalId: 'OLD-7' }), task('c', { name: 'Paint' })]

  it('finds a name, whatever the case', () => expect([...search(tasks, [], ' SEED ').keys()]).toEqual(['a']))
  it('finds a number as it is shown', () => {
    expect([...search(tasks, [], 'hyp-12', 'HYP').keys()]).toEqual(['a'])
    expect([...search(tasks, [], '#12').keys()]).toEqual(['a'])
  })
  it('finds the name a task had elsewhere', () => expect([...search(tasks, [], 'old-7').keys()]).toEqual(['b']))
  it('finds a comment, and gives the newest', () => {
    const comments = [comment('2', 'c', 'Blue paint it is', '2026-01-07T09:00:00Z'), comment('1', 'c', 'Blue or green?'), comment('3', undefined, 'Blue')]
    expect(search(tasks, comments, 'blue').get('c')?.key).toBe('2')
    expect([...search(tasks, comments, 'blue').keys()]).toEqual(['c'])
  })
  it('leaves comments out of a search of two letters', () => expect(search(tasks, [comment('1', 'c', 'Blue')], 'bl').size).toBe(0))
  it('looks in a comment as the list shows it, whatever its Markdown marks', () => {
    const comments = [comment('1', 'c', 'Run `npm test` first,\nthen **build**')]
    for (const words of ['npm test first', '`npm', '**build**', 'first, then']) expect([...search(tasks, comments, words).keys()], words).toEqual(['c'])
    expect(search(tasks, comments, '***').size).toBe(0)
  })
  it('takes signs as they are', () => {
    expect(search(tasks, [], '.*').size).toBe(0)
    expect(search([task('d', { name: 'Why (not) a/b-c [x]?' })], [], '(not) a/b-c [x]?').size).toBe(1)
  })
  it('gives every task without words', () => expect(search(tasks, [], '  ').size).toBe(3))
})

describe('showing what was found', () => {
  it('cuts the text at each place', () => {
    expect(pieces('Seed and seed', 'seed')).toEqual(['', 'Seed', ' and ', 'seed', ''])
    expect(pieces('Seed', '')).toEqual(['Seed'])
    expect(pieces('İstanbul seed', 'seed')).toEqual(['İstanbul ', 'seed', ''])
  })
  it('shows a short comment whole, without Markdown marks', () => expect(snippet('## Plan\n\n- **Blue** `paint`', 'blue')).toBe('Plan Blue paint'))
  it('shows the part around it of a long one, from a whole word', () => {
    const text = `${'before '.repeat(20)}needle ${'after '.repeat(40)}`
    const shown = snippet(text, 'needle')
    expect(shown).toMatch(/^…before (before )*needle after .*…$/)
    expect(shown.length).toBeLessThan(115)
  })
  it('shows what was found at the end of a long address', () => {
    const text = `I looked at all the places where this happens and changed them. Done, see https://github.com/some-organization/a-repository-name/pull/75`
    expect(snippet(text, 'pull/75')).toBe('…me-organization/a-repository-name/pull/75')
  })
  it('shows what was found with Markdown marks in the search', () => expect(snippet('Run `npm test` first', '`npm')).toBe('Run npm test first'))
  it('takes the marks out of a text', () => expect(plain('# One\n\n* **two**\n- `three`')).toBe('One two three'))
  it('keeps one long word whole when it starts the match', () => expect(snippet('x'.repeat(60) + 'needle', 'needle')).toContain('needle'))
})

describe('filters', () => {
  const one = task('a', { priority: 'High', labels: ['bug', 'docs'], cycle: 'c1', project: 'p1', for: 'claude' }).data

  it('pass everything when nothing is picked', () => {
    expect(passesFilters(one, 'Open', noFilters())).toBe(true)
    expect(picked(noFilters())).toBe(0)
  })
  it('take any value within one facet, and all facets together', () => {
    const filters = { ...noFilters(), label: ['docs', 'speed'], priority: ['High', 'Low'] }
    expect(picked(filters)).toBe(4)
    expect(passesFilters(one, 'Open', filters)).toBe(true)
    expect(passesFilters(one, 'Open', { ...filters, cycle: ['c2'] })).toBe(false)
    expect(passesFilters(one, 'Open', { ...filters, status: ['Done'] })).toBe(false)
  })
  it('leave out a task without the value', () => expect(passesFilters(task('b').data, 'Open', { ...noFilters(), project: ['p1'] })).toBe(false))
  it('go by who has the task, then by who it is for', () => {
    expect(whoHas(one)).toBe('claude')
    expect(whoHas({ ...one, claimedBy: 'you' })).toBe('you')
  })
})

describe('order and numbers', () => {
  it('puts the most urgent first, no priority last, and the latest change first within one', () => {
    const rows = [task('none'), task('low', { priority: 'Low' }), task('old', { priority: 'High' }), task('new', { priority: 'High', dateModified: '2026-02-01T09:00:00Z' }), task('urgent', { priority: 'Urgent' })]
    expect(rows.sort(byPriority).map((row) => row.key)).toEqual(['urgent', 'new', 'old', 'low', 'none'])
  })
  it('knows what nobody can take yet: an idea, one that waits, and one behind a task that is not done', () => {
    const ready = (more: Partial<Task>) => !notReady(task('one', more).data, new Set(['open']))
    expect([ready({}), ready({ readiness: 'Ready' }), ready({ blockedBy: ['done'] })]).toEqual([true, true, true])
    expect([ready({ readiness: 'Backlog' }), ready({ readiness: 'Waiting' }), ready({ blockedBy: ['done', 'open'] })]).toEqual([false, false, false])
  })
  it('counts the comments of each task', () => {
    const counts = commentCounts([comment('1', 'a', 'x'), comment('2', 'b', 'x'), comment('3', 'a', 'x'), comment('4', undefined, 'x')])
    expect([...counts]).toEqual([['a', 2], ['b', 1]])
  })
  it('writes a number with the prefix of the board', () => {
    expect(taskNumber(12, 'HYP')).toBe('HYP-12')
    expect(taskNumber(12, undefined)).toBe('#12')
    expect(taskNumber(undefined, 'HYP')).toBe('')
  })
})

describe('cycles', () => {
  const cycles = Array.from({ length: 9 }, (_, week): Kept<Cycle> => ({ key: `${week + 1}`, data: { name: `Cycle ${week + 1}`, starts: `2026-01-${String(week * 3 + 1).padStart(2, '0')}`, ends: `2026-01-${String(week * 3 + 3).padStart(2, '0')}`, dateCreated: '2026-01-01T00:00:00Z' } })).reverse()
  const near = (today: string) => cyclesAround(cycles, today).near.map((cycle) => cycle.key)

  it('shows the one of today and two on each side', () => expect(near('2026-01-14')).toEqual(['3', '4', '5', '6', '7']))
  it('shows the first ones before all of them, and the last ones after', () => {
    expect(near('2025-12-01')).toEqual(['1', '2', '3'])
    expect(near('2026-03-01')).toEqual(['7', '8', '9'])
  })
  it('keeps all of them in order', () => expect(cyclesAround(cycles, '2026-01-14').all[0]!.key).toBe('1'))
  it('is empty without cycles', () => expect(cyclesAround([], '2026-01-14')).toEqual({ all: [], near: [] }))
})
