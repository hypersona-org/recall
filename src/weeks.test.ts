import { describe, expect, it } from 'vitest'
import type { Kept } from './find'
import type { Task } from './kinds/task'
import { dayOf, daysWords, dayWords, inBacklog, inWeek, weekdayWords, weeksAround, weekWords, type Week } from './weeks'

const dateCreated = '2026-12-01T09:00:00Z'
const week = (key: string, starts: string, ends: string): Week => ({ key, data: { name: key, starts, ends, dateCreated } })
const [BEFORE, NOW, NEXT] = [week('w53', '2026-12-28', '2027-01-03'), week('w1', '2027-01-04', '2027-01-10'), week('w2', '2027-01-11', '2027-01-17')]
const task = (data: Partial<Task>): Kept<Task> => ({ key: 'task', data: { name: 'Task', status: 'Open', from: 'you', dateCreated, ...data } })

describe('the words for days and weeks', () => {
  it('writes a day short, long and with its weekday', () => {
    expect([dayWords('2027-01-25'), dayWords('2027-01-25T00:00:00Z', true), weekdayWords('2027-01-08')]).toEqual(['25 Jan', '25 January', 'Friday 8 January'])
  })
  it('leaves what is no day as it is written', () => expect([dayWords('soon'), weekdayWords('soon')]).toEqual(['soon', 'soon']))
  it('names the month once when both days are in it', () => {
    expect([daysWords('2027-01-04', '2027-01-10'), daysWords('2026-12-28', '2027-01-03'), daysWords(undefined, '2027-01-03'), daysWords('2027-01-03', '2027-01-03')])
      .toEqual(['4 to 10 Jan', '28 Dec to 3 Jan', '3 Jan', '3 Jan'])
  })
  it('adds the year only to a week that is far away', () => {
    const now = new Date('2027-01-07T10:00:00Z')
    expect(weekWords(NEXT, false, now)).toBe('11 to 17 Jan')
    expect(weekWords(week('old', '2025-01-06', '2025-01-12'), true, now)).toBe('6 to 12 January 2025')
  })
  it('takes the day of the person, not the one of Greenwich', () => expect(dayOf(new Date(2027, 0, 3, 23, 59))).toBe('2027-01-03'))
})

describe('the weeks around today', () => {
  it('finds the one that runs on its first and last day, and what comes after it', () => {
    for (const day of ['2027-01-04', '2027-01-10']) {
      const { now, next } = weeksAround([NEXT, BEFORE, NOW], day)
      expect([now?.key, next.map(({ key }) => key)], day).toEqual(['w1', ['w2']])
    }
  })
  it('has none when nobody made it', () => expect(weeksAround([BEFORE], '2027-01-07').now).toBeUndefined())
})

describe('what a week shows', () => {
  const around = { now: 'w1', weeks: new Map([BEFORE, NOW, NEXT].map((one) => [one.key, one])), waits: new Set<string>() }
  const inNow = (data: Partial<Task>, waits = around.waits) => inWeek(task(data), NOW, { ...around, waits })
  it('has its own tasks, and what is left of the weeks before it', () => {
    expect([inNow({ cycle: 'w1' }), inNow({ cycle: 'w53' }), inNow({ cycle: 'w2' }), inNow({ cycle: 'w53', status: 'Done' })]).toEqual([true, true, false, false])
  })
  it('has what goes on without a week', () => {
    expect([inNow({ status: 'Claimed' }), inNow({ due: '2027-01-10T00:00:00Z' }), inNow({}, new Set(['task'])), inNow({ status: 'Done', dateModified: '2027-01-05T09:00:00Z' })]).toEqual([true, true, true, true])
    expect([inNow({}), inNow({ due: '2027-01-11T00:00:00Z' }), inNow({ status: 'Done' })]).toEqual([false, false, false])
  })
  it('takes a week it does not know for no week, so the task stays in sight', () => expect(inNow({ status: 'Claimed', cycle: 'gone' })).toBe(true))
  it('leaves another week with its own tasks only', () => expect(inWeek(task({ status: 'Claimed' }), NEXT, around)).toBe(false))
  it('knows an idea for later and work on hold from work that is taken', () => {
    const of = (data: Partial<Task>) => inBacklog(task(data).data)
    expect([of({ readiness: 'Backlog' }), of({ onHold: true }), of({}), of({ status: 'Claimed', onHold: true })]).toEqual([true, true, false, false])
  })
})
