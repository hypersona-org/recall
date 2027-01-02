// Finding tasks: the search, the filters and the order of the task list. No browser or SDK here, so the screens and the
// tests share it.
import type { Cycle } from './kinds/cycle'
import type { Task, TaskPriority } from './kinds/task'
import type { Update } from './kinds/update'

/** A row as the sync keeps it, as far as finding needs it. */
export interface Kept<T> { key: string, data: T }

/** The most urgent first, which is also the order agents take tasks in (README). */
export const PRIORITIES: TaskPriority[] = ['Urgent', 'High', 'Medium', 'Low']

export const FACETS = ['status', 'priority', 'label', 'cycle', 'project', 'who'] as const
export type Facet = typeof FACETS[number]
/** What the person picked. A task passes a facet when it has one of the picked values, or when none is picked. */
export type Filters = Record<Facet, string[]>

export const noFilters = (): Filters => ({ status: [], priority: [], label: [], cycle: [], project: [], who: [] })
export const picked = (filters: Filters) => FACETS.reduce((count, facet) => count + filters[facet].length, 0)

/** Who has a task, or who it is meant for. Undefined when anyone may take it. */
export const whoHas = (task: Task) => task.claimedBy ?? task.for

/** `status` is every status a task answers to: one that asks the person something is also still to do or in hand. */
export function passesFilters(task: Task, status: string | string[], filters: Filters): boolean {
  const values: Record<Facet, (string | undefined)[]> = {
    status: [status].flat(), priority: [task.priority], label: task.labels ?? [], cycle: [task.cycle], project: [task.project], who: [whoHas(task)],
  }
  return FACETS.every((facet) => !filters[facet].length || values[facet].some((value) => value !== undefined && filters[facet].includes(value)))
}

/** A task's number as people say it: HYP-12, or #12 on a board without a prefix. */
export function taskNumber(number: number | undefined, prefix: string | undefined): string {
  if (number === undefined) return ''
  return prefix ? `${prefix}-${number}` : `#${number}`
}

/** Comments are searched from this many letters on, or nearly every task would match. */
const COMMENT_LETTERS = 3

/** Text cut at each place where the search was found. The found pieces are the ones at odd positions. */
export function pieces(text: string, search: string): string[] {
  return search ? text.split(new RegExp(`(${escaped(search)})`, 'giu')) : [text]
}
const escaped = (search: string) => search.replace(/[\\^$.*+?()[\]{}|/-]/g, (sign) => (sign === '-' ? '\\x2d' : `\\${sign}`))
/** Whether a text holds the words, whatever their capitals. */
export const has = (text: string | undefined, search: string) => text !== undefined && new RegExp(escaped(search), 'iu').test(text)

/** A comment's text on one line and without Markdown marks: the search looks in what the list shows. */
export const plain = (text: string) => text.replace(/\*\*|`|^#+ |^[-*] /gm, '').replace(/\s+/g, ' ').trim()
/** The texts of a board's comments, kept so a next letter does not read them all again. */
const plains = new WeakMap<Update, string>()
function plainOf(comment: Update): string {
  const known = plains.get(comment) ?? plain(comment.text)
  plains.set(comment, known)
  return known
}

/**
 * What a search finds: the tasks whose name, number or name elsewhere holds the words, and those with a comment that
 * does. A comment is named under its task, the newest one when several match.
 */
export function search(tasks: Kept<Task>[], comments: Kept<Update>[], words: string, prefix?: string): Map<string, Kept<Update> | undefined> {
  const wanted = words.trim()
  if (!wanted) return new Map(tasks.map((task) => [task.key, undefined]))
  const said = new Map<string, Kept<Update>>()
  const inComments = plain(wanted)
  if (inComments.length >= COMMENT_LETTERS) {
    const holds = new RegExp(escaped(inComments), 'iu')
    for (const comment of comments) {
      const { task, dateCreated } = comment.data
      if (!task || !holds.test(plainOf(comment.data))) continue
      const known = said.get(task)
      if (!known || known.data.dateCreated < dateCreated) said.set(task, comment)
    }
  }
  const found = new Map<string, Kept<Update> | undefined>()
  for (const { key, data } of tasks) {
    if (said.has(key) || has(data.name, wanted) || has(taskNumber(data.number, prefix), wanted) || has(data.externalId, wanted)) found.set(key, said.get(key))
  }
  return found
}

const BEFORE = 34
const LONGEST = 110
/** The part of a comment around what was found. It starts at a whole word, unless a long address leaves none. */
export function snippet(text: string, words: string): string {
  const line = plain(text)
  const at = Math.max(0, line.search(new RegExp(escaped(plain(words)), 'iu')))
  const earliest = Math.max(0, at - BEFORE)
  const space = line.slice(earliest, at).indexOf(' ')
  const from = earliest && space >= 0 ? earliest + space + 1 : earliest
  return `${from > 0 ? '…' : ''}${line.slice(from, from + LONGEST)}${from + LONGEST < line.length ? '…' : ''}`
}

/** The order within one status: the most urgent first, then what changed last. */
export function byPriority(a: Kept<Task>, b: Kept<Task>): number {
  const rank = (task: Task) => (task.priority ? PRIORITIES.indexOf(task.priority) : PRIORITIES.length)
  return rank(a.data) - rank(b.data) || changed(b.data).localeCompare(changed(a.data))
}
/** Whether an open task can't be taken yet: an idea for later, or one that waits for something or for another task. */
export const notReady = (task: Task, unfinished: Set<string>) => task.readiness === 'Backlog' || task.readiness === 'Waiting' || !!task.blockedBy?.some((key) => unfinished.has(key))
/** How many comments each task has. */
export function commentCounts(comments: Kept<Update>[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const { data: { task } } of comments) if (task) counts.set(task, (counts.get(task) ?? 0) + 1)
  return counts
}
export const changed = (task: Task) => task.dateModified ?? task.dateCreated

const NEAR = 2
/** Cycles by their start, and the ones around `today` (YYYY-MM-DD): the filter shows those first. */
export function cyclesAround(cycles: Kept<Cycle>[], today: string): { all: Kept<Cycle>[], near: Kept<Cycle>[] } {
  const all = [...cycles].sort((a, b) => a.data.starts.localeCompare(b.data.starts))
  const next = all.findIndex((cycle) => cycle.data.ends >= today)
  const now = next === -1 ? all.length - 1 : next
  return { all, near: all.slice(Math.max(0, now - NEAR), now + NEAR + 1) }
}
