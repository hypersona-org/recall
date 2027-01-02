// Everything that waits for the person, in one shape: questions to answer and results to review. For you lists them, in
// the order and the groups the person picked, and Today shows the first. No browser or SDK here.
import { PRIORITIES, type Kept } from './find'
import type { Ask, AskAnswerKind, AskPriority } from './kinds/ask'
import type { Line } from './kinds/line'
import type { Project } from './kinds/project'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'
import { behind, splitQuestion } from './questions'
import { NEVER } from './weeks'

export interface Item {
  /** The ask, or the task whose result waits. */
  key: string
  kind: 'question' | 'result'
  title: string
  from: string
  at: string
  /** The task it is about. */
  task?: string
  /** The open tasks that wait for it: for a question also the task it is about. */
  holds: Kept<Task>[]
  /** What a question says of itself: its number, how much it matters, the last day an answer helps and what to do. */
  number?: number
  priority?: AskPriority
  neededBy?: string
  answerKind?: AskAnswerKind
  /** How the checks of a result stand, in words. */
  checks?: string
}

/** The day in a date as an agent wrote it. A date may also carry a time zone, or a year of five digits, which is no day to plan by. */
export function dayIn(date: string | undefined): string | undefined {
  const day = /^\d{4}-\d{2}-\d{2}(?!\d)/.exec(date ?? '')?.[0]
  return day && !Number.isNaN(Date.parse(day)) ? day : undefined
}
/** What an ask says of itself, as far as this version of Recall knows it: a later board can have more kinds and priorities. */
export const answerKindOf = ({ answerKind }: Ask) => (answerKind && Object.hasOwn(KINDS, answerKind) ? answerKind : undefined)
export const priorityOf = ({ priority }: Ask) => (priority && PRIORITIES.includes(priority) ? priority : undefined)

/** The questions that needed no answer any more, closed after `since`, the last one first. A time that has yet to come counts
 * as now, so that no question leaves the list without a trace. */
export const closedSince = (asks: Kept<Ask>[], answered: Set<string>, since: Date): Kept<Ask>[] => asks
  .filter(({ key, data }) => data.closed && new Date(data.closed) > since && !answered.has(key))
  .sort((a, b) => Date.parse(b.data.closed!) - Date.parse(a.data.closed!))

/** Work that others wait for comes first; each part keeps its order. */
const holdingFirst = (items: Item[]) => [...items.filter((one) => one.holds.length), ...items.filter((one) => !one.holds.length)]

export function questionItems(asks: Kept<Ask>[], tasks: Kept<Task>[]): Item[] {
  const waits = behind(tasks)
  const open = new Map(tasks.filter(({ data }) => data.status !== 'Done' && data.status !== 'Dropped').map((task) => [task.key, task]))
  const named = new Map<string, Kept<Task>[]>()
  for (const task of open.values()) for (const ask of task.data.waitsForAnswers ?? []) named.set(ask, [...(named.get(ask) ?? []), task])
  const items = asks.map(({ key, data }): Item => {
    const about = open.get(data.task ?? '')
    return {
      key, kind: 'question', title: splitQuestion(data.question).title, from: data.from, at: data.dateCreated, task: data.task,
      holds: [...new Set([...(about ? [about] : []), ...(named.get(key) ?? []), ...(waits.get(data.task ?? '') ?? [])])],
      number: data.number, priority: priorityOf(data), neededBy: dayIn(data.neededBy), answerKind: answerKindOf(data),
    }
  })
  return items.sort(ORDERS.needed)
}

/** The orders the person can pick. Each settles what is equal with the one before it, so the list never jumps. */
export type Order = 'needed' | 'priority' | 'waits' | 'newest'
const rank = (item: Item) => (item.priority ? PRIORITIES.indexOf(item.priority) : PRIORITIES.length)
const newest = (a: Item, b: Item) => b.at.localeCompare(a.at)
const needed = (a: Item, b: Item) => (a.neededBy ?? NEVER).localeCompare(b.neededBy ?? NEVER) || b.holds.length - a.holds.length || rank(a) - rank(b) || newest(a, b)
export const ORDERS: Record<Order, (a: Item, b: Item) => number> = {
  needed, newest,
  priority: (a, b) => rank(a) - rank(b) || needed(a, b),
  waits: (a, b) => b.holds.length - a.holds.length || needed(a, b),
}

