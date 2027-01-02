// The board as rows: one for each project, area, agent, priority or label, over the columns To do, Working, In review and
// Done. Also the one line under a card that says what it waits for or by when it is due. No browser or SDK here.
import { byPriority, changed, PRIORITIES, taskNumber, whoHas, type Kept } from './find'
import type { Ask } from './kinds/ask'
import type { Label } from './kinds/label'
import type { Project } from './kinds/project'
import type { Task, TaskPriority } from './kinds/task'
import { daysWords, dayWords, NEVER, weekdayWords } from './weeks'

/** Where a task stands on the board. What it waits for is a line on its card, not a column. */
export type Stand = 'Open' | 'Working' | 'Review' | 'Done'
export const STANDS: { stand: Stand, label: string, dot: string }[] = [
  { stand: 'Open', label: 'To do', dot: '#868e96' }, { stand: 'Working', label: 'Working', dot: 'var(--sky)' },
  { stand: 'Review', label: 'In review', dot: 'var(--violet)' }, { stand: 'Done', label: 'Done', dot: 'var(--green)' },
]
const STAND: Partial<Record<string, Stand>> = { Claimed: 'Working', Review: 'Review', Done: 'Done', Dropped: 'Done' }
/** A status that a later board has and this version does not know counts as To do, so its task stays in sight. */
export const standOf = ({ status }: Task): Stand => (Object.hasOwn(STAND, status) ? STAND[status]! : 'Open')

export interface Sign { kind: 'you' | 'waits' | 'late' | 'due' | 'pulls', text: string }
export interface Around {
  /** Every task of the board, for the ones this one waits for. */
  tasks: Map<string, Kept<Task>>
  /** The questions that wait for the person, by the task they hold up. */
  asks: Map<string, Kept<Ask>[]>
  prefix?: string
  /** Today, as YYYY-MM-DD. */
  today: string
}
const unfinished = (task: Kept<Task> | undefined) => !!task && task.data.status !== 'Done' && task.data.status !== 'Dropped'
const listed = (all: string[]) => (all.length > 2 ? `${all.slice(0, 2).join(', ')} and ${all.length - 2} more` : all.join(' and '))

/** What a task waits for besides the person, each in a few words. */
export function waitsFor({ data }: Kept<Task>, { tasks, prefix, today }: Pick<Around, 'tasks' | 'prefix' | 'today'>): string[] {
  const others = (data.blockedBy ?? []).map((key) => tasks.get(key)).filter(unfinished).map((task) => taskNumber(task!.data.number, prefix) || `“${task!.data.name}”`)
  return [...others, ...(data.waitsFor ?? []), ...(data.notBefore && data.notBefore > today ? [dayWords(data.notBefore, true)] : [])]
}
/** The one line under a card: first what the person can do about it, then what holds it up, then its date. */
export function signOf(task: Kept<Task>, around: Around): Sign | undefined {
  const { data } = task
  if (!unfinished(task)) return undefined
  const asks = around.asks.get(task.key) ?? []
  if (asks.length) {
    const numbers = asks.map((ask) => ask.data.number).filter((number) => number !== undefined)
    if (numbers.length < asks.length) return { kind: 'you', text: asks.length === 1 ? 'A question to you' : `${asks.length} questions to you` }
    return { kind: 'you', text: `Question${numbers.length === 1 ? '' : 's'} ${listed(numbers.map(String))} to you` }
  }
  const waits = waitsFor(task, around)
  if (waits.length) return { kind: 'waits', text: `Waits for ${listed(waits)}` }
  if (data.status === 'Review') return { kind: 'you', text: 'Ready for you to review' }
  if (data.readiness === 'Waiting') return { kind: 'waits', text: 'Not ready yet' }
  const due = data.due?.slice(0, 10)
  if (due && due < around.today) return { kind: 'late', text: `Late, it was due ${dayWords(due, true)}` }
  if (whoHas(data) === 'you') return { kind: 'you', text: due ? `Yours, by ${weekdayWords(due)}` : 'Yours' }
  if (due) return { kind: 'due', text: due === around.today ? 'Due today' : `Due ${dayWords(due, true)}` }
  const pulls = data.pullRequests?.length
  return pulls ? { kind: 'pulls', text: `${pulls} pull request${pulls === 1 ? '' : 's'}` } : undefined
}

