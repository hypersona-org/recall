// What happened on the board, a day at a time: the events of a day for the list, and the same events with the agents'
// runs on one clock, a lane for everyone. No browser or SDK here.
import type { Kept } from './find'
import type { Answer } from './kinds/answer'
import type { Decision } from './kinds/decision'
import type { Project } from './kinds/project'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'
import type { Traces } from './agents'
import { inNumber } from './foryou'
import { plainText } from './markdown'
import { splitQuestion } from './questions'
import { memoryText } from './text'

export type Sort = 'ask' | 'answer' | 'decision' | 'result' | 'failed' | 'approved' | 'back' | 'done' | 'comment' | 'memory' | 'added'
export interface Moment {
  key: string, sort: Sort, who: string, at: string
  /** What the person or agent did, after the name: `asked you`. */
  verb: string
  /** What it was about, and what was said. Both are made of Markdown only when somebody reads them, for the day that is
   * shown: a board can hold thousands. */
  title?: string, text?: string
  /** The task it was about, and the project that is in. */
  task?: string, project?: string
  /** The question or the memory it opens, when it is not a task. */
  opens?: string
}
export interface Rows extends Traces { answers: Kept<Answer>[], decisions: Kept<Decision>[], projects: Kept<Project>[] }

export type What = 'Everything' | 'Questions and answers' | 'Results and reviews' | 'Finished' | 'Comments' | 'Memories' | 'New tasks'
const SORTS: Record<Exclude<What, 'Everything'>, Sort[]> = {
  'Questions and answers': ['ask', 'answer', 'decision'], 'Results and reviews': ['result', 'failed', 'approved', 'back'],
  Finished: ['done'], Comments: ['comment'], Memories: ['memory'], 'New tasks': ['added'],
}
export const WHATS = ['Everything', ...Object.keys(SORTS)] as What[]
export const passes = (moment: Moment, what: What, who?: string) => (what === 'Everything' || SORTS[what].includes(moment.sort)) && (!who || moment.who === who)

