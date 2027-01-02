// Changing several tasks at once, and taking it back. No browser or SDK here, so the screens and the tests share it.
import type { Kept } from './find'
import type { Task, TaskPriority } from './kinds/task'
import { canMoveTo, moved, type MoveTo } from './moves'

/** What the person picked for all selected tasks. `name` is how the screens call the picked thing. */
export type Change =
  | { what: 'status', to: MoveTo, name: string }
  | { what: 'priority', to: TaskPriority }
  | { what: 'label' | 'cycle' | 'project', to: string, name: string }
  /** Plans tasks of the backlog for a week. */
  | { what: 'week', to: string, name: string }
  /** Without `to`, any agent may take the tasks. */
  | { what: 'give', to?: string }

type Patch = Partial<Task>
/** One task's change, with what stood there before, so it can be taken back. */
export interface Step { key: string, patch: Patch, before: Patch }

/** What one task needs for a change. `waits` when it cannot change like this, and nothing when it is like this already. */
function patchFor(task: Task, column: string, change: Change, now: Date): Patch | 'waits' | undefined {
  const dateModified = now.toISOString()
  switch (change.what) {
    case 'week':
      // A task that is planned is no idea for later any more.
      return { cycle: change.to, dateModified, ...(task.readiness === 'Backlog' ? { readiness: undefined } : {}) }
    case 'status':
      if (column === change.to) return undefined
      // An ask or a result waits for its own answer, as in the open card.
      return canMoveTo(column) ? moved(change.to, now, task) : 'waits'
    case 'label':
      return task.labels?.includes(change.to) ? undefined : { labels: [...(task.labels ?? []), change.to], dateModified }
    case 'give':
      if (!canMoveTo(column) || column === 'Done') return 'waits'
      if (column === 'Working' ? !!change.to && task.claimedBy === change.to : task.for === change.to) return undefined
      // Whoever works on it now lets go, and the agent it is for claims it next.
      return { status: 'Open', for: change.to, claimedBy: undefined, dateModified }
    default:
      return task[change.what] === change.to ? undefined : { [change.what]: change.to, dateModified }
  }
}

/** The changes to make, and how many tasks stay as they are because they wait for an answer, a review, or are done. */
export function plan(tasks: Kept<Task>[], columnOf: (task: Kept<Task>) => string, change: Change, now = new Date()): { steps: Step[], waiting: number } {
  const steps: Step[] = []
  let waiting = 0
  for (const task of tasks) {
    const patch = patchFor(task.data, columnOf(task), change, now)
    if (patch === 'waits') waiting++
    else if (patch) steps.push({ key: task.key, patch, before: only(task.data, patch) })
  }
  return { steps, waiting }
}
const only = (task: Task, patch: Patch): Patch => Object.fromEntries((Object.keys(patch) as (keyof Task)[]).map((field) => [field, task[field]]))

/** Whether a task still is as the change left it. When an agent went on with it since, taking the change back would undo their work. */
export const untouched = (task: Task, step: Step) => JSON.stringify(only(task, step.patch)) === JSON.stringify(step.patch)

const tasks = (count: number) => (count === 1 ? '1 task' : `${count} tasks`)
/** What happened, in a sentence. */
export function told(change: Change, count: number, waiting: number): string {
  const rest = waiting ? `${count ? '. ' : ''}${tasks(waiting)} left as ${waiting === 1 ? 'it was' : 'they were'}${change.what === 'give' ? '' : ', waiting for your answer or review'}` : ''
  if (!count) return rest || 'Nothing to change'
  return said(change, tasks(count)) + rest
}
function said(change: Change, some: string): string {
  switch (change.what) {
    case 'priority': return `${some} set to ${change.to}`
    case 'label': return `${change.name} added to ${some}`
    case 'week': return `${some} planned for ${change.name}`
    case 'give': return `${some} given to ${change.to ?? 'any agent'}`
    default: return `${some} moved to ${change.name}`
  }
}