/** The buttons above the board that show a part of it. */
export type Part = 'all' | 'you' | 'start' | 'late'
export const PARTS: { part: Part, name: string }[] = [{ part: 'all', name: 'Everything' }, { part: 'you', name: 'Waits for you' }, { part: 'start', name: 'Can start now' }, { part: 'late', name: 'Late' }]
const isLate = ({ data }: Kept<Task>, today: string) => !!data.due && data.due.slice(0, 10) < today
/** What an agent can take now: nobody has it, and nothing holds it up. */
const canStart = ({ data }: Kept<Task>, sign: Sign | undefined) => data.status === 'Open' && whoHas(data) !== 'you' && sign?.kind !== 'waits' && sign?.kind !== 'you'
export function isIn(part: Part, task: Kept<Task>, sign: Sign | undefined, today: string): boolean {
  if (part === 'all') return true
  if (!unfinished(task)) return false
  return part === 'you' ? sign?.kind === 'you' : part === 'late' ? isLate(task, today) : canStart(task, sign)
}

export type RowsBy = 'project' | 'area' | 'agent' | 'priority' | 'label' | 'none'
export const ROWS: { by: RowsBy, name: string, note: string }[] = [
  { by: 'project', name: 'Project', note: 'The result it works towards' }, { by: 'area', name: 'Area', note: 'Work that goes on' },
  { by: 'agent', name: 'Agent', note: 'Who has what in hand' }, { by: 'priority', name: 'Priority', note: 'Urgent first' },
  { by: 'label', name: 'Label', note: 'What the tasks have in common' }, { by: 'none', name: 'No rows', note: 'Plain columns' },
]
export interface Lane {
  /** The key of what the row is for, or empty for the tasks without one. */
  id: string
  name: string
  /** Areas come after the projects, under their own heading. */
  area?: boolean
  project?: Kept<Project>
  agent?: string
  priority?: TaskPriority
  label?: string
  tasks: Kept<Task>[]
}

const byName = <T extends { data: { name: string } }>(a: T, b: T) => a.data.name.localeCompare(b.data.name, 'en', { numeric: true })
/** The projects with an end by that end, those without a date after them, and the areas by name. */
export const byEnd = (a: Kept<Project>, b: Kept<Project>) => Number(!!a.data.ongoing) - Number(!!b.data.ongoing)
  || (a.data.ongoing ? 0 : endOf(a.data)?.localeCompare(endOf(b.data) ?? NEVER) ?? (endOf(b.data) ? 1 : 0)) || byName(a, b)

function grouped(tasks: Kept<Task>[], keysOf: (task: Kept<Task>) => (string | undefined)[]): Map<string, Kept<Task>[]> {
  const by = new Map<string, Kept<Task>[]>()
  for (const task of tasks) {
    const keys = keysOf(task).filter((key) => key !== undefined)
    for (const key of keys.length ? keys : ['']) by.set(key, [...(by.get(key) ?? []), task])
  }
  return by
}

