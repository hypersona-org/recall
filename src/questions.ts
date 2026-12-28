// What a question shows: its first sentence as a headline, which ones hold up other work, and what was said on its task
// before. No browser or SDK here.
import type { Kept } from './find'
import type { Answer } from './kinds/answer'
import type { Ask } from './kinds/ask'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'
import type { Update } from './kinds/update'
import { linksIn, plainText, type Named } from './markdown'

/** A longer first sentence is no headline. */
const LONGEST_TITLE = 180
/** A full stop this early belongs to a number or a short word, as in `105. Have you…`. */
const SHORTEST_SENTENCE = 12
const ASKED = /\?["'”’)*_]*(?=\s|$)/
const ENDED = /[.!]["'”’)*_]*(?=\s|$)/g

/** A question in two parts: the first sentence up to its question mark, and the Markdown after it. */
export function splitQuestion(question: string): { title: string, links: Named[], rest: string } {
  const text = question.trim()
  const paragraph = text.split(/\n[ \t]*\n/, 1)[0]!
  const line = paragraph.split('\n', 1)[0]!
  const upTo = (match: RegExpExecArray | undefined | null) => (match ? match.index + match[0].length : 0)
  const heading = /^#{1,6} /.test(line)
  const ends = heading ? [line.length] : [
    upTo(ASKED.exec(paragraph)),
    upTo([...paragraph.matchAll(ENDED)].find((match) => match.index >= SHORTEST_SENTENCE)),
    paragraph.length, line.length,
  ]
  const end = ends.find((at) => at > 0 && at <= LONGEST_TITLE)
  if (end === undefined) return { title: `${plainText(text).slice(0, LONGEST_TITLE).trimEnd()}…`, links: [], rest: text }
  const first = text.slice(0, end)
  // A question with a number is no list of one: the number stays, since people answer by it.
  const number = /^\d+[.)] /.exec(first)?.[0] ?? ''
  return { title: number + plainText(first.slice(number.length)), links: linksIn(first), rest: text.slice(end).trim() }
}

export interface Waiting { ask: Kept<Ask>, holds: Kept<Task>[] }

/** The questions in the order to answer them: first those with other work behind them. */
export function inOrder(asks: Kept<Ask>[], tasks: Kept<Task>[]): Waiting[] {
  const behind = new Map<string, Kept<Task>[]>()
  for (const task of tasks) {
    if (task.data.status === 'Done' || task.data.status === 'Dropped') continue
    for (const key of task.data.blockedBy ?? []) behind.set(key, [...(behind.get(key) ?? []), task])
  }
  const all = asks.map((ask) => ({ ask, holds: behind.get(ask.data.task ?? '') ?? [] }))
  return [...all.filter((one) => one.holds.length), ...all.filter((one) => !one.holds.length)]
}

export interface Said {
  key: string
  at: string
  who: string
  how: 'said' | 'asked' | 'answered' | 'finished'
  text: string
  /** Where it is stored, for what is signed as the person: Hypersona knows which app wrote it. */
  resource?: string
}

type Stored<T> = Kept<T> & { resource?: string }
interface Rows { updates: Stored<Update>[], asks: Stored<Ask>[], answers: Stored<Answer>[], runs: Stored<Run>[] }

/** What was said on a question's task: comments, results, and earlier questions with their answers, the newest first. */
export function saidBefore(ask: Kept<Ask>, rows: Rows): Said[] {
  const { task } = ask.data
  if (!task) return []
  const asks = rows.asks.filter((one) => one.data.task === task && one.key !== ask.key)
  const earlier = new Set(asks.map((one) => one.key))
  return [
    ...rows.updates.filter((one) => one.data.task === task)
      .map((one): Said => ({ key: one.key, at: one.data.dateCreated, who: one.data.from, how: 'said', text: one.data.text, resource: one.resource })),
    ...asks.map((one): Said => ({ key: one.key, at: one.data.dateCreated, who: one.data.from, how: 'asked', text: one.data.question })),
    ...rows.answers.filter((one) => earlier.has(one.data.ask))
      .map((one): Said => ({ key: one.key, at: one.data.dateCreated, who: 'you', how: 'answered', text: one.data.text, resource: one.resource })),
    ...rows.runs.filter((one) => one.data.task === task && one.data.summary && one.data.outcome !== 'Running')
      .map((one): Said => ({ key: one.key, at: one.data.ended ?? one.data.started, who: one.data.agent, how: 'finished', text: one.data.summary! })),
  ].sort((a, b) => b.at.localeCompare(a.at))
}
