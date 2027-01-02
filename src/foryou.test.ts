import { describe, expect, it } from 'vitest'
import type { Kept } from './find'
import {
  ORDERS, answerKindOf, askedBy, byDay, closedSince, dayIn, priorityOf, checksInWords, checksOf, everyItem, holdsInWords, madeBy, pressing, questionItems, resultItems, runsOn, shelvesOf, shortDay, tryInWords, untilDay, waitingInWords,
  type Group, type Item, type Order,
} from './foryou'
import type { Ask } from './kinds/ask'
import type { Line } from './kinds/line'
import type { Project } from './kinds/project'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'

const dateCreated = '2026-01-01T00:00:00Z'
const task = (key: string, more: Partial<Task> = {}): Kept<Task> => ({ key, data: { name: `Task ${key}`, status: 'Open', from: 'you', dateCreated, ...more } })
const ask = (key: string, on?: string): Kept<Ask> => ({ key, data: { question: `${key}? More words.`, from: 'codex', task: on, dateCreated } })
const run = (key: string, on: string, started: string, more: Partial<Run> = {}): Kept<Run> => ({ key, data: { task: on, agent: 'codex', outcome: 'Delivered', started, ...more } as Run })
const line = (checks?: string[]): Kept<Line> => ({ key: 'l1', data: { name: 'Fix a bug', review: 'EveryResult', from: 'you', dateCreated, checks } })

describe('questions', () => {
  it('stand first when most work waits for them: their own task, those behind it, and those that name them', () => {
    const items = questionItems([ask('one'), ask('two', 'a'), ask('three'), ask('four', 'b')], [task('a'), task('b', { status: 'Done' }), task('c', { blockedBy: ['a', 'b'] }), task('d', { waitsForAnswers: ['two', 'three'] })])
    expect(items.map((item) => item.key)).toEqual(['two', 'three', 'four', 'one'])
    expect(items[0]).toMatchObject({ kind: 'question', title: 'two?', from: 'codex', task: 'a', holds: [{ key: 'a' }, { key: 'd' }, { key: 'c' }] })
    expect(items[2]!.holds.map(({ key }) => key)).toEqual(['c'])
  })
})

describe('a question as an agent can write it', () => {
  it('has a day only when its date is one of the calendar', () => {
    expect(['2027-01-15', '2027-01-15+01:00', '2027-01-15Z', '99999-01-01', '-0044-03-15', '2027-13-01', 'soon', undefined].map(dayIn)).toEqual(['2027-01-15', '2027-01-15', '2027-01-15', undefined, undefined, undefined, undefined, undefined])
  })
  it('stands in the list whatever its dates, kind and priority are', () => {
    const odd = (key: string, more: object): Kept<Ask> => ({ key, data: { ...ask(key).data, ...more } })
    const items = questionItems([odd('zone', { neededBy: '2027-01-15+01:00' }), odd('far', { neededBy: '99999-01-01' }), odd('last', { neededBy: '9999-12-31' }), odd('new', { answerKind: 'https://example.org/board#Vote', priority: 'https://example.org/board#Someday' }), odd('own', { answerKind: 'toString' })], [])
    const milestones = [{ key: 'm', name: 'Opening', starts: '2027-02-01+01:00' }, { key: 'n', name: 'Never', starts: '99999-02-01' }]
    const projects: Kept<Project>[] = [{ key: 'p', data: { name: 'Shop', dateCreated, milestones } as Project }]
    for (const group of ['date', 'kind'] as const) {
      const shelves = shelvesOf(items, { order: 'needed', group }, new Set(), { projects, tasks: [] }, new Date(2027, 0, 4, 9))
      expect(shelves.flatMap((shelf) => shelf.items.map(({ key }) => key)).sort()).toEqual(['far', 'last', 'new', 'own', 'zone'])
    }
    expect(items.map(({ neededBy }) => neededBy)).toEqual(['2027-01-15', '9999-12-31', undefined, undefined, undefined])
    expect([answerKindOf({ answerKind: 'Look' } as Ask), priorityOf({ priority: 'Low' } as Ask), answerKindOf({} as Ask)]).toEqual(['Look', 'Low', undefined])
    expect(items.filter(({ answerKind, priority }) => answerKind || priority)).toEqual([])
  })
  it('leaves a trace when it closed since yesterday evening, also at night, with an offset or with a time that is yet to come', () => {
    const shut = (key: string, closed?: string): Kept<Ask> => ({ key, data: { ...ask(key).data, closed } })
    const asks = [shut('open'), shut('before', '2027-01-06T16:59:00Z'), shut('night', '2027-01-07T00:30:00+01:00'), shut('today', '2027-01-07T08:00:00Z'), shut('ahead', '2027-03-01T08:00:00Z'), shut('answered', '2027-01-07T08:30:00Z')]
    expect(closedSince(asks, new Set(['answered']), new Date('2027-01-06T17:00:00Z')).map(({ key }) => key)).toEqual(['ahead', 'today', 'night'])
  })
})

