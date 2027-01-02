// Moving a task between the board's columns. Dragging a card and pressing a status in the open card go through here,
// so both write the same change.
import type { Task } from './kinds/task'

/** The columns a person can move a task to. The others fill themselves: from an agent's ask, and from its result. */
export type MoveTo = 'Backlog' | 'Open' | 'Working' | 'Done'

export const MOVES: { to: MoveTo, label: string, dot: string }[] = [
  { to: 'Backlog', label: 'Backlog', dot: 'var(--spot-slate)' },
  { to: 'Open', label: 'To do', dot: '#868e96' },
  { to: 'Working', label: 'Working', dot: 'var(--sky)' },
  { to: 'Done', label: 'Done', dot: 'var(--green)' },
]

export const canMoveTo = (column: string): column is MoveTo => MOVES.some((move) => move.to === column)

/** What a move writes: Backlog keeps the task for later, To do lets any agent claim it, Working gives it to the person,
 * Done finishes it. A task that comes out of the backlog, or off hold, is no idea for later any more. */
export function moved(to: MoveTo, now = new Date(), task?: Task): Partial<Task> {
  const dateModified = now.toISOString()
  if (to === 'Backlog') return { status: 'Open', readiness: 'Backlog', dateModified, claimedBy: undefined }
  const taken = { ...(task?.readiness === 'Backlog' ? { readiness: undefined } : {}), ...(task?.onHold ? { onHold: undefined } : {}) }
  if (to === 'Open') return { status: 'Open', dateModified, claimedBy: undefined, ...taken }
  if (to === 'Working') return { status: 'Claimed', dateModified, claimedBy: 'you', ...taken }
  return { status: 'Done', dateModified, ...taken }
}
