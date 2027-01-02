import { describe, expect, it } from 'vitest'
import type { Kept } from './find'
import type { Ask } from './kinds/ask'
import type { Label } from './kinds/label'
import type { Project } from './kinds/project'
import type { Task } from './kinds/task'
import { byEnd, cellsOf, endOf, endWords, isIn, lanesOf, milestonesOf, nextMilestone, progressOf, ROWS, signOf, standOf, type Around } from './lanes'

const dateCreated = '2026-12-01T09:00:00Z'
const task = (key: string, data: Partial<Task> = {}): Kept<Task> => ({ key, data: { name: key, status: 'Open', from: 'you', dateCreated, ...data } })
const project = (key: string, data: Partial<Project> = {}): Kept<Project> => ({ key, data: { name: key, from: 'you', dateCreated, ...data } })
const ask = (number?: number) => ({ key: `ask ${number}`, data: { question: 'So?', number, from: 'codex', dateCreated } }) as Kept<Ask>
const around = (more: Partial<Around> = {}): Around => ({ tasks: new Map(), asks: new Map(), prefix: 'HYP', today: '2027-01-07', ...more })
const sign = (data: Partial<Task>, more: Partial<Around> = {}) => signOf(task('t', data), around(more))

describe('the line under a card', () => {
  it('says first what the person can do about it', () => {
    const late = { due: '2027-01-05T00:00:00Z' }
    expect(sign(late, { asks: new Map([['t', [ask(41)]]]) })).toEqual({ kind: 'you', text: 'Question 41 to you' })
    expect(sign(late, { asks: new Map([['t', [1, 2, 3, 4].map(ask)]]) })?.text).toBe('Questions 1, 2 and 2 more to you')
    expect(sign(late, { asks: new Map([['t', [ask()]]]) })?.text).toBe('A question to you')
    expect(sign({ status: 'Review' })).toEqual({ kind: 'you', text: 'Ready for you to review' })
    expect(sign({ for: 'you', due: '2027-01-08T00:00:00Z' })).toEqual({ kind: 'you', text: 'Yours, by Friday 8 January' })
  })
  it('names what holds it up, and no longer once that is over', () => {
    const tasks = new Map([task('a', { number: 12 }), task('b', { status: 'Done', number: 13 }), task('c', { status: 'Dropped' })].map((one) => [one.key, one]))
    expect(sign({ blockedBy: ['a', 'b', 'c', 'gone'], waitsFor: ['the new rates'], notBefore: '2027-01-20' }, { tasks })).toEqual({ kind: 'waits', text: 'Waits for HYP-12, the new rates and 1 more' })
    expect(sign({ blockedBy: ['b'], notBefore: '2027-01-07' }, { tasks })).toBeUndefined()
  })
  it('gives its date, and nothing once it is done', () => {
    expect([sign({ due: '2027-01-06' })?.kind, sign({ due: '2027-01-07' })?.text, sign({ due: '2027-01-09' })?.text]).toEqual(['late', 'Due today', 'Due 9 January'])
    expect(sign({ due: '2027-01-06', status: 'Done' })).toBeUndefined()
  })
  it('counts its pull requests when there is nothing else to say', () => expect(sign({ pullRequests: ['https://a.example/1'] })?.text).toBe('1 pull request'))
})

describe('the parts of the board', () => {
  const has = (part: 'you' | 'start' | 'late', data: Partial<Task>) => isIn(part, task('t', data), sign(data), '2027-01-07')
  it('leaves for an agent what nobody has and nothing holds up', () => {
    expect([has('start', {}), has('start', { due: '2027-01-06' }), has('start', { status: 'Claimed' }), has('start', { for: 'you' }), has('start', { waitsFor: ['rain'] }), has('start', { status: 'Done' })]).toEqual([true, true, false, false, false, false])
  })
  it('has what is late, whatever its line says', () => expect([has('late', { due: '2027-01-06', waitsFor: ['rain'] }), has('late', { due: '2027-01-07' }), has('late', { due: '2027-01-06', status: 'Done' })]).toEqual([true, false, false]))
})