/** An approval and the finished task it makes are two writes, a few seconds apart. */
const SAME = 60_000
/** Everything that happened, the newest first. What one act stored twice, such as a review and its comment, is one moment. */
export function momentsOf(rows: Rows): Moment[] {
  const byKey = new Map(rows.tasks.map((task) => [task.key, task.data]))
  const about = (key: string | undefined) => {
    const task = key === undefined ? undefined : byKey.get(key)
    return task && { task: key, title: task.name, project: task.project }
  }
  const asks = new Map(rows.asks.map((ask) => [ask.key, ask.data]))
  const comments = new Map(rows.updates.map((update) => [update.key, update.data.text]))
  const told = new Set(rows.reviews.map(({ data }) => data.comment))
  const reviewed = new Set(rows.reviews.map(({ data }) => data.run))
  const inOrder = [...rows.runs].sort((a, b) => a.data.started.localeCompare(b.data.started))
  const lastRun = new Map(inOrder.map((run) => [run.data.task, run]))
  const approvals = new Map(rows.reviews.filter(({ data }) => data.verdict === 'Approved').sort((a, b) => a.data.dateCreated.localeCompare(b.data.dateCreated)).map(({ data }) => [data.task, data]))
  const makers = new Map(inOrder.map((run) => [run.key, run.data.agent]))
  // An approval finishes the task and stands here as what the person did. One that was taken up and finished again after
  // it is told: it has another holder then, or a newer run. A label that it got later is no news.
  const byApproval = (key: string, { dateModified, claimedBy }: Task) => {
    const approval = approvals.get(key)
    if (!approval) return false
    const again = claimedBy !== makers.get(approval.run) || (lastRun.get(key)?.data.started ?? '') > approval.dateCreated
    return !again || !dateModified || Date.parse(dateModified) <= Date.parse(approval.dateCreated) + SAME
  }
  const done = rows.tasks.filter(({ key, data }) => data.status === 'Done' && !byApproval(key, data)).map(({ key, data }) => {
    // Some lines let a result pass without a review: the run that made it says when and by whom.
    const run = lastRun.get(key)
    return { key, data, run: run?.data.outcome === 'Delivered' && !reviewed.has(run.key) ? run : undefined }
  })
  const passed = new Set(done.map(({ run }) => run?.key))
  const said = (text: string | undefined) => (text ? plainText(text) : undefined)
  const moments: Moment[] = [
    ...rows.asks.map(({ key, data }): Moment => ({ ...about(data.task), key, sort: 'ask', who: data.from, at: data.dateCreated, verb: 'asked you', get title() { return splitQuestion(data.question).title }, opens: key })),
    ...rows.answers.map(({ key, data }): Moment => {
      const ask = asks.get(data.ask)
      return { ...about(ask?.task), key, sort: 'answer', who: 'you', at: data.dateCreated, verb: ask ? `answered ${ask.from}` : 'answered', get title() { return ask && splitQuestion(ask.question).title }, get text() { return said(data.text) }, opens: ask && data.ask }
    }),
    ...rows.decisions.map(({ key, data }): Moment => ({ project: data.project, ...about(data.task), key, sort: 'decision', who: data.decidedBy, at: data.dateCreated, verb: 'decided', get title() { return said(data.text) }, get text() { return said(data.because) } })),
    ...rows.runs.filter(({ key, data }) => data.outcome !== 'Running' && !passed.has(key)).map(({ key, data }): Moment => ({
      title: 'A task that is gone', ...about(data.task), key, who: data.agent, at: data.ended ?? data.started, get text() { return said(data.summary) },
      ...(data.outcome === 'Failed' ? { sort: 'failed', verb: 'could not finish' } : { sort: 'result', verb: 'sent you a result' }),
    })),
    ...rows.reviews.map(({ key, data }): Moment => ({
      title: 'A task that is gone', ...about(data.task), key, who: 'you', at: data.dateCreated, get text() { return said(comments.get(data.comment ?? '')) },
      ...(data.verdict === 'Approved' ? { sort: 'approved', verb: 'approved' } : { sort: 'back', verb: 'sent back' }),
    })),
    ...rows.updates.filter(({ key }) => !told.has(key)).map(({ key, data }): Moment => ({
      project: data.project, ...about(data.task), key, sort: 'comment', who: data.from, at: data.dateCreated, verb: data.to && data.to !== data.from ? `wrote to ${data.to}` : 'wrote', title: undefined, get text() { return said(data.text) },
    })),
    ...rows.memories.filter(({ data }) => data.learned).map(({ key, data }): Moment => ({ key, sort: 'memory', who: data.writer ?? 'you', at: data.learned!, verb: 'remembered', get title() { return memoryText(data.body).title }, opens: key })),
    ...rows.tasks.map(({ key, data }): Moment => ({ ...about(key), key: `${key} added`, sort: 'added', who: data.from, at: data.dateCreated, verb: data.for && data.for !== data.from ? `added a task for ${data.for}` : 'added a task' })),
    ...done.filter(({ data, run }) => run || data.dateModified)
      .map(({ key, data, run }): Moment => ({ ...about(key), key: `${key} done`, sort: 'done', who: run?.data.agent ?? data.claimedBy ?? 'you', at: run ? run.data.ended ?? run.data.started : data.dateModified!, verb: 'finished', get text() { return said(run?.data.summary) } })),
  ]
  return moments.sort((a, b) => b.at.localeCompare(a.at))
}

