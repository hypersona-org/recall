// Weeks on the board: which one runs, how it is called and which tasks belong to it. A week is a Cycle, which only says
// when; what a task is for is its project. No browser or SDK here.
import { cyclesAround, type Kept } from './find'
import type { Cycle } from './kinds/cycle'
import type { Task } from './kinds/task'

export type Week = Kept<Cycle>

/** Sorts after every day there is: what has no date stands last. */
export const NEVER = '9999-99'
export const dayOf = (at: Date) => [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
const SHORT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const LONG = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' })
/** A day as `25 Jan`, or `25 January`. Anything that is no day stays as it is written. */
export const dayWords = (day: string, long = false) => { const at = new Date(day.slice(0, 10)); return Number.isNaN(+at) ? day : (long ? LONG : SHORT).format(at) }
export const weekdayWords = (day: string) => { const at = new Date(day.slice(0, 10)); return Number.isNaN(+at) ? day : `${WEEKDAY.format(at)} ${LONG.format(at)}` }
/** Two days as `28 Dec to 3 Jan`, or `4 to 10 Jan` within a month. */
export function daysWords(from: string | undefined, to: string, long = false): string {
  if (!from || from === to) return dayWords(to, long)
  return `${from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8, 10)) : dayWords(from, long)} to ${dayWords(to, long)}`
}
const FAR = 300 * 86_400_000
/** What a week is called: its days, and the year when that is far away. */
export function weekWords({ data }: Week, long = false, now = new Date()): string {
  const words = daysWords(data.starts, data.ends, long)
  return Math.abs(Date.parse(data.ends) - +now) > FAR ? `${words} ${data.ends.slice(0, 4)}` : words
}

/** The week a day is in, the one before it and the ones after it, as far as somebody made them. */
export function weeksAround(cycles: Week[], today: string): { now?: Week, near: Week[], next: Week[] } {
  const { all, near } = cyclesAround(cycles, today)
  return { near, now: all.find(({ data }) => data.starts <= today && today <= data.ends), next: all.filter(({ data }) => data.starts > today) }
}

/** An idea for later, or work that is set aside: nobody picks it up. */
export const inBacklog = (task: Task) => task.status === 'Open' && (task.readiness === 'Backlog' || !!task.onHold)

/**
 * Whether a task shows in a week. The week that runs also has what is left of the weeks before it, and what is going on
 * without a week: work in somebody's hands, what is due and what waits for the person.
 */
export function inWeek({ key, data }: Kept<Task>, week: Week, { now, weeks, waits }: { now?: string, weeks: Map<string, Week>, waits: Set<string> }): boolean {
  if (data.cycle === week.key) return true
  if (week.key !== now) return false
  if (data.status === 'Done') return !weeks.has(data.cycle ?? '') && (data.dateModified ?? data.dateCreated).slice(0, 10) >= week.data.starts
  const planned = weeks.get(data.cycle ?? '')
  if (planned) return planned.data.ends < week.data.starts
  return data.status !== 'Open' || waits.has(key) || (!!data.due && data.due.slice(0, 10) <= week.data.ends)
}
