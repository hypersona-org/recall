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

export function passesFilters(task: Task, status: string, filters: Filters): boolean {
  const values: Record<Facet, (string | undefined)[]> = {
    status: [status], priority: [task.priority], label: task.labels ?? [], cycle: [task.cycle], project: [task.project], who: [whoHas(task)],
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
const has = (text: string | undefined, search: string) => text !== undefined && new RegExp(escaped(search), 'iu').test(text)

/**
 * What a search finds: the tasks whose name, number or name elsewhere holds the words, and those with a comment that
 * does. A comment is named under its task, the newest one when several match.
 */
export function search(tasks: Kept<Task>[], comments: Kept<Update>[], words: string, prefix?: string): Map<string, Kept<Update> | undefined> {
  const wanted = words.trim()
  if (!wanted) return new Map(tasks.map((task) => [task.key, undefined]))
  const said = new Map<string, Kept<Update>>()
  if (wanted.length >= COMMENT_LETTERS) {
    for (const comment of comments) {
      const { task, text, dateCreated } = comment.data
      if (!task || !has(text, wanted)) continue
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
/** The part of a comment around what was found, on one line and without Markdown marks. */
export function snippet(text: string, words: string): string {
  const plain = text.replace(/\*\*|`|^#+ |^[-*] /gm, '').replace(/\s+/g, ' ').trim()
  const at = plain.search(new RegExp(escaped(words.trim()), 'iu'))
  const start = at > BEFORE ? plain.indexOf(' ', at - BEFORE) + 1 : 0
  const from = start > at ? at : start
  const cut = plain.slice(from, from + LONGEST)
  return `${from > 0 ? '…' : ''}${cut}${from + LONGEST < plain.length ? '…' : ''}`
}

/** The order within one status: the most urgent first, then what changed last. */
export function byPriority(a: Kept<Task>, b: Kept<Task>): number {
  const rank = (task: Task) => (task.priority ? PRIORITIES.indexOf(task.priority) : PRIORITIES.length)
  return rank(a.data) - rank(b.data) || changed(b.data).localeCompare(changed(a.data))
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
