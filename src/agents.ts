// The agents of the board: who they are, what each has in hand and waits for, and what it did. An agent is known by the
// name it writes, so it is here once it left a trace. No browser or SDK here.
import type { Kept } from './find'
import { runsOn, tryInWords } from './foryou'
import type { Ask } from './kinds/ask'
import type { Line } from './kinds/line'
import type { MemoryDetails } from './kinds/memoryDetails'
import type { Review } from './kinds/review'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'
import type { Update } from './kinds/update'
import { plainText } from './markdown'
import { splitQuestion } from './questions'
import { memoryText } from './text'

type Stored<T> = Kept<T> & { resource?: string }
type Saved = MemoryDetails & { body?: string }
export interface Traces {
  tasks: Stored<Task>[], updates: Stored<Update>[], asks: Stored<Ask>[], runs: Stored<Run>[], reviews: Kept<Review>[], memories: Stored<Saved>[], lines: Kept<Line>[]
}

export type AgentGroup = 'Working now' | 'Waiting on you' | 'Quiet'
export const AGENT_GROUPS: AgentGroup[] = ['Working now', 'Waiting on you', 'Quiet']
export interface Agent {
  name: string
  /** When it last did something, or empty when it was only given something. */
  last: string
  group: AgentGroup
  /** The tasks it has in hand and that do not wait for the person. */
  working: Kept<Task>[]
  /** Its results that wait for a review. */
  results: Kept<Task>[]
  /** Its questions that wait for an answer. */
  questions: Kept<Ask>[]
}

const newest = (dates: (string | undefined)[]) => dates.reduce<string>((last, date) => (date && date > last ? date : last), '')

/** Every agent that left a trace, the last seen first. `waiting` and `toReview` are what the person did not answer or review yet. */
export function agentsOf(rows: Traces, waiting: Kept<Ask>[], toReview: Kept<Task>[]): Agent[] {
  const seen = new Map<string, string[]>()
  const saw = (name: string | undefined, at = '') => { if (name && name !== 'you') seen.set(name, [...(seen.get(name) ?? []), at]) }
  rows.tasks.forEach(({ data }) => {
    // Being asked for is no sign of life, and the person can change a task too.
    if (data.claimedBy) saw(data.claimedBy, data.status === 'Claimed' ? data.dateModified : undefined)
    else saw(data.for)
  })
  rows.updates.forEach(({ data }) => { saw(data.from, data.dateCreated); saw(data.to) })
  rows.asks.forEach(({ data }) => saw(data.from, data.dateCreated))
  rows.runs.forEach(({ data }) => saw(data.agent, data.ended ?? data.started))
  rows.memories.forEach(({ data }) => saw(data.writer, data.learned))
  rows.lines.forEach(({ data }) => data.agents?.forEach((name) => saw(name)))
  const asked = new Set(waiting.map(({ data }) => data.task))
  return [...seen].map(([name, dates]): Agent => {
    const questions = waiting.filter(({ data }) => data.from === name)
    const results = toReview.filter((task) => makerOf(task, rows.runs) === name)
    const working = rows.tasks.filter(({ key, data }) => data.status === 'Claimed' && data.claimedBy === name && !asked.has(key))
    return { name, last: newest(dates), working, results, questions, group: working.length ? 'Working now' : questions.length || results.length ? 'Waiting on you' : 'Quiet' }
  }).sort((a, b) => b.last.localeCompare(a.last) || a.name.localeCompare(b.name))
}

/** The agents that did something themselves. Whom the person only named, for a task, a comment or a line, is not among them. */
export function whoCame({ tasks, updates, asks, runs, memories }: Traces): Set<string> {
  const names = [tasks.map((t) => t.data.claimedBy), updates.map((u) => u.data.from), asks.map((a) => a.data.from), runs.map((r) => r.data.agent), memories.map((m) => m.data.writer)]
  return new Set(names.flat().filter((name): name is string => !!name && name !== 'you'))
}

/** Who made a task's result: the agent of its last run, or the one that has it. */
const makerOf = (task: Kept<Task>, runs: Kept<Run>[]) => runsOn(task.key, runs).at(-1)?.data.agent ?? task.data.claimedBy

/** What stands under an agent's name in the list. */
export function agentInWords(agent: Agent): string {
  if (agent.group === 'Working now') return agent.working[0]!.data.name
  if (agent.questions.length) return 'Waits for your answer'
  if (agent.results.length) return 'Waits for your review'
  return 'Nothing in hand'
}

