import { describe, expect, it } from 'vitest'
import type { Kept } from './find'
import type { Ask } from './kinds/ask'
import type { Review } from './kinds/review'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'
import type { Update } from './kinds/update'
import { around, clockOf, dayOf, entriesOf, momentsOf, noonOf, passes, WHATS, type Moment, type Rows } from './timeline'

/** A time on a day where the tests run, since a day is the person's own. */
const at = (time: string, day = '2026-02-10') => new Date(`${day}T${time}:00`).toISOString()
const DAY = '2026-02-10'
const early = at('09:00', '2026-01-05')
const task = (key: string, data: Partial<Task> = {}): Kept<Task> => ({ key, data: { name: `Task ${key}`, status: 'Open', from: 'you', dateCreated: early, ...data } })
const ask = (key: string, data: Partial<Ask> = {}): Kept<Ask> => ({ key, data: { question: `${key}? More words.`, from: 'claude', dateCreated: at('10:00'), ...data } })
const run = (key: string, data: Partial<Run> = {}): Kept<Run> => ({ key, data: { task: '1', agent: 'claude', outcome: 'Delivered', started: at('09:00'), ended: at('09:30'), ...data } })
const review = (key: string, data: Partial<Review> = {}): Kept<Review> => ({ key, data: { run: 'r', task: '1', verdict: 'Approved', dateCreated: at('11:00'), ...data } })
const update = (key: string, data: Partial<Update> = {}): Kept<Update> => ({ key, data: { text: `**${key}** is done`, from: 'claude', dateCreated: at('10:00'), ...data } })
const none: Rows = { tasks: [], updates: [], asks: [], answers: [], decisions: [], runs: [], reviews: [], memories: [], lines: [], projects: [] }
/** Without the tasks themselves, which were added long ago. */
const lately = (rows: Partial<Rows>) => momentsOf({ ...none, ...rows }).filter((one) => one.at > early)
const inShort = (moments: Moment[]) => moments.map(({ sort, who, verb, title, text }) => [sort, who, verb, title, text])

describe('what happened on the board', () => {
  it('is told from every kind, the newest first', () => {
    const moments = lately({
      tasks: [task('1', { project: 'p' }), task('2', { from: 'codex', for: 'claude', dateCreated: at('08:00') })],
      asks: [ask('May I', { task: '1' })],
      answers: [{ key: 'a', data: { ask: 'May I', text: 'Yes, **do**.', dateCreated: at('10:05') } }, { key: 'b', data: { ask: 'gone', text: 'No.', dateCreated: at('10:06') } }],
      decisions: [{ key: 'd', data: { text: 'We go on Monday', because: 'It is quiet then', decidedBy: 'claude', dateCreated: at('10:07') } }],
      updates: [update('u', { task: '1' }), update('v', { from: 'you', to: 'claude', project: 'q', dateCreated: at('10:09') })],
      memories: [{ key: 'm', data: { body: 'Shorter mails.\n\nPlease.', writer: 'codex', learned: at('10:10') } }, { key: 'n', data: { body: 'Old' } }, { key: 'o', data: { body: 'Mine', learned: at('10:11') } }],
    })
    expect(inShort(moments)).toEqual([
      ['memory', 'you', 'remembered', 'Mine', undefined], ['memory', 'codex', 'remembered', 'Shorter mails.', undefined],
      ['comment', 'you', 'wrote to claude', undefined, 'v is done'], ['decision', 'claude', 'decided', 'We go on Monday', 'It is quiet then'],
      ['answer', 'you', 'answered', undefined, 'No.'], ['answer', 'you', 'answered claude', 'May I?', 'Yes, do.'],
      ['ask', 'claude', 'asked you', 'May I?', undefined], ['comment', 'claude', 'wrote', undefined, 'u is done'], ['added', 'codex', 'added a task for claude', 'Task 2', undefined],
    ])
    expect(moments.find((one) => one.sort === 'ask')).toMatchObject({ task: '1', project: 'p', opens: 'May I' })
    expect(moments.find((one) => one.key === 'v')).toMatchObject({ project: 'q' })
  })
  it('tells a review with its comment once, and an approval instead of the finished task', () => {
    const rows = {
      tasks: [task('1', { status: 'Done', claimedBy: 'claude', dateModified: at('12:00') })],
      runs: [run('r', { summary: 'First *try*.' }), run('s', { started: at('11:10'), ended: undefined }), run('t', { outcome: 'Running' })],
      reviews: [review('x', { verdict: 'SentBack', comment: 'u' }), review('y', { run: 's', dateCreated: at('12:00') })],
      updates: [update('u', { from: 'you', to: 'claude', text: 'Say how many.' })],
    }
    expect(inShort(lately(rows))).toEqual([
      ['approved', 'you', 'approved', 'Task 1', undefined], ['result', 'claude', 'sent you a result', 'Task 1', undefined],
      ['back', 'you', 'sent back', 'Task 1', 'Say how many.'], ['result', 'claude', 'sent you a result', 'Task 1', 'First try.'],
    ])
  })
  it('tells a task that was approved and then finished again', () => {
    const again = (more: Partial<Task>, runs = [run('r')]) => inShort(lately({ tasks: [task('1', { status: 'Done', dateModified: at('15:00'), ...more })], runs, reviews: [review('x')] }))[0]
    expect(again({})).toEqual(['done', 'you', 'finished', 'Task 1', undefined])
    // A label that it gets later does not finish it again.
    expect(again({ claimedBy: 'claude' })![0]).toBe('approved')
    expect(again({ claimedBy: 'claude', dateModified: undefined })![0]).toBe('approved')
    expect(again({ claimedBy: 'claude' }, [run('r'), run('s', { started: at('14:00'), ended: at('14:30'), summary: 'Again.' })])).toEqual(['done', 'claude', 'finished', 'Task 1', 'Again.'])
  })
  it('tells a task that needed no review as finished, by who did it', () => {
    const tasks = [task('1', { status: 'Done', claimedBy: 'claude', dateModified: at('15:00') }), task('2', { status: 'Done', dateModified: at('08:00') }), task('3', { status: 'Done' })]
    expect(inShort(lately({ tasks, runs: [run('r', { agent: 'night', summary: 'Tidy now.' })] }))).toEqual([
      ['done', 'night', 'finished', 'Task 1', 'Tidy now.'], ['done', 'you', 'finished', 'Task 2', undefined],
    ])
    // Without the end of a run, its start is the last thing known.
    expect(lately({ tasks, runs: [run('r', { ended: undefined })] })[0]!.at).toBe(at('09:00'))
  })
  it('keeps what was done on a task that is gone', () => {
    expect(inShort(lately({ runs: [run('r', { outcome: 'Failed', ended: undefined })], reviews: [review('x')] }))).toEqual([
      ['approved', 'you', 'approved', 'A task that is gone', undefined], ['failed', 'claude', 'could not finish', 'A task that is gone', undefined],
    ])
  })
  it('is picked by what it is and by who did it, and every kind has a place', () => {
    const [asked, comment] = lately({ updates: [update('u')], asks: [ask('q', { from: 'codex', dateCreated: at('10:01') })] })
    expect([passes(asked!, 'Everything'), passes(asked!, 'Questions and answers', 'codex'), passes(asked!, 'Questions and answers', 'claude'), passes(comment!, 'Finished')]).toEqual([true, true, false, false])
    const sorts = ['ask', 'answer', 'decision', 'result', 'failed', 'approved', 'back', 'done', 'comment', 'memory', 'added'] as const
    for (const sort of sorts) expect(WHATS.slice(1).filter((what) => passes({ ...comment!, sort }, what))).toHaveLength(1)
  })
})