describe('the rows', () => {
  const projects = [project('server', { ongoing: true }), project('later'), project('shop', { due: '2027-02-05', area: 'server' }), project('bills', { due: '2027-01-22' }), project('old', { stage: 'Finished' })]
  const labels: Kept<Label>[] = [{ key: 'l1', data: { name: 'security', dateCreated } as Label }]
  const names = (tasks: Kept<Task>[], by: Parameters<typeof lanesOf>[1]) => lanesOf(tasks, by, { projects, labels }).map((lane) => `${lane.name} ${lane.tasks.length}`)
  it('are the projects by their end, then what has none, then the areas', () => {
    expect(names([task('a', { project: 'shop' }), task('b'), task('c', { project: 'gone' })], 'project')).toEqual(['bills 0', 'shop 1', 'later 0', 'No project 2', 'server 0'])
  })
  it('keep a finished project while there is work of it', () => expect(names([task('a', { project: 'old' })], 'project')).toContain('old 1'))
  it('count a project under its area', () => expect(names([task('a', { project: 'shop' }), task('b', { project: 'server' }), task('c', { project: 'bills' })], 'area')).toEqual(['server 2', 'No area 1']))
  it('hold every task, whatever became of its project, area, priority or label', () => {
    const area = (key: string) => [project(`${key} going`, { ongoing: true }), project(`${key} over`, { ongoing: true, stage: 'Finished' })]
    const odd = [...area('a'), project('in one that is over', { area: 'a over' }), project('in one that is gone', { area: 'gone' }), project('in no area', { area: 'in one that is over' }), project('over', { stage: 'Finished' })]
    const tasks = [...odd.map(({ key }) => task(key, { project: key })), task('gone', { project: 'gone', priority: 'Critical' as 'Low', labels: ['gone'] }), task('bare')]
    for (const { by } of ROWS) expect(new Set(lanesOf(tasks, by, { projects: odd, labels }).flatMap((lane) => lane.tasks.map(({ key }) => key))), by).toEqual(new Set(tasks.map(({ key }) => key)))
    expect(lanesOf(tasks, 'area', { projects: odd, labels }).map((lane) => `${lane.name} ${lane.tasks.length}`)).toEqual(['a going 1', 'a over 2', 'No area 5'])
  })
  it('put the person first and then who has most in hand', () => {
    expect(names([task('a', { claimedBy: 'codex', status: 'Claimed' }), task('b', { claimedBy: 'claude', status: 'Claimed' }), task('c', { claimedBy: 'claude', status: 'Review' }), task('d', { for: 'you' }), task('e')], 'agent')).toEqual(['You 1', 'claude 2', 'codex 1', 'Nobody yet 1'])
  })
  it('never lose a task with a priority or a label this version cannot place', () => {
    expect(names([task('a', { priority: 'Someday' as 'Low' })], 'priority').at(-1)).toBe('No priority 1')
    expect(names([task('a', { labels: ['gone'] }), task('b', { labels: ['l1'] })], 'label')).toEqual(['security 1', 'No label 1'])
    expect([standOf(task('a', { status: 'Paused' as 'Open' }).data), standOf(task('a', { status: 'toString' as 'Open' }).data)]).toEqual(['Open', 'Open'])
  })
  it('put first in a column what needs the person, and last what cannot start', () => {
    const tasks = [task('waits', { priority: 'Urgent', waitsFor: ['rain'] }), task('plain', { priority: 'High' }), task('yours', { for: 'you' })]
    expect(cellsOf(tasks, new Map(tasks.map((one) => [one.key, signOf(one, around())]))).Open.map(({ key }) => key)).toEqual(['yours', 'plain', 'waits'])
  })
})

describe('a project and its milestones', () => {
  const opening = { key: 'o', name: 'Opening week', starts: '2027-02-01', due: '2027-02-05' }
  const ready = { key: 'r', name: 'Ready to show', due: '2027-01-15' }
  it('ends with its last milestone when it has no date of its own', () => {
    expect([endOf(project('p', { milestones: [opening, ready] }).data), endOf(project('p').data), endWords(project('p').data)]).toEqual(['2027-02-05', undefined, 'No date yet'])
    expect(endWords(project('p', { milestones: [opening] }).data, true)).toBe('1 to 5 February')
  })
  it('names the next step, and leaves out the one that is its end', () => {
    const { data } = project('p', { milestones: [{ key: 'x', name: 'No day' }, opening, ready] })
    expect(milestonesOf(data).map(({ key }) => key)).toEqual(['r', 'o', 'x'])
    expect(nextMilestone(data)?.key).toBe('r')
    expect(nextMilestone(project('p', { milestones: [{ ...ready, reached: '2027-01-14' }, opening] }).data)).toBeUndefined()
  })
  it('puts one without a date after the last day there is', () => {
    expect([project('none'), project('far', { due: '9999-12-31' })].sort(byEnd).map(({ key }) => key)).toEqual(['far', 'none'])
  })
  it('is only whole when every task is done', () => {
    const tasks = [...Array.from({ length: 199 }, (_, i) => task(`${i}`, { status: 'Done' })), task('last'), task('dropped', { status: 'Dropped' })]
    expect(progressOf(tasks)).toEqual({ done: 199, all: 200, percent: 99 })
    expect(progressOf([]).percent).toBe(0)
  })
})
