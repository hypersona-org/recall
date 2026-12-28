// The day on Today: the planner with its hours, what is due without a time, and what the agents did since yesterday
// evening. No browser or SDK here.
import { plain, type Kept } from './find'
import type { Event } from './kinds/event'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'
import type { Update } from './kinds/update'

const onDay = (at: Date, now: Date) => at.toDateString() === now.toDateString()
/** A due date without a time is kept as midnight in UTC, whatever the time zone of the person. */
const isDay = (due: string) => /T00:00(:00(\.0+)?)?(Z|[+-]00:00)$/.test(due)
const dayOf = (at: Date) => [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
export const dueToday = (due: string | undefined, now: Date) => !!due && (isDay(due) ? due.slice(0, 10) === dayOf(now) : onDay(new Date(due), now))

/** The whole days an event lasts, or nothing for one with an hour. Calendars write such a day as midnight in UTC, which
 * is that day for everyone, or as midnight on the clock of the person. */
function wholeDays({ start, end }: Event): ((now: Date) => boolean) | undefined {
  const midnight = (iso: string) => { const at = new Date(iso); return at.getHours() + at.getMinutes() === 0 }
  if (isDay(start) && (!end || isDay(end))) {
    const from = start.slice(0, 10)
    return (now) => dayOf(now) === from || (!!end && dayOf(now) > from && dayOf(now) < end.slice(0, 10))
  }
  if (!midnight(start) || (end && !midnight(end))) return undefined
  return (now) => onDay(new Date(start), now) || (!!end && new Date(start) <= now && now < new Date(end))
}
/** The events that last all of today. They have no place among the hours. */
export const allDay = (events: Kept<Event>[], now: Date): Kept<Event>[] => events
  .filter(({ data }) => wholeDays(data)?.(now)).sort((a, b) => Date.parse(a.data.start) - Date.parse(b.data.start))

/** Whether the person can tick a task off here: it is nobody's or theirs, and does not wait for their answer or review. */
export const canTick = ({ status, claimedBy }: Task, asks: boolean) => !asks && status !== 'Review' && (!claimedBy || claimedBy === 'you')
/** Why a task that is due has no box to tick. */
export function untickable({ status, claimedBy }: Task, asks: boolean): string {
  if (status === 'Done') return claimedBy ? `Done by ${claimedBy}` : 'Done'
  if (asks) return 'Waits for your answer'
  if (status === 'Review') return 'Waits for your review'
  return status === 'Claimed' ? `${claimedBy} works on it` : `For ${claimedBy}`
}

export interface Planned { key: string, kind: 'event' | 'task', title: string, line?: string, at: string, end?: string }
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })

/** What has a time today: the events of the calendar and the tasks due at an hour. */
export function plannedToday(events: Kept<Event>[], tasks: Kept<Task>[], now: Date): Planned[] {
  return [
    ...events.filter(({ data }) => !wholeDays(data) && onDay(new Date(data.start), now)).map(({ key, data }): Planned => ({
      key, kind: 'event', title: data.summary, at: data.start, end: data.end,
      line: [data.end ? `${TIME.format(new Date(data.start))} to ${TIME.format(new Date(data.end))}` : TIME.format(new Date(data.start)), data.location].filter(Boolean).join(' · '),
    })),
    ...tasks.filter(({ data }) => data.due && !isDay(data.due) && dueToday(data.due, now) && data.status !== 'Done' && data.status !== 'Dropped')
      .map(({ key, data }): Planned => ({ key, kind: 'task', title: data.name, at: data.due!, line: 'Due today' })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
}
/** The tasks due today at no hour in particular, the finished ones last. */
export const dueAllDay = <T extends Kept<Task>>(tasks: T[], now: Date): T[] => tasks
  .filter(({ data }) => data.due && isDay(data.due) && dueToday(data.due, now) && data.status !== 'Dropped')
  .sort((a, b) => Number(a.data.status === 'Done') - Number(b.data.status === 'Done'))

/** How high an hour is drawn. */
export const HOUR = 76
/** The least that a title with its line needs. */
const LOW = 50
/** The hours the planner shows at least. */
const SPAN = 9
export interface Placed { item: Planned, top: number, height: number, lane: number, lanes: number }
export interface Planner { hours: number[], now: number, height: number, placed: Placed[] }

const minuteOf = (at: Date) => at.getHours() * 60 + at.getMinutes()
/** An end on another day is the end of this one. */
const endOf = (item: Planned) => (!item.end ? minuteOf(new Date(item.at)) + 30 : onDay(new Date(item.end), new Date(item.at)) ? minuteOf(new Date(item.end)) : 24 * 60)

/** A box at its minute, as high as it lasts. Boxes that would overlap share the width in lanes. */
export function planner(items: Planned[], now: Date): Planner {
  const start = Math.floor(Math.min(...items.map((one) => minuteOf(new Date(one.at))), minuteOf(now)) / 60)
  const to = Math.min(24, Math.max(start + SPAN, Math.ceil(Math.max(...items.map(endOf), minuteOf(now) + 30) / 60)))
  // Late in the day the hours reach back, as the day ends at midnight.
  const from = Math.min(start, to - SPAN)
  const y = (minute: number) => ((minute - from * 60) / 60) * HOUR
  const placed = items.map((item): Placed => {
    const top = y(minuteOf(new Date(item.at)))
    return { item, top, height: Math.max(LOW, y(endOf(item)) - top), lane: 0, lanes: 1 }
  }).sort((a, b) => a.top - b.top)
  let group: Placed[] = []
  let bottom = -1
  const close = () => { const lanes = Math.max(...group.map((one) => one.lane)) + 1; group.forEach((one) => { one.lanes = lanes }); group = [] }
  for (const box of placed) {
    if (group.length && box.top >= bottom) close()
    const taken = group.filter((one) => one.top + one.height > box.top).map((one) => one.lane)
    while (taken.includes(box.lane)) box.lane++
    group.push(box)
    bottom = Math.max(bottom, box.top + box.height)
  }
  if (group.length) close()
  return { hours: Array.from({ length: to - from }, (_, i) => from + i), now: y(minuteOf(now)), height: (to - from) * HOUR, placed }
}

export interface Did { key: string, who: string, at: string, text: string, task?: string }
export interface Work { updates: Kept<Update>[], tasks: Kept<Task>[], runs: Kept<Run>[], memories: Kept<{ body: string, writer?: string, learned?: string }>[] }

/** Six o'clock yesterday evening, when most people last looked. */
export function yesterdayEvening(now: Date): Date {
  const at = new Date(now)
  at.setDate(at.getDate() - 1)
  at.setHours(18, 0, 0, 0)
  return at
}

const COUNTED = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
/** What the agents said and did after a moment, the newest first. What one agent finished is one line. */
export function didSince(since: Date, { updates, tasks, runs, memories }: Work): Did[] {
  const after = (iso: string | undefined): iso is string => !!iso && new Date(iso) > since
  const nameOf = (key: string) => tasks.find((task) => task.key === key)?.data.name ?? 'a task'
  const finished = new Map<string, Kept<Task>[]>()
  for (const task of tasks) {
    const { status, claimedBy, dateModified } = task.data
    if (status === 'Done' && claimedBy && claimedBy !== 'you' && after(dateModified)) finished.set(claimedBy, [...(finished.get(claimedBy) ?? []), task])
  }
  return [
    ...updates.filter(({ data }) => data.from !== 'you' && after(data.dateCreated)).map(({ key, data }): Did => ({ key, who: data.from, at: data.dateCreated, text: plain(data.text), task: data.task })),
    ...runs.filter(({ data }) => data.outcome === 'Delivered' && after(data.ended) && tasks.some((task) => task.key === data.task && task.data.status === 'Review'))
      .map(({ key, data }): Did => ({ key, who: data.agent, at: data.ended!, text: `Sent you “${nameOf(data.task)}” to review.`, task: data.task })),
    ...memories.filter(({ data }) => data.writer && data.writer !== 'you' && after(data.learned)).map(({ key, data }): Did => ({ key, who: data.writer!, at: data.learned!, text: `Remembered: ${plain(data.body)}` })),
    ...[...finished].map(([who, done]): Did => {
      const newest = [...done].sort((a, b) => b.data.dateModified!.localeCompare(a.data.dateModified!))
      const names = newest.map((task) => task.data.name)
      return {
        key: `finished ${who}`, who, at: newest[0]!.data.dateModified!, task: names.length === 1 ? newest[0]!.key : undefined,
        text: names.length === 1 ? `Finished “${names[0]}”.` : `Finished ${COUNTED[names.length] ?? names.length} tasks: ${names.join(', ')}.`,
      }
    }),
  ].sort((a, b) => b.at.localeCompare(a.at))
}