export type Group = 'date' | 'project' | 'kind'
/** A part of the list under a name. A folded one shows its name and how many it holds. */
export interface Shelf { name: string, items: Item[], folded?: boolean }
export const KINDS: Record<AskAnswerKind, { name: string, icon: 'decide' | 'eye' | 'go' | 'key', tone: 'violet' | 'sky' | 'green' | 'amber' }> = {
  Decide: { name: 'Decide', icon: 'decide', tone: 'violet' },
  Look: { name: 'Look', icon: 'eye', tone: 'sky' },
  MergeOrRelease: { name: 'Merge or release', icon: 'go', tone: 'green' },
  OnlyYou: { name: 'Only you can do this', icon: 'key', tone: 'amber' },
}

const dayOf = (at: Date) => [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
const plus = (now: Date, days: number) => dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days))
/** The day of the week, with Monday as the first. */
const weekday = (now: Date) => (now.getDay() + 6) % 7
/** From Thursday on, what is needed by Monday is the first to look at: a weekend comes in between. */
const beforeWeekend = (now: Date) => weekday(now) >= 3
/** Whether there is hardly any time left: today or tomorrow, or by Monday when the weekend comes first. */
export const pressing = (day: string, now: Date) => day <= plus(now, beforeWeekend(now) ? 7 - weekday(now) : 1)

/** The first step of a project that takes several days, such as a launch week, that starts after a day. */
function nextStretch(projects: Kept<Project>[], after: string) {
  return projects.flatMap(({ data }) => data.milestones ?? []).flatMap((one) => { const starts = dayIn(one.starts); return !one.reached && starts && starts > after ? [{ name: one.name, starts }] : [] })
    .sort((a, b) => a.starts.localeCompare(b.starts))[0]
}
function byDate(items: Item[], projects: Kept<Project>[], now: Date): Shelf[] {
  const sunday = plus(now, 6 - weekday(now))
  const nextSunday = plus(now, 13 - weekday(now))
  const stretch = nextStretch(projects, nextSunday)
  const until: [string, string][] = [
    ['Late', plus(now, -1)],
    beforeWeekend(now) ? ['By Monday', plus(now, 7 - weekday(now))] : ['This week', sunday],
    ['Next week', nextSunday],
    ...(stretch ? [[`Before ${stretch.name}`, plus(new Date(`${stretch.starts}T12:00`), -1)] as [string, string]] : []),
    ['Later', NEVER],
  ]
  const shelves = until.map(([name]): Shelf => ({ name, items: [] }))
  for (const item of items) if (item.neededBy) shelves[until.findIndex(([, last]) => item.neededBy! <= last)]!.items.push(item)
  return [...shelves, { name: 'No date', items: items.filter((one) => !one.neededBy), folded: items.some((one) => one.neededBy) }]
}
function byName(items: Item[], nameOf: (item: Item) => string | undefined, none: string): Shelf[] {
  const shelves = new Map<string | undefined, Item[]>()
  for (const item of items) shelves.set(nameOf(item), [...(shelves.get(nameOf(item)) ?? []), item])
  const last = shelves.get(undefined)
  shelves.delete(undefined)
  return [...[...shelves].map(([name, some]) => ({ name: name!, items: some })), ...(last ? [{ name: none, items: last }] : [])]
}

export interface Sorting { order: Order, group: Group }
/** The questions as the list shows them. What the person set aside stands at the end, whatever the order. */
export function shelvesOf(items: Item[], { order, group }: Sorting, aside: Set<string>, { projects, tasks }: { projects: Kept<Project>[], tasks: Kept<Task>[] }, now = new Date()): Shelf[] {
  const sorted = [...items].sort(ORDERS[order])
  const here = sorted.filter((one) => !aside.has(one.key))
  const projectOf = (item: Item) => projects.find(({ key }) => key === tasks.find((task) => task.key === item.task)?.data.project)?.data.name
  const shelves = (group === 'date' ? byDate(here, projects, now)
    : group === 'project' ? byName(here, projectOf, 'No project')
      : byName(here, (item) => item.answerKind && KINDS[item.answerKind].name, 'Any answer')).filter((shelf) => shelf.items.length)
  // One group without a name of use is just the list.
  if (shelves.length === 1 && ['No date', 'No project', 'Any answer'].includes(shelves[0]!.name)) shelves[0]!.name = ''
  return [...shelves, { name: 'Set aside until tomorrow', items: sorted.filter((one) => aside.has(one.key)), folded: true }].filter((shelf) => shelf.items.length)
}

