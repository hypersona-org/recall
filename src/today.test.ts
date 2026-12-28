import { describe, expect, it } from 'vitest'
import type { Kept } from './find'
import type { Event } from './kinds/event'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'
import type { Update } from './kinds/update'
import { HOUR, didSince, dueAllDay, dueToday, plannedToday, planner, yesterdayEvening, type Planned } from './today'

/** A moment on the clock of whoever runs the tests: day 14 is today. */
const at = (hour: number, minute = 0, day = 14) => new Date(2026, 0, day, hour, minute)
const iso = (hour: number, minute = 0, day = 14) => at(hour, minute, day).toISOString()
const now = at(12)
const task = (key: string, more: Partial<Task> = {}): Kept<Task> => ({ key, data: { name: `Task ${key}`, status: 'Open', from: 'you', dateCreated: iso(9, 0, 5), ...more } })
const event = (key: string, start: string, more: Partial<Event> = {}): Kept<Event> => ({ key, data: { summary: `Event ${key}`, start, ...more } })
const TODAY = '2026-01-14T00:00:00.000Z'

describe('due today', () => {
  it('takes a day without a time as that day, wherever the person is', () => {
    expect(dueToday(TODAY, at(0, 5))).toBe(true)
    expect(dueToday(TODAY, at(23, 55))).toBe(true)
    expect(dueToday('2026-01-15T00:00:00Z', at(23, 55))).toBe(false)
  })
  it('takes a time on the clock of the person', () => {
    expect(dueToday(iso(16, 30), now)).toBe(true)
    expect(dueToday(iso(16, 30, 15), now)).toBe(false)
    expect(dueToday(undefined, now)).toBe(false)
  })
  it('splits tasks with a time from those without one', () => {
    const tasks = [task('done', { due: TODAY, status: 'Done' }), task('day', { due: TODAY }), task('dropped', { due: TODAY, status: 'Dropped' }), task('hour', { due: iso(16, 30) }), task('done at an hour', { due: iso(17), status: 'Done' }), task('no date')]
    expect(dueAllDay(tasks, now).map(({ key }) => key)).toEqual(['day', 'done'])
    expect(plannedToday([], tasks, now)).toEqual([{ key: 'hour', kind: 'task', title: 'Task hour', at: iso(16, 30), line: 'Due today' }])
  })
})

describe('the plan of the day', () => {
  it('has the events of today by the hour, with the place', () => {
    const planned = plannedToday([event('late', iso(15)), event('early', iso(9, 30), { end: iso(10, 15), location: 'Café Central' }), event('tomorrow', iso(9, 0, 15))], [], now)
    expect(planned.map(({ title, line }) => [title, line])).toEqual([['Event early', '09:30 to 10:15 · Café Central'], ['Event late', '15:00']])
  })
  const box = (start: Date, end?: Date): Planned => ({ key: start.toISOString(), kind: 'event', title: 'One', at: start.toISOString(), end: end?.toISOString() })
  it('starts at the first thing or at this hour, and shows nine hours at least', () => {
    expect(planner([box(at(9, 30))], now).hours).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17])
    expect(planner([box(at(15))], now).hours[0]).toBe(12)
    expect(planner([box(at(8), at(21, 30))], now).hours).toHaveLength(14)
  })
  it('reaches back late in the evening, as the day ends at midnight', () => {
    expect(planner([box(at(23), at(1, 0, 15))], at(22, 50)).hours).toEqual([15, 16, 17, 18, 19, 20, 21, 22, 23])
  })
  it('puts a box and the line of now at their minutes', () => {
    const { placed, now: line, height } = planner([box(at(10, 30), at(12))], now)
    expect(placed[0]).toMatchObject({ top: HOUR / 2, height: HOUR * 1.5, lane: 0, lanes: 1 })
    expect(line).toBe(2 * HOUR)
    expect(height).toBe(9 * HOUR)
  })
  it('keeps a short one readable, and shares the width where two would overlap', () => {
    const { placed } = planner([box(at(9), at(9, 10)), box(at(9, 20), at(10)), box(at(14), at(15))], now)
    expect(placed[0]!.height).toBe(50)
    expect(placed.map(({ lane, lanes }) => [lane, lanes])).toEqual([[0, 2], [1, 2], [0, 1]])
  })
  it('gives a lane to the next one as soon as it is free', () => {
    const { placed } = planner([box(at(9), at(12)), box(at(9, 5), at(10)), box(at(10, 30), at(11, 30))], now)
    expect(placed.map(({ lane, lanes }) => [lane, lanes])).toEqual([[0, 2], [1, 2], [1, 2]])
  })
  it('is empty on an empty day', () => expect(planner([], now)).toMatchObject({ placed: [], now: 0 }))
})

describe('since yesterday evening', () => {
  const since = yesterdayEvening(now)
  it('is six o’clock yesterday', () => expect(since).toEqual(at(18, 0, 13)))
  it('tells what the agents did, the newest first, and nothing of the person or from before', () => {
    const update = (key: string, from: string, dateCreated: string): Kept<Update> => ({ key, data: { text: `Words **${key}**`, from, dateCreated, task: 'a' } })
    const run = (key: string, on: string, ended?: string): Kept<Run> => ({ key, data: { task: on, agent: 'codex', outcome: 'Delivered', started: iso(7), ended } as Run })
    const did = didSince(since, {
      updates: [update('new', 'claude', iso(9)), update('old', 'claude', iso(17, 0, 13)), update('mine', 'you', iso(9))],
      tasks: [task('a', { status: 'Review' }), task('b', { status: 'Done', claimedBy: 'claude', dateModified: iso(8) }), task('c', { status: 'Done', claimedBy: 'codex', dateModified: iso(6) }), task('d', { status: 'Done', claimedBy: 'codex', dateModified: iso(7) }), task('e', { status: 'Done', claimedBy: 'you', dateModified: iso(7) })],
      runs: [run('r1', 'a', iso(10)), run('r2', 'b', iso(8)), run('r3', 'a')],
      memories: [{ key: 'm1', data: { body: 'Likes **trains**', writer: 'claude', learned: iso(11) } }, { key: 'm2', data: { body: 'Mine', writer: 'you', learned: iso(11) } }, { key: 'm3', data: { body: 'By nobody', learned: iso(11) } }],
    })
    expect(did.map(({ who, text, task: on }) => [who, text, on])).toEqual([
      ['claude', 'Remembered: Likes trains', undefined],
      ['codex', 'Sent you “Task a” to review.', 'a'],
      ['claude', 'Words new', 'a'],
      ['claude', 'Finished “Task b”.', 'b'],
      ['codex', 'Finished two tasks: Task d, Task c.', undefined],
    ])
  })
})