describe('the order and the groups of the questions', () => {
  const q = (key: string, more: Partial<Item> = {}): Item => ({ key, kind: 'question', title: key, from: 'codex', at: dateCreated, holds: [], ...more })
  const holds = (n: number) => Array.from({ length: n }, (_, i) => task(String(i)))
  const by = (order: Order, ...items: Item[]) => [...items].sort(ORDERS[order]).map(({ key }) => key)
  it('takes the day first, then what waits, then the priority, then the newest', () => {
    const items = [q('newer', { at: '2026-01-02T00:00:00Z' }), q('older'), q('low', { priority: 'Low' }), q('held', { holds: holds(1) }), q('later', { neededBy: '2026-02-02' }), q('sooner', { neededBy: '2026-01-31' })]
    expect(by('needed', ...items)).toEqual(['sooner', 'later', 'held', 'low', 'newer', 'older'])
    expect(by('newest', ...items)[0]).toBe('newer')
    expect(by('waits', ...items).slice(0, 2)).toEqual(['held', 'sooner'])
  })
  it('puts Urgent first and no priority last', () =>
    expect(by('priority', q('none', { neededBy: '2026-01-31' }), q('Low', { priority: 'Low' }), q('Urgent', { priority: 'Urgent' }), q('High', { priority: 'High' }))).toEqual(['Urgent', 'High', 'Low', 'none']))

  const project = (key: string, more: Partial<Project> = {}): Kept<Project> => ({ key, data: { name: `Project ${key}`, from: 'you', dateCreated, ...more } })
  const shelves = (items: Item[], group: Group, now: string, projects: Kept<Project>[] = [], aside: string[] = [], tasks: Kept<Task>[] = []) =>
    shelvesOf(items, { order: 'needed', group }, new Set(aside), { projects, tasks }, new Date(now)).map(({ name, items: some, folded }) => [name + (folded ? ' (folded)' : ''), ...some.map(({ key }) => key)])
  const day = (neededBy: string) => q(neededBy, { neededBy })
  const days = ['2026-12-30', '2026-12-31', '2027-01-04', '2027-01-05', '2027-01-10', '2027-01-11', '2027-01-31', '2027-02-01'].map(day)
  it('group by day, with Monday before the weekend and the next big step after it', () => {
    const launch = project('p', { milestones: [{ key: 'gates', name: 'Gates', due: '2027-01-25' }, { key: 'week', name: 'Launch week', starts: '2027-02-01' }, { key: 'old', name: 'Old', starts: '2027-01-20', reached: '2027-01-02' }] })
    expect(shelves([...days, q('none')], 'date', '2026-12-31T12:00', [launch])).toEqual([
      ['Late', '2026-12-30'], ['By Monday', '2026-12-31', '2027-01-04'], ['Next week', '2027-01-05', '2027-01-10'],
      ['Before Launch week', '2027-01-11', '2027-01-31'], ['Later', '2027-02-01'], ['No date (folded)', 'none'],
    ])
  })
  it('group by week from Monday to Wednesday', () =>
    expect(shelves(days.slice(2), 'date', '2027-01-04T08:00')).toEqual([['This week', '2027-01-04', '2027-01-05', '2027-01-10'], ['Next week', '2027-01-11'], ['Later', '2027-01-31', '2027-02-01']]))
  it('have no name when nothing has a day', () => expect(shelves([q('a'), q('b')], 'date', '2027-01-04T08:00')).toEqual([['', 'a', 'b']]))
  it('group by project and by kind of answer, with the rest last', () => {
    const items = [q('a', { task: 't' }), q('b', { answerKind: 'OnlyYou' }), q('c', { task: 't', answerKind: 'MergeOrRelease' })]
    expect(shelves(items, 'project', dateCreated, [project('p')], [], [task('t', { project: 'p' })])).toEqual([['Project p', 'a', 'c'], ['No project', 'b']])
    expect(shelves(items, 'kind', dateCreated)).toEqual([['Only you can do this', 'b'], ['Merge or release', 'c'], ['Any answer', 'a']])
  })
  it('keep what was set aside apart, at the end', () =>
    expect(shelves([day('2027-01-04'), q('a')], 'date', '2027-01-04T08:00', [], ['2027-01-04'])).toEqual([['', 'a'], ['Set aside until tomorrow (folded)', '2027-01-04']]))
  it('say a day in words, and when there is hardly time left', () => {
    const now = new Date('2026-12-31T12:00')
    expect(['2026-12-31', '2027-01-01', '2027-01-04'].map((one) => shortDay(one, now))).toEqual(['Today', 'Tomorrow', 'Mon 4 Jan'])
    expect(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-04'].map((one) => byDay(one, now))).toEqual(['late', 'by today', 'by tomorrow', 'by Mon 4 Jan'])
    expect([askedBy('May it go?', 'by Monday'), askedBy('Read the words.', 'By Monday')]).toEqual(['May it go? By Monday', 'Read the words, by Monday'])
    expect(['2026-12-30', '2026-12-31', '2027-01-04'].map((one) => untilDay(one, now))).toEqual(['Late, was needed by Wednesday 30 December', 'By today', 'By Monday 4 January'])
    expect(['2026-12-30', '2027-01-04', '2027-01-05'].map((one) => pressing(one, now))).toEqual([true, true, false])
    expect(['2027-01-05', '2027-01-06'].map((one) => pressing(one, new Date('2027-01-04T08:00')))).toEqual([true, false])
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
  it('counts them, and says what holds up work', () => {
    expect(words()).toBe('Nothing waits for you.')
    expect(words(item('a'))).toBe('One thing waits for you.')
    expect(words(item('a', 1))).toBe('One thing waits for you. It holds up work.')
    expect(words(item('a', 1), item('b'))).toBe('Two things wait for you. One of them holds up work.')
    expect(words(item('a', 1), item('b', 3), item('c'))).toBe('Three things wait for you. Two of them hold up work.')
    expect(words(item('a', 1), item('b', 1))).toBe('Two things wait for you. They all hold up work.')
    expect(words(...Array.from({ length: 13 }, (_, i) => item(String(i))))).toBe('13 things wait for you.')
  })
  it('puts questions before results, and what holds up work before both', () => {
    expect(everyItem([item('question 1', 1), item('question 2')], [item('result 1', 1), item('result 2')]).map(({ key }) => key)).toEqual(['question 1', 'result 1', 'question 2', 'result 2'])
  })
  it('puts a question that is needed by a day before all of them', () =>
    expect(everyItem([{ ...item('dated'), neededBy: '2026-01-31' }, item('question')], [item('result', 1)]).map(({ key }) => key)).toEqual(['dated', 'result', 'question']))
  it('counts the tasks behind one, and the tries', () => {
    expect([0, 1, 2].map((n) => holdsInWords(item('a', n).holds))).toEqual(['', '1 task waits', '2 tasks wait'])
    expect([0, 1, 2, 5, 6].map(tryInWords)).toEqual(['', '', 'second try', 'fifth try', 'try 6'])
  })
})
