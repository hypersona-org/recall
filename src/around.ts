// What the board, the backlog and a project say about each task: what it waits for, and which week runs now. Worked out
// once for all of them, as a board can hold hundreds of tasks.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed } from 'vue'
import { useDay } from './day'
import { signOf, type Around, type Sign } from './lanes'
import { asksOf, type Ask, type Board, type Task } from './store'
import { inBacklog, inWeek, weeksAround, type Week } from './weeks'

export function useAround(board: Board) {
  const { rows } = board
  const today = useDay()
  const every = computed(() => rows.tasks.value.filter((t) => t.data.status !== 'Dropped'))
  const around = computed((): Around => {
    const asks = new Map<string, Row<Ask>[]>()
    const waiting = board.waiting.value
    if (waiting.length) for (const task of every.value) { const own = asksOf(task, waiting); if (own.length) asks.set(task.key, own) }
    return { tasks: new Map(rows.tasks.value.map((task) => [task.key, task])), asks, prefix: board.prefix.value, today: today.value }
  })
  const signs = computed(() => new Map<string, Sign | undefined>(every.value.map((task) => [task.key, signOf(task, around.value)])))
  const weeks = computed(() => weeksAround(rows.cycles.value, today.value))
  const byKey = computed(() => new Map<string, Week>(rows.cycles.value.map((one) => [one.key, one])))
  /** Whether a task shows in a week. Without any week on the board, everything that is not kept for later does. */
  const shows = (task: Row<Task>, week: Week | undefined) => !inBacklog(task.data)
    && (!week || inWeek(task, week, { now: weeks.value.now?.key, weeks: byKey.value, waits: new Set(around.value.asks.keys()) }))
  /** What nobody planned yet: ideas for later, and open work that no week on the board has. What is on hold stands apart. */
  const later = computed(() => every.value.filter((task) => inBacklog(task.data) || (task.data.status === 'Open' && !!weeks.value.now && !byKey.value.has(task.data.cycle ?? '') && !shows(task, weeks.value.now))))
  return { today, every, around, signs, weeks, shows, later }
}