describe('the days', () => {
  it('are the days of the person, and only real ones', () => {
    expect(dayOf(new Date(at('23:59')))).toBe(DAY)
    expect(dayOf(noonOf(DAY)!)).toBe(DAY)
    for (const day of ['2026-02-30', 'soon', '2026-2-1', '']) expect(noonOf(day)).toBeUndefined()
  })
  it('lead to the next one on which something happened, and no further than today', () => {
    const moments = lately({ updates: [update('u', { dateCreated: at('10:00', '2026-02-03') }), update('v', { dateCreated: at('10:00', '2026-02-07') }), update('w', { dateCreated: at('10:00', '2026-02-20') })] })
    expect(around(DAY, DAY, moments)).toEqual({ before: '2026-02-07', after: undefined })
    expect(around('2026-02-07', DAY, moments)).toEqual({ before: '2026-02-03', after: DAY })
    expect(around('2026-02-03', DAY, moments)).toEqual({ before: undefined, after: '2026-02-07' })
    expect(around('2026-03-01', DAY, moments)).toEqual({ before: '2026-02-07', after: undefined })
  })
})

describe('the list of a day', () => {
  it('takes tasks that one finished or added in one go together', () => {
    const done = (key: string, time: string, more: Partial<Task> = {}) => task(key, { status: 'Done', claimedBy: 'claude', dateModified: at(time), project: 'p', ...more })
    const entries = entriesOf(lately({
      tasks: [done('1', '10:00'), done('2', '10:10'), done('3', '10:20', { project: 'q' }), done('4', '10:30', { claimedBy: 'codex' }), task('5', { dateCreated: at('11:00') }), task('6', { dateCreated: at('11:00') })],
      updates: [update('u', { dateCreated: at('10:40') }), update('v', { dateCreated: at('10:41') })],
    }))
    expect(entries.map(({ who, verb, project, tasks }) => [who, verb, project, tasks?.map((one) => one.name)])).toEqual([
      ['you', 'added two tasks', undefined, ['Task 5', 'Task 6']], ['claude', 'wrote', undefined, undefined], ['claude', 'wrote', undefined, undefined],
      ['codex', 'finished', 'p', undefined], ['claude', 'finished three tasks', undefined, ['Task 3', 'Task 2', 'Task 1']],
    ])
  })
})

