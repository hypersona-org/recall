// Planning a week out of the backlog: how the backlog is ordered, what the week holds already, whether more fits, and the
// dates in it. No browser or SDK here.
import { byPriority, changed, whoHas, type Kept } from './find'
import type { Around } from './lanes'
import type { Ask } from './kinds/ask'
import type { Project } from './kinds/project'
import type { Task } from './kinds/task'
import { splitQuestion } from './questions'
import { inBacklog, NEVER, type Week } from './weeks'

export function inOrder(tasks: Kept<Task>[], order: string): Kept<Task>[] {
  const due = ({ data }: Kept<Task>) => data.due ?? NEVER
  return [...tasks].sort(order === 'date' ? (a, b) => due(a).localeCompare(due(b)) || byPriority(a, b)
    : order === 'newest' ? (a, b) => b.data.dateCreated.localeCompare(a.data.dateCreated) : byPriority)
}

const going = ({ data }: Kept<Task>) => data.status !== 'Done' && data.status !== 'Dropped'
export interface Load { planned: Kept<Task>[], left: Kept<Task>[], lately: number }
/** What a week holds already, what the running week would leave for it, and how many tasks got done in the last seven days. */
export function loadOf(week: Week, tasks: Kept<Task>[], running: { week?: Week, tasks: Kept<Task>[] }, now: Date): Load {
  const since = new Date(+now - 7 * 86_400_000).toISOString()
  return {
    planned: tasks.filter((task) => task.data.cycle === week.key && going(task) && !inBacklog(task.data)),
    left: running.week && running.week.key !== week.key ? running.tasks.filter((task) => going(task) && task.data.cycle !== week.key) : [],
    lately: tasks.filter(({ data }) => data.status === 'Done' && changed(data) >= since).length,
  }
}
/** Whether that many fits, by what got done lately. */
export function fits(together: number, lately: number): string {
  if (!together) return 'Nothing is planned yet.'
  if (!lately) return 'Nothing got done in the last seven days, so there is nothing to compare it with yet.'
  return `${lately} got done in the last seven days, so ${together} ${together <= lately ? 'fits' : together <= lately * 1.5 ? 'is a full week' : 'is a lot'}.`
}

export interface Dated { day: string, text: string, you: boolean, task?: string, to?: string }
/** What has a day in the week: milestones and ends of projects, tasks that are due and questions that need an answer. */
export function datesIn({ data: { starts, ends } }: Week, { tasks, projects, asks }: { tasks: Kept<Task>[], projects: Kept<Project>[], asks: Kept<Ask>[] }): Dated[] {
  const within = (day: string | undefined) => (day && day.slice(0, 10) >= starts && day.slice(0, 10) <= ends ? day.slice(0, 10) : undefined)
  const dates: Dated[] = []
  for (const { key, data } of projects) {
    const to = `#/project/${encodeURIComponent(key)}`
    const steps = data.milestones ?? []
    for (const step of steps) {
      const day = !step.reached && within(step.starts ?? step.due)
      if (day) dates.push({ day, text: `${data.name}: ${step.name}`, you: false, to })
    }
    const end = data.stage !== 'Finished' && !steps.some((step) => step.due === data.due) && within(data.due)
    if (end) dates.push({ day: end, text: `${data.name} is due`, you: false, to })
  }
  for (const task of tasks) {
    const day = going(task) && within(task.data.due)
    if (day) dates.push({ day, text: task.data.name, you: whoHas(task.data) === 'you', task: task.key })
  }
  for (const { key, data } of asks) {
    const day = within(data.neededBy)
    if (day) dates.push({ day, text: splitQuestion(data.question).title, you: true, to: `#/you/${encodeURIComponent(key)}` })
  }
  return dates.sort((a, b) => a.day.localeCompare(b.day) || Number(b.you) - Number(a.you))
}
/** How many of them wait for the person first. */
export const waitingFor = (tasks: Kept<Task>[], { asks }: Pick<Around, 'asks'>) => tasks.filter((task) => asks.has(task.key)).length
