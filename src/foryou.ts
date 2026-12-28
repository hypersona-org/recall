// Everything that waits for the person, in one shape: questions to answer and results to review. For you lists them and
// Today shows the first. No browser or SDK here.
import type { Kept } from './find'
import type { Ask } from './kinds/ask'
import type { Line } from './kinds/line'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'
import { behind, splitQuestion } from './questions'

export interface Item {
  /** The ask, or the task whose result waits. */
  key: string
  kind: 'question' | 'result'
  title: string
  from: string
  at: string
  /** The task it is about. */
  task?: string
  /** The open tasks that wait for it. */
  holds: Kept<Task>[]
  /** How the checks of a result stand, in words. */
  checks?: string
}

/** Work that others wait for comes first; each part keeps its order. */
const holdingFirst = (items: Item[]) => [...items.filter((one) => one.holds.length), ...items.filter((one) => !one.holds.length)]

export function questionItems(asks: Kept<Ask>[], tasks: Kept<Task>[]): Item[] {
  const waits = behind(tasks)
  return holdingFirst(asks.map(({ key, data }) => ({
    key, kind: 'question', title: splitQuestion(data.question).title, from: data.from, at: data.dateCreated, task: data.task, holds: waits.get(data.task ?? '') ?? [],
  })))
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

/** Questions and results together, for Today. */
export const everyItem = (questions: Item[], results: Item[]) => holdingFirst([...questions, ...results])

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']
/** A small number as the first word of a sentence. */
export const inNumber = (n: number) => NUMBERS[n] ?? String(n)
/** What waits, in a sentence or two under the date. */
export function waitingInWords(items: Item[]): string {
  if (!items.length) return 'Nothing waits for you.'
  const holding = items.filter((one) => one.holds.length).length
  const all = `${inNumber(items.length)} ${items.length === 1 ? 'thing waits' : 'things wait'} for you.`
  if (!holding) return all
  if (items.length === 1) return `${all} It holds up other work.`
  return `${all} ${holding === items.length ? 'They all hold' : `${inNumber(holding)} of them ${holding === 1 ? 'holds' : 'hold'}`} up other work.`
}
/** How many tasks wait, as it stands under a name. */
export const holdsInWords = (holds: unknown[]) => (holds.length ? `${holds.length} task${holds.length === 1 ? ' waits' : 's wait'}` : '')

const TRIES = ['', '', 'second try', 'third try', 'fourth try', 'fifth try']
export const tryInWords = (runs: number) => TRIES[runs] ?? `try ${runs}`