export interface Check { text: string, passed: boolean }
/** The checks of a line as the agent reports them, first the ones it does not say it did. */
export function checksOf(line: Kept<Line> | undefined, run: Kept<Run> | undefined): Check[] {
  const passed = new Set(run?.data.checksPassed ?? [])
  const checks = (line?.data.checks ?? []).map((text) => ({ text, passed: passed.has(text) }))
  return [...checks.filter((one) => !one.passed), ...checks.filter((one) => one.passed)]
}
export function checksInWords(checks: Check[]): string | undefined {
  if (!checks.length) return undefined
  const passed = checks.filter((one) => one.passed).length
  if (passed < checks.length) return `${passed} of ${checks.length} checks pass`
  return checks.length === 1 ? 'the check passes' : `all ${checks.length} checks pass`
}

/** A task's runs, the oldest first. */
export const runsOn = (task: string, runs: Kept<Run>[]) => runs.filter((run) => run.data.task === task).sort((a, b) => a.data.started.localeCompare(b.data.started))
/** Who made the result that waits on a task, and when. An agent can hand a task over without a run. */
export function madeBy(task: Kept<Task>, run: Kept<Run> | undefined): { from: string, at: string } {
  return { from: run?.data.agent ?? task.data.claimedBy ?? task.data.for ?? 'An agent', at: run?.data.ended ?? run?.data.started ?? task.data.dateModified ?? task.data.dateCreated }
}

/** The results that wait for a review, the newest first after those that hold up other work. */
export function resultItems(results: Kept<Task>[], tasks: Kept<Task>[], runs: Kept<Run>[], lines: Kept<Line>[]): Item[] {
  const waits = behind(tasks)
  return holdingFirst(results.map((task): Item => {
    const run = runsOn(task.key, runs).at(-1)
    const line = lines.find((one) => one.key === task.data.line)
    return { key: task.key, kind: 'result', title: task.data.name, ...madeBy(task, run), task: task.key, holds: waits.get(task.key) ?? [], checks: checksInWords(checksOf(line, run)) }
  }).sort((a, b) => b.at.localeCompare(a.at)))
}

/** Questions and results together, for Today: what is needed by a day, then what others wait for. */
export const everyItem = (questions: Item[], results: Item[]) => [
  ...questions.filter((one) => one.neededBy), ...holdingFirst([...questions.filter((one) => !one.neededBy), ...results]),
]

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']
/** A small number as the first word of a sentence. */
export const inNumber = (n: number) => NUMBERS[n] ?? String(n)
/** What waits, in a sentence or two under the date. */
export function waitingInWords(items: Item[]): string {
  if (!items.length) return 'Nothing waits for you.'
  const holding = items.filter((one) => one.holds.length).length
  const all = `${inNumber(items.length)} ${items.length === 1 ? 'thing waits' : 'things wait'} for you.`
  if (!holding) return all
  if (items.length === 1) return `${all} It holds up work.`
  return `${all} ${holding === items.length ? 'They all hold' : `${inNumber(holding)} of them ${holding === 1 ? 'holds' : 'hold'}`} up work.`
}
const SHORT = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const LONG = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
/** A day as it stands beside a question: `Today`, `Tomorrow` or `Mon 4 Jan`. */
export function shortDay(day: string, now = new Date()): string {
  if (day === dayOf(now)) return 'Today'
  return day === plus(now, 1) ? 'Tomorrow' : SHORT.format(new Date(day)).replace(',', '')
}
/** The same in a line: `by today`, `by Mon 4 Jan` or `late`. */
export function byDay(day: string, now = new Date()): string {
  if (day < dayOf(now)) return 'late'
  return `by ${day <= plus(now, 1) ? shortDay(day, now).toLowerCase() : shortDay(day, now)}`
}
/** A question with the day it is needed by, as one sentence, or two when the question has its question mark. */
export const askedBy = (title: string, by: string) => (/[?!]$/.test(title) ? `${title} ${by[0]!.toUpperCase()}${by.slice(1)}` : `${title.replace(/[.]$/, '')}, ${by[0]!.toLowerCase()}${by.slice(1)}`)
/** The same in full, over the question. */
export function untilDay(day: string, now = new Date()): string {
  const name = LONG.format(new Date(day)).replace(',', '')
  if (day < dayOf(now)) return `Late, was needed by ${name}`
  return day === dayOf(now) ? 'By today' : `By ${name}`
}
/** How many tasks wait, as it stands under a name. */
export const holdsInWords = (holds: unknown[]) => (holds.length ? `${holds.length} task${holds.length === 1 ? ' waits' : 's wait'}` : '')

const TRIES = ['', '', 'second try', 'third try', 'fourth try', 'fifth try']
export const tryInWords = (runs: number) => TRIES[runs] ?? `try ${runs}`