/** A day where the person is, as it stands in the address. */
export const dayOf = (at: Date) => [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
/** Noon of a day, so that no change of the clock moves it to another one. Undefined for what is no day. */
export function noonOf(day: string): Date | undefined {
  const at = new Date(`${day}T12:00:00`)
  return /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(at.getTime()) && dayOf(at) === day ? at : undefined
}
/** The nearest days before and after one on which something happened. The way forward ends today. */
export function around(day: string, today: string, moments: Moment[]): { before?: string, after?: string } {
  const days = [...new Set(moments.map((moment) => dayOf(new Date(moment.at))))].sort((a, b) => a.localeCompare(b))
  return { before: days.filter((one) => one < day && one <= today).at(-1), after: days.find((one) => one > day && one <= today) ?? (day < today ? today : undefined) }
}

export interface Entry extends Moment { tasks?: { key: string, name: string }[] }
/** The list of a day. Tasks that one person or agent finished or added in one go are one entry. */
export function entriesOf(moments: Moment[]): Entry[] {
  const entries: Entry[] = []
  for (const moment of moments) {
    const last = entries.at(-1)
    if (last && (moment.sort === 'done' || moment.sort === 'added') && last.sort === moment.sort && last.who === moment.who) {
      last.tasks = [...(last.tasks ?? [{ key: last.task!, name: last.title! }]), { key: moment.task!, name: moment.title! }]
      last.text = undefined
      last.verb = `${moment.sort === 'done' ? 'finished' : 'added'} ${inNumber(last.tasks.length).toLowerCase()} tasks`
      if (last.project !== moment.project) last.project = undefined
    } else entries.push({ ...moment })
  }
  return entries
}

const DAY = 24 * 60
/** The hours that the clock shows at least, how many it names at most, and how wide such a name is with some room. */
const SPAN = 5
const NAMED = 12
const NAME = 50
/** Two signs of life within this many minutes are one stretch of work. */
const STRETCH = 60
/** Signs closer than this become one, with how many it stands for. A sign is 28 pixels wide. */
const NEAR = 30
/** How wide the clock is in a large window. */
const WIDE = 1070
export interface Mark { key: string, sort: Sort, at: number, count: number, says: string }
export interface Lane { who: string, bars: { from: number, to: number }[], marks: Mark[] }
export interface Clock { hours: { hour: number, at: number }[], now?: number, lanes: Lane[] }

/**
 * A day on one clock, `wide` in pixels. Everything is placed as a part of its width. A bar is a run, or a stretch in
 * which an agent gave signs of life; a run without an end counts up to now on the day it began, since an agent that
 * stopped does not say so.
 */
export function clockOf(day: string, moments: Moment[], runs: Kept<Run>[], now: Date, shown: (moment: Moment) => boolean = () => true, wide = WIDE): Clock {
  const today = dayOf(now) === day
  const minute = (iso: string | Date) => { const at = new Date(iso); return at.getHours() * 60 + at.getMinutes() }
  const cut = (iso: string) => { const on = dayOf(new Date(iso)); return on < day ? 0 : on > day ? DAY : minute(iso) }
  const people = new Map<string, { signs: number[], bars: { from: number, to: number }[] }>()
  const of = (who: string) => { if (!people.has(who)) people.set(who, { signs: [], bars: [] }); return people.get(who)! }
  for (const moment of [...moments].reverse()) of(moment.who).signs.push(minute(moment.at))
  for (const { data: { agent, started, ended, outcome } } of runs) {
    if (outcome === 'Running' && !ended) {
      if (dayOf(new Date(started)) === day) of(agent).bars.push({ from: minute(started), to: today ? minute(now) : Math.max(minute(started), ...of(agent).signs) })
    } else if (dayOf(new Date(started)) <= day && dayOf(new Date(ended ?? started)) >= day) of(agent).bars.push({ from: cut(started), to: cut(ended ?? started) })
  }
  const lanes = [...people].map(([who, { signs, bars }]) => ({ who, first: Math.min(...signs, ...bars.map((bar) => bar.from)), bars: who === 'you' ? [] : joined([...bars, ...stretches(signs)]) }))
    .sort((a, b) => Number(b.who === 'you') - Number(a.who === 'you') || a.first - b.first || a.who.localeCompare(b.who))

  const ends = [...[...people.values()].flatMap(({ signs, bars }) => [...signs, ...bars.flatMap((bar) => [bar.from, bar.to])]), ...(today ? [Math.min(DAY - 1, minute(now) + 30)] : [])]
  const start = Math.floor(Math.min(...ends, DAY - 1) / 60)
  const to = Math.min(24, Math.max(start + SPAN, Math.ceil((Math.max(...ends, 0) + 1) / 60)))
  const from = Math.max(0, Math.min(start, to - SPAN))
  const place = (at: number) => (at - from * 60) / ((to - from) * 60)
  const step = Math.ceil((to - from) / Math.max(1, Math.min(NAMED, Math.floor(wide / NAME))))
  return {
    hours: Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => ({ hour: from + i * step, at: place((from + i * step) * 60) })),
    ...(today ? { now: place(minute(now)) } : {}),
    lanes: lanes.map(({ who, bars }) => ({
      who, bars: bars.map((bar) => ({ from: place(bar.from), to: place(bar.to) })),
      marks: marked(moments.filter((moment) => moment.who === who && shown(moment)).reverse().map((moment) => ({ moment, at: place(minute(moment.at)) })), NEAR / wide),
    })),
  }
}
/** Signs that follow each other within an hour, as stretches. */
const stretches = (signs: number[]) => signs.slice(1).map((to, i) => ({ from: signs[i]!, to })).filter(({ from, to }) => to - from <= STRETCH)
function joined(bars: { from: number, to: number }[]): { from: number, to: number }[] {
  const one: { from: number, to: number }[] = []
  for (const bar of bars.filter(({ from, to }) => to > from).sort((a, b) => a.from - b.from)) {
    const last = one.at(-1)
    if (last && bar.from <= last.to) last.to = Math.max(last.to, bar.to)
    else one.push({ ...bar })
  }
  return one
}
function marked(signs: { moment: Moment, at: number }[], near: number): Mark[] {
  const marks: Mark[] = []
  for (const { moment, at } of signs) {
    const last = marks.at(-1)
    if (last && at - last.at < near) Object.assign(last, { key: moment.key, sort: moment.sort, count: last.count + 1, says: `${last.count + 1} things` })
    else marks.push({ key: moment.key, sort: moment.sort, at, count: 1, says: [moment.verb, moment.title ?? moment.text].filter(Boolean).join(': ') })
  }
  return marks
}
