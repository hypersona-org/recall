import { describe, expect, it } from 'vitest'
import { boardingIn, isFolded, turn } from './boarding'
import type { Kept } from './find'
import type { Task } from './kinds/task'
import { datesIn, fits, inOrder, loadOf } from './planning'
import type { Week } from './weeks'

const dateCreated = '2026-12-01T09:00:00Z'
const task = (key: string, data: Partial<Task> = {}): Kept<Task> => ({ key, data: { name: key, status: 'Open', from: 'you', dateCreated, ...data } })
const week = (key: string, starts: string, ends: string): Week => ({ key, data: { name: key, starts, ends, dateCreated } })
const [NOW, NEXT] = [week('w1', '2027-01-04', '2027-01-10'), week('w2', '2027-01-11', '2027-01-17')]
const keys = (tasks: Kept<Task>[]) => tasks.map(({ key }) => key)

describe('planning a week', () => {
  it('orders the backlog by priority, by date with the undated last, or by when it came in', () => {
    const tasks = [task('a', { priority: 'Low', due: '9999-12-31' }), task('b', { priority: 'Urgent' }), task('c', { dateCreated: '2027-01-02T09:00:00Z', due: '2027-01-20' })]
    expect([keys(inOrder(tasks, 'priority'))[0], keys(inOrder(tasks, 'date')), keys(inOrder(tasks, 'newest'))[0]]).toEqual(['b', ['c', 'a', 'b'], 'c'])
  })
  it('counts what is planned, what this week leaves and what got done lately', () => {
    const tasks = [task('planned', { cycle: 'w2' }), task('held', { cycle: 'w2', onHold: true }), task('done', { cycle: 'w1', status: 'Done', dateModified: '2027-01-06T09:00:00Z' }), task('open', { cycle: 'w1' })]
    const load = loadOf(NEXT, tasks, { week: NOW, tasks: tasks.slice(2) }, new Date('2027-01-07T10:00:00Z'))
    expect([keys(load.planned), keys(load.left), load.lately]).toEqual([['planned'], ['open'], 1])
    expect(loadOf(NOW, tasks, { week: NOW, tasks }, new Date()).left).toEqual([])
  })
  it('says whether that fits', () => {
    expect([fits(0, 5), fits(4, 0), fits(5, 5), fits(7, 5), fits(9, 5)].map((one) => one.split(' ').slice(-3).join(' '))).toEqual(['is planned yet.', 'it with yet.', 'so 5 fits.', 'a full week.', 'is a lot.'])
  })
  it('lists the days in it, and the person first on a day', () => {
    const project = { key: 'p', data: { name: 'Shop', from: 'you', dateCreated, due: '2027-01-17', milestones: [{ key: 'a', name: 'Ready', due: '2027-01-12' }, { key: 'b', name: 'Tried', due: '2027-01-11', reached: '2027-01-05' }] } }
    const asks = [{ key: 'q', data: { question: 'May it go?', from: 'codex', dateCreated, neededBy: '2027-01-12' } }]
    const dates = datesIn(NEXT, { tasks: [task('t', { due: '2027-01-13T00:00:00Z' }), task('u', { due: '2027-01-13', status: 'Done' }), task('v', { due: '2027-01-18' })], projects: [project], asks: asks as never })
    expect(dates.map(({ day, text }) => `${day.slice(8)} ${text}`)).toEqual(['12 May it go?', '12 Shop: Ready', '13 t', '17 Shop is due'])
  })
})

describe('how the board looks on this device', () => {
  const kept = new Map<string, string>()
  const store = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) }
  const boarding = boardingIn(store, 'someone')
  it('starts with projects, and leaves out what it cannot read', () => {
    expect(boarding.read()).toMatchObject({ rows: 'project', hide: true, folded: false, group: 'project', order: 'priority' })
    for (const odd of ['{', 'null', '{"rows":"moon","order":"moon","turned":7}']) { kept.set('recall.board someone', odd); expect(boarding.read()).toMatchObject({ rows: 'project', order: 'priority', turned: [] }) }
  })
  it('keeps what the person picked, for one persona only', () => {
    boarding.keep({ ...boarding.read(), rows: 'agent' })
    expect([boarding.read().rows, boardingIn(store, 'another').read().rows]).toEqual(['agent', 'project'])
    boarding.forget()
    expect(boarding.read().rows).toBe('project')
  })
  it('starts an area as one line, and remembers a turn for each kind of row', () => {
    const [area, project] = [{ id: 'a', area: true }, { id: 'p' }]
    const first = boarding.read()
    expect([isFolded(area, first), isFolded(project, first), isFolded(project, { ...first, folded: true })]).toEqual([true, false, true])
    const turned = turn(area, first)
    expect([isFolded(area, turned), isFolded(area, { ...turned, rows: 'agent' }), isFolded(area, turn(area, turned))]).toEqual([false, true, true])
  })
})
