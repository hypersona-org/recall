// Moving a task between the board's columns. Dragging a card and pressing a status in the open card go through here,
// so both write the same change.
import type { Task } from './kinds/task'

/** The columns a person can move a task to. The other two fill themselves: from an agent's ask, and from its result. */
export type MoveTo = 'Open' | 'Working' | 'Done'

export const MOVES: { to: MoveTo, label: string, dot: string }[] = [
  { to: 'Open', label: 'To do', dot: '#868e96' },
  { to: 'Working', label: 'Working', dot: 'var(--sky)' },
  { to: 'Done', label: 'Done', dot: 'var(--green)' },
]

export const canMoveTo = (column: string): column is MoveTo => MOVES.some((move) => move.to === column)

/** What a move writes: To do lets any agent claim the task, Working gives it to the person, Done finishes it. */
export function moved(to: MoveTo, now = new Date()): Partial<Task> {
  const dateModified = now.toISOString()
  if (to === 'Open') return { status: 'Open', dateModified, claimedBy: undefined }
  if (to === 'Working') return { status: 'Claimed', dateModified, claimedBy: 'you' }
  return { status: 'Done', dateModified }
}