/** The rows of a board. Those without a task stay in, so the screen can leave them out or not. */
export function lanesOf(tasks: Kept<Task>[], by: RowsBy, { projects, labels }: { projects: Kept<Project>[], labels: Kept<Label>[] }): Lane[] {
  const known = new Map(projects.map((project) => [project.key, project]))
  const going = projects.filter(({ data }) => data.stage !== 'Finished').sort(byEnd)
  /** What goes on, and what is finished as long as there is work of it here. */
  const withWork = (of: Map<string, Kept<Task>[]>) => [...going, ...projects.filter(({ key, data }) => data.stage === 'Finished' && of.has(key))]
  const last = (name: string, of: Map<string, Kept<Task>[]>): Lane[] => (of.has('') ? [{ id: '', name, tasks: of.get('')! }] : [])
  if (by === 'none') return [{ id: '', name: 'Everything', tasks }]
  if (by === 'project') {
    const of = grouped(tasks, ({ data }) => [known.has(data.project ?? '') ? data.project : undefined])
    const lanes = withWork(of).map((project): Lane => ({ id: project.key, name: project.data.name, area: !!project.data.ongoing, project, tasks: of.get(project.key) ?? [] }))
    return [...lanes.filter((one) => !one.area), ...last('No project', of), ...lanes.filter((one) => one.area)]
  }
  if (by === 'area') {
    const areaOf = (project: Kept<Project> | undefined) => [project, known.get(project?.data.area ?? '')].find((one) => one?.data.ongoing)?.key
    const of = grouped(tasks, ({ data }) => [areaOf(known.get(data.project ?? ''))])
    return [...withWork(of).filter(({ data }) => data.ongoing).map((project): Lane => ({ id: project.key, name: project.data.name, project, tasks: of.get(project.key) ?? [] })), ...last('No area', of)]
  }
  if (by === 'priority') {
    const of = grouped(tasks, ({ data }) => [PRIORITIES.find((one) => one === data.priority)])
    return [...PRIORITIES.map((priority): Lane => ({ id: priority, name: priority, priority, tasks: of.get(priority) ?? [] })), ...last('No priority', of)]
  }
  if (by === 'label') {
    const names = new Map(labels.map((label) => [label.key, label]))
    const of = grouped(tasks, ({ data }) => (data.labels ?? []).filter((key) => names.has(key)))
    return [...[...labels].sort(byName).map((label): Lane => ({ id: label.key, name: label.data.name, label: label.data.name, tasks: of.get(label.key) ?? [] })), ...last('No label', of)]
  }
  // The person first, then who has most in hand.
  const of = grouped(tasks, ({ data }) => [whoHas(data)])
  const inHand = (name: string) => of.get(name)!.filter(({ data }) => data.status === 'Claimed' || data.status === 'Review').length
  const agents = [...of.keys()].filter((name) => name && name !== 'you').sort((a, b) => inHand(b) - inHand(a) || of.get(b)!.length - of.get(a)!.length || a.localeCompare(b))
  return [...(of.has('you') ? ['you'] : []), ...agents].map((agent): Lane => ({ id: agent, name: agent === 'you' ? 'You' : agent, agent, tasks: of.get(agent)! })).concat(last('Nobody yet', of))
}

/** The tasks of a row by column: what needs the person first and what can't start last, and what is done by when. */
export function cellsOf(tasks: Kept<Task>[], signs: Map<string, Sign | undefined>): Record<Stand, Kept<Task>[]> {
  const cells: Record<Stand, Kept<Task>[]> = { Open: [], Working: [], Review: [], Done: [] }
  for (const task of tasks) cells[standOf(task.data)].push(task)
  const rank = ({ key }: Kept<Task>) => { const kind = signs.get(key)?.kind; return kind === 'you' || kind === 'late' ? 0 : kind === 'waits' ? 2 : 1 }
  for (const stand of ['Open', 'Working', 'Review'] as const) cells[stand].sort((a, b) => rank(a) - rank(b) || byPriority(a, b))
  cells.Done.sort((a, b) => changed(b.data).localeCompare(changed(a.data)))
  return cells
}

/** The last day of a project: its own, or the one of its last milestone. */
export function endOf(project: Project): string | undefined {
  return project.due ?? (project.milestones ?? []).map((one) => one.due).filter((due) => due !== undefined).sort((a, b) => a.localeCompare(b)).at(-1)
}
/** When a project ends, in words. One that ends in a stretch of days, such as a launch week, names all of them. */
export function endWords(project: Project, long = false): string {
  const end = endOf(project)
  if (!end) return 'No date yet'
  return daysWords(project.milestones?.find((one) => one.due === end && one.starts)?.starts, end, long)
}
export type Milestone = NonNullable<Project['milestones']>[number]
/** The milestones by their day, those without one last. */
export const milestonesOf = (project: Project): Milestone[] => [...(project.milestones ?? [])].sort((a, b) => (a.starts ?? a.due ?? NEVER).localeCompare(b.starts ?? b.due ?? NEVER))
/** The step that comes next. The last one is the end of the project itself, which stands above it already. */
export function nextMilestone(project: Project): Milestone | undefined {
  const next = milestonesOf(project).find((one) => !one.reached)
  return next && next.due !== undefined && next.due === endOf(project) ? undefined : next
}
/** How far a project is, over all its tasks. It is only at 100 once every one is done. */
export function progressOf(tasks: Kept<Task>[]): { done: number, all: number, percent: number } {
  const counted = tasks.filter(({ data }) => data.status !== 'Dropped')
  const done = counted.filter(({ data }) => data.status === 'Done').length
  return { done, all: counted.length, percent: counted.length ? Math.floor((100 * done) / counted.length) : 0 }
}