describe('the clock of a day', () => {
  const now = new Date(at('12:00'))
  const signs = (who: string, ...times: string[]) => times.map((time) => update(`${who} ${time}`, { from: who, dateCreated: at(time) }))
  const clockWith = (rows: Partial<Rows>, day = DAY, when = now) => clockOf(day, lately(rows).filter((one) => dayOf(new Date(one.at)) === day), rows.runs ?? [], when)

  it('has a lane for everyone, the person first and then who began first', () => {
    const clock = clockWith({ updates: [...signs('claude', '10:00', '10:30', '11:45'), ...signs('codex', '08:00'), ...signs('you', '09:00', '09:30')] })
    expect(clock.lanes.map((lane) => lane.who)).toEqual(['you', 'codex', 'claude'])
    // From eight to one: half an hour more than now, in whole hours.
    expect(clock.hours).toEqual([8, 9, 10, 11, 12].map((hour, i) => ({ hour, at: i / 5 })))
    expect(clock.now).toBeCloseTo(4 / 5)
    // Two signs within an hour are one stretch of work, and the person has no bar.
    expect(clock.lanes.map((lane) => lane.bars)).toEqual([[], [], [{ from: 2 / 5, to: 2.5 / 5 }]])
    expect(clock.lanes[2]!.marks.map(({ at: place, count, says }) => [place, count, says])).toEqual([[2 / 5, 1, 'wrote: claude 10:00 is done'], [2.5 / 5, 1, 'wrote: claude 10:30 is done'], [0.75, 1, 'wrote: claude 11:45 is done']])
  })
  it('draws a run from its start to its end, and to now while it runs', () => {
    const runs = [run('1', { started: at('08:00'), ended: at('09:00') }), run('2', { started: at('08:30'), ended: at('10:00') }), run('3', { agent: 'codex', outcome: 'Running', started: at('11:00'), ended: undefined })]
    expect(clockWith({ runs }).lanes.map(({ who, bars }) => [who, bars])).toEqual([['claude', [{ from: 0, to: 2 / 5 }]], ['codex', [{ from: 3 / 5, to: 4 / 5 }]]])
  })
  it('cuts a run at midnight, and leaves one that never ended on the day it began', () => {
    const runs = [run('1', { started: at('23:00', '2026-02-09'), ended: at('02:00', '2026-02-11') }), run('2', { agent: 'lost', outcome: 'Running', started: at('13:00', '2026-02-09'), ended: undefined })]
    expect(clockWith({ runs }).lanes).toEqual([{ who: 'claude', bars: [{ from: 0, to: 1 }], marks: [] }])
    const before = clockWith({ runs, updates: [update('u', { from: 'lost', dateCreated: at('15:00', '2026-02-09') })] }, '2026-02-09')
    expect(before.now).toBeUndefined()
    expect(before.hours[0]!.hour).toBe(13)
    expect(before.lanes.map(({ who, bars }) => [who, bars.length])).toEqual([['lost', 1], ['claude', 1]])
    expect(before.lanes[0]!.bars[0]!.to).toBeCloseTo(2 / 11)
  })
  it('names at most twelve hours, and reaches back late in the evening', () => {
    const long = clockWith({ updates: signs('claude', '00:10', '23:50') }, '2026-02-10', new Date(at('12:00', '2026-02-11')))
    expect(long.hours.map(({ hour }) => hour)).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22])
    expect(clockWith({ updates: signs('claude', '23:20') }, DAY, new Date(at('23:50'))).hours.map(({ hour }) => hour)).toEqual([19, 20, 21, 22, 23])
    expect(clockOf(DAY, [], [], now).hours).toHaveLength(5)
  })
  it('holds fewer signs and names in a small window', () => {
    const rows = { updates: signs('claude', '08:00', '08:10', '08:20', '17:30') }
    const [large, small] = [1070, 340].map((wide) => clockOf(DAY, lately(rows), [], new Date(at('12:00', '2026-02-11')), undefined, wide))
    expect(large!.lanes[0]!.marks.map(({ count }) => count)).toEqual([2, 1, 1])
    expect(small!.lanes[0]!.marks.map(({ count }) => count)).toEqual([3, 1])
    expect([large, small].map((clock) => clock!.hours.map(({ hour }) => hour))).toEqual([[8, 9, 10, 11, 12, 13, 14, 15, 16, 17], [8, 10, 12, 14, 16]])
  })
  it('makes one sign of what would stand on each other, and leaves out what is not asked for', () => {
    const rows = { updates: signs('claude', '10:00', '10:02', '10:04'), asks: [ask('q', { dateCreated: at('10:05') })] }
    expect(clockWith(rows).lanes[0]!.marks).toMatchObject([{ key: 'q', sort: 'ask', count: 4, says: '4 things' }])
    const only = clockOf(DAY, lately(rows), [], now, (one) => one.sort === 'ask')
    // The bar still tells that the agent was at work.
    expect(only.lanes[0]).toMatchObject({ marks: [{ key: 'q', count: 1 }], bars: [{}] })
  })
})