export interface Numbers { finished: number, approved: number, reviewed: number, questions: number, memories: number }
/** The four numbers of an agent. A task counts as approved the first time when the first review of its work says so. */
export function numbersOf(name: string, rows: Traces, now: Date): Numbers {
  const month = (iso: string | undefined) => { const at = new Date(iso ?? 0); return at.getMonth() === now.getMonth() && at.getFullYear() === now.getFullYear() }
  const first = firstReviews(rows.reviews.filter(({ data }) => rows.runs.some((run) => run.key === data.run && run.data.agent === name)))
  return {
    finished: rows.tasks.filter((task) => task.data.status === 'Done' && makerOf(task, rows.runs) === name
      && month(runsOn(task.key, rows.runs).at(-1)?.data.ended ?? task.data.dateModified)).length,
    approved: first.filter(({ data }) => data.verdict === 'Approved').length,
    reviewed: first.length,
    questions: rows.asks.filter(({ data }) => data.from === name).length,
    memories: rows.memories.filter(({ data }) => data.writer === name).length,
  }
}
/** The first review of each task, the oldest first. */
export function firstReviews(reviews: Kept<Review>[]): Kept<Review>[] {
  const first = new Map<string, Kept<Review>>()
  for (const review of [...reviews].sort((a, b) => a.data.dateCreated.localeCompare(b.data.dateCreated))) if (!first.has(review.data.task)) first.set(review.data.task, review)
  return [...first.values()]
}

/** Something an agent did, as a sentence around the name of what it was about. */
export interface Deed { key: string, at: string, before: string, name?: string, after?: string, task?: string }
export function deedsOf(name: string, rows: Traces): Deed[] {
  const nameOf = (key: string | undefined) => rows.tasks.find((task) => task.key === key)?.data.name
  const about = (key: string | undefined) => (nameOf(key) === undefined ? {} : { name: nameOf(key), task: key })
  const runs = rows.runs.filter(({ data }) => data.agent === name && data.outcome !== 'Running').map((run): Deed => {
    const every = runsOn(run.data.task, rows.runs)
    const nth = tryInWords(every.findIndex((one) => one.key === run.key) + 1)
    const verdict = rows.reviews.find((one) => one.data.run === run.key)?.data.verdict
    const same = { key: run.key, at: run.data.ended ?? run.data.started, ...about(run.data.task) }
    const what = same.name ?? 'a task that is gone'
    if (run.data.outcome === 'Failed') return { ...same, before: 'Could not finish ', name: what, after: '.' }
    if (verdict === 'Approved') return { ...same, before: 'Finished ', name: what, after: '. You approved it.' }
    // A line can let agents finish without a review.
    if (!verdict && every.at(-1) === run && rows.tasks.some((task) => task.key === run.data.task && task.data.status === 'Done')) return { ...same, before: 'Finished ', name: what, after: '.' }
    return { ...same, before: 'Sent ', name: what, after: ` to review${nth && `, ${nth}`}.${verdict ? ' You sent it back.' : ''}` }
  })
  return [
    ...runs,
    ...rows.updates.filter(({ data }) => data.from === name).map(({ key, data }): Deed => ({ key, at: data.dateCreated, ...(nameOf(data.task) === undefined ? { before: plainText(data.text) } : { before: 'On ', ...about(data.task), after: `: ${plainText(data.text)}` }) })),
    ...rows.asks.filter(({ data }) => data.from === name).map(({ key, data }): Deed => ({ key, at: data.dateCreated, before: `Asked: ${splitQuestion(data.question).title}` })),
    ...rows.memories.filter(({ data }) => data.writer === name && data.learned).map(({ key, data }): Deed => ({ key, at: data.learned!, before: `Remembered: ${memoryText(data.body).title}` })),
  ].sort((a, b) => b.at.localeCompare(a.at))
}

/** The lines an agent may take or has worked on. */
export const linesOf = (name: string, rows: Traces): Kept<Line>[] => rows.lines.filter((line) => line.data.agents?.includes(name) || rows.runs.some(({ data }) => data.line === line.key && data.agent === name))

/** The last thing an agent wrote itself. Hypersona knows which app that came through. */
export function lastWritten(name: string, rows: Traces): string | undefined {
  const all = [
    ...rows.updates.filter(({ data }) => data.from === name).map((one) => ({ at: one.data.dateCreated, resource: one.resource })),
    ...rows.asks.filter(({ data }) => data.from === name).map((one) => ({ at: one.data.dateCreated, resource: one.resource })),
    ...rows.runs.filter(({ data }) => data.agent === name).map((one) => ({ at: one.data.started, resource: one.resource })),
  ].filter((one) => one.resource)
  return all.sort((a, b) => b.at.localeCompare(a.at))[0]?.resource
}
