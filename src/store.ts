// Recall's data: the board kinds (projects, tasks, updates, asks, answers, decisions), memories and calendar events,
// all in the person's own Hypersona. Agents write the same kinds over MCP, so the board is shared with them.
// The asks and answers are separate kinds on purpose: agents may ask, and only this app, the person's, may answer.
export { BASE, own } from './base'
export { FILE_KINDS, type Attachment } from './things'
export { memoryText, moment, safeLink, sayTime } from './text'
import { inBacklog } from './weeks'
import { answering, reviewLeft, type Answering, type Held } from './answering'
import { BASE } from './base'
import { safeLink } from './text'
import { OAuthError, OAuthSession, bearerFetch, createClient, kindOf, type Authors } from '@hypersona-org/sdk'
import { openFileSync, openSync, type FileData, type Row, type Synced } from '@hypersona-org/sdk/sync'
import { computed, shallowRef, watch, type ComputedRef, type ShallowRef } from 'vue'
import { answerShape, type Answer } from './kinds/answer'
import { askShape, type Ask } from './kinds/ask'
import { cycleShape, type Cycle } from './kinds/cycle'
import { decisionShape, type Decision } from './kinds/decision'
import { eventShape, type Event } from './kinds/event'
import { labelShape, type Label } from './kinds/label'
import { lineShape, type Line, type LineReview } from './kinds/line'
import type { MemoryDetails } from './kinds/memoryDetails'
import { numberingShape } from './kinds/numbering'
import { projectShape, type Project } from './kinds/project'
import { reviewShape, type Review } from './kinds/review'
import { runShape, type Run } from './kinds/run'
import { taskShape, type Task } from './kinds/task'
import { updateShape, type Update } from './kinds/update'
import { keptMemories } from './kept'
import { memoryFile, pickedKind, saysTheSame } from './memories'
import { runsOn } from './foryou'
import { notesIn } from './notes'
import type { Drawn } from './pictures'
import { numberer, numberingOf, takeNumber } from './numbers'
import { MEMORY_1_0, clearOldMemories } from './old-memories'
import { drafts } from './drafts'
import { inUtc } from './text'
import { FILE_KINDS, describe, drawn, type Attachment } from './things'

export type { Answer, Ask, Cycle, Decision, Event, Label, Line, LineReview, Project, Review, Run, Task, Update }
export type Memory = FileData<MemoryDetails>

const CONFORMS_TO = 'http://purl.org/dc/terms/conformsTo'
const CHANGE = ['read', 'create', 'modify', 'delete'] as const
// Sign-in sends the person back to the app's root. The app's client ID is the address of the client ID document it
// serves next to it (scripts/client-document.mjs), unless VITE_CLIENT_ID names another, such as a local registration.
const REDIRECT_URI = new URL(import.meta.env.BASE_URL, location.origin).href
export const CLIENT_ID: string = import.meta.env.VITE_CLIENT_ID || new URL('client.json', REDIRECT_URI).href
export const session = new OAuthSession({
  issuer: BASE,
  clientId: CLIENT_ID,
  redirectUri: REDIRECT_URI,
  store: localStorage,
  // The consent page shows one purpose for the whole request, so the server refuses two different ones: name it once.
  access: [
    {
      datatypes: [projectShape.iri, taskShape.iri, updateShape.iri, decisionShape.iri, answerShape.iri, lineShape.iri, reviewShape.iri],
      actions: [...CHANGE],
      purpose: 'Run the board you share with your agents: answer what they ask, fix what they remember, and see your day',
    },
    // Agents ask and run; Recall only reads asks and runs, and never writes one in an agent's name. Reviews, like
    // answers, are the person's: Recall writes them.
    { datatypes: [askShape.iri, runShape.iri], actions: ['read'] },
    // What sorts tasks: their labels, cycles and numbers. Recall changes the Numbering only, to take the next number.
    { datatypes: [labelShape.iri, cycleShape.iri], actions: ['read'] },
    { datatypes: [numberingShape.iri], actions: ['read', 'modify'] },
    { datatypes: [memoryFile.iri, MEMORY_1_0], actions: [...CHANGE] },
    // Pictures and documents that agents attach. An approval from before Recall asked for Image goes on without pictures.
    { datatypes: [eventShape.iri, ...Object.values(FILE_KINDS)], actions: ['read'] },
  ],
})

/** Where the person was and what they had typed when they went to Hypersona to allow more, so they come back to both. */
const BACK = 'recall back'
export async function allowMore(board: Pick<Board, 'leave'>) {
  await board.leave()
  const { href } = await session.start({ review: true })
  sessionStorage.setItem(BACK, JSON.stringify({ hash: location.hash, typed: [...drafts] }))
  location.href = href
}

type Rows<T> = ShallowRef<Row<T>[]>

export interface Board {
  name: string
  storage: string
  projects: Synced<Project>
  tasks: Synced<Task>
  updates: Synced<Update>
  asks: Synced<Ask>
  answers: Synced<Answer>
  decisions: Synced<Decision>
  lines: Synced<Line>
  runs: Synced<Run>
  reviews: Synced<Review>
  memories: Synced<Memory>
  rows: {
    projects: Rows<Project>, tasks: Rows<Task>, updates: Rows<Update>, asks: Rows<Ask>, answers: Rows<Answer>,
    decisions: Rows<Decision>, lines: Rows<Line>, runs: Rows<Run>, reviews: Rows<Review>, memories: ComputedRef<Row<Memory>[]>, events: Rows<Event>,
    labels: Rows<Label>, cycles: Rows<Cycle>
  }
  /** Asks that wait for the person: not answered and not closed. */
  waiting: ComputedRef<Row<Ask>[]>
  /** Tasks whose result the person has not reviewed yet. */
  toReview: ComputedRef<Row<Task>[]>
  /** How the person answers an ask, reviews a result or forgets a memory. It is written after a few seconds, so they can take it back. */
  answering: Answering
  pending: ShallowRef<number>
  live: ShallowRef<boolean>
  /** Whether the rows can be shown yet: `all` once every kind was read, `some` when a kind could not be read. */
  loaded: ShallowRef<'opening' | 'all' | 'some'>
  /** Whether what agents did was read from Hypersona since the page opened, and not only from the copy on the device. */
  caughtUp(): boolean
  /** What stands before a task's number, such as HYP in HYP-12. */
  prefix: ComputedRef<string | undefined>
  /** Whether the person's approval leaves out labels, cycles or numbers, as one from before Recall asked for them does. */
  sortingRefused: ShallowRef<boolean>
  /** Adds a task and gives its key. On a board that numbers its tasks, its number follows. */
  addTask(task: Task): string
  /** Reads an attached thing's kind and title, for the Attached list. */
  describe(iri: string): Promise<Attachment>
  /** Fetches an attached picture for the screens. It is only ever drawn, never opened as a page. */
  picture(iri: string): Promise<Drawn>
  /** Whether the person's approval leaves out pictures, as one from before Recall asked for them does. */
  picturesClosed(): Promise<boolean>
  /** Which apps wrote and last changed a stored thing, as Hypersona keeps it. Rejects when it cannot be read now, so that nobody takes that for an answer. */
  writers(resource: string): Promise<Authors>
  /** Fetches an attached thing with this persona's access, to save it. */
  download(a: Attachment): Promise<void>
  /** Writes the answers still held, before the page goes to Hypersona and comes back with another persona or approval. */
  leave(): Promise<void>
  disconnect(): Promise<void>
}

/** The key a project or task has now: one made on this device gets another once it is stored. The rows are read for that,
 * since `currentKey` alone does not tell Vue that its answer changed. */
export const keyNow = (board: Board, kind: 'projects' | 'tasks', key: string) => (board.rows[kind].value ? board[kind].currentKey(key) : key)

/** How long an answer's note stays after its write was sent or put in line. */
const NOTE_MS = 1000
/** The longest that an answer waits for Hypersona: before the page is left, and before a note of another page is written. */
const WAIT_MS = 3000
/** The SDK looks every ten seconds for writes that a closed page left on the device. */
const TAKEN_OVER_MS = 15_000
/** A page that is only hidden still runs this long after. One that is closed does not, and leaves its notes. */
const HIDDEN_MS = 500
/** Whether Hypersona refused a kind because the approval leaves it out. */
const leftOut = (error: unknown) => [403, 404].includes((error as { status?: number }).status ?? 0)
const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function open(onLost: () => void, say: (note: string) => void): Promise<Board | undefined> {
  const back = JSON.parse(sessionStorage.getItem(BACK) ?? '{}') as { hash?: string, typed?: [string, string][] }
  sessionStorage.removeItem(BACK)
  back.typed?.forEach(([what, words]) => drafts.set(what, words))
  if (new URLSearchParams(location.search).has('state')) {
    await session.complete(location.href).catch((error: unknown) => say(error instanceof OAuthError && error.code === 'access_denied'
      ? 'Access wasn’t granted. Connect again when you’re ready.' // a "no" on the consent screen leaves us signed out
      : 'Connecting didn’t work. Try again.'))
    history.replaceState(null, '', location.pathname + (back.hash ?? ''))
  }
  const connection = session.connection()
  const persona = connection && /\/p\/([^/]+)\/storage$/.exec(new URL(connection.storage).pathname)?.[1]
  if (!connection || !persona) return undefined

  const client = createClient({ base: BASE, persona: decodeURIComponent(persona), auth: session })
  const authorized = bearerFetch(session, BASE)
  const common = { onAuthRequired: onLost }
  // Each kind has the plural home the server keeps for it, and the sync also finds the ones agents put elsewhere.
  // On a device without a copy they are read in this order, two at a time: first what tells whether something waits for
  // the person, then what a list of tasks shows. The answers go before the asks, which wait for them in `waiting`.
  const answers = openSync(client, answerShape, { container: 'Answers', references: ['ask'], ...common })
  const tasks = openSync(client, taskShape, { container: 'Tasks', references: ['project'], ...common })
  const asks = openSync(client, askShape, { anywhere: true, ...common })
  const projects = openSync(client, projectShape, { container: 'Projects', ...common })
  // An approval from before Recall asked for these three does not give them. The board works without them, so they stay
  // out of `loaded`, and the task list offers to allow them.
  const numberings = openSync(client, numberingShape, { anywhere: true, ...common })
  const labels = openSync(client, labelShape, { anywhere: true, ...common })
  const cycles = openSync(client, cycleShape, { anywhere: true, ...common })
  const lines = openSync(client, lineShape, { container: 'Lines', ...common })
  const runs = openSync(client, runShape, { anywhere: true, ...common })
  const updates = openSync(client, updateShape, { container: 'Updates', references: ['task', 'project'], ...common })
  const reviews = openSync(client, reviewShape, { container: 'Reviews', references: ['run', 'task', 'comment'], ...common })
  const events = openSync(client, eventShape, { anywhere: true, ...common })
  const decisions = openSync(client, decisionShape, { container: 'Decisions', references: ['project', 'task', 'ask'], ...common })
  const memories = openFileSync(client, memoryFile, { container: 'Memories', onConflict: pickedKind, ...common })

  const sorting = [labels, cycles, numberings] as Synced<unknown>[]
  const sortingRefused = shallowRef(false)
  for (const { ready } of sorting) {
    ready.catch((error: unknown) => { if (leftOut(error)) sortingRefused.value = true })
  }

  const all = [projects, tasks, updates, asks, answers, decisions, lines, runs, reviews, memories, events] as Synced<unknown>[]
  // A thing made on this device is keyed by its address once the server has stored it (SDK 0.4.0), and the key it
  // had before keeps naming it here only. A row that points at another kind, such as a task at its project, shows the
  // key that thing has now, so every comparison in the views holds. A row Recall wrote with the earlier key is written
  // again with the address once both are stored, so agents and other devices can follow it.
  type Links = Record<string, { currentKey(key: string): string }>
  const refreshers: (() => void)[] = []
  const refreshAll = () => refreshers.forEach((refresh) => refresh())
  const rowsOf = <T>(synced: Synced<T>, links: Links = {}, writes = false): Rows<T> => {
    const rows = shallowRef<Row<T>[]>([])
    const names = Object.keys(links)
    const now = (name: string, value: unknown): unknown => {
      if (typeof value === 'string') return links[name]!.currentKey(value)
      return Array.isArray(value) ? value.map((each) => (typeof each === 'string' ? links[name]!.currentKey(each) : each)) : value
    }
    const refresh = () => {
      rows.value = (synced.rows.toArray as Row<T>[]).map((row) => {
        const data = inUtc(row.data as object)
        const held = data as Record<string, unknown>
        const changed: Record<string, unknown> = {}
        for (const name of names) {
          const value = now(name, held[name])
          if (JSON.stringify(value) !== JSON.stringify(held[name])) changed[name] = value
        }
        if (Object.keys(changed).length === 0) return data === row.data ? row : { ...row, data: data as T }
        const settled = Object.values(changed).flat().every((value) => typeof value !== 'string' || !value.startsWith('urn:uuid:'))
        if (writes && settled && row.resource !== undefined && synced.status(row.key) === 'synced') {
          queueMicrotask(() => synced.update(row.key, changed as Partial<T>))
        }
        return { ...row, data: { ...data as T, ...changed } }
      })
    }
    refreshers.push(refresh)
    synced.rows.subscribeChanges(refreshAll)
    synced.onStatus(refresh)
    // A kind that the approval leaves out never gets ready; whoever needs to know asks `ready` itself.
    void synced.ready.then(refresh, () => undefined)
    return rows
  }
  const rows = {
    projects: rowsOf(projects, { lines }, true),
    tasks: rowsOf(tasks, { project: projects, line: lines }, true),
    updates: rowsOf(updates, { task: tasks, project: projects }, true),
    asks: rowsOf(asks, { task: tasks }),
    answers: rowsOf(answers, { ask: asks }, true),
    decisions: rowsOf(decisions, { project: projects, task: tasks, ask: asks }, true),
    lines: rowsOf(lines, { context: memories }, true), runs: rowsOf(runs, { task: tasks, line: lines }),
    reviews: rowsOf(reviews, { run: runs, task: tasks, comment: updates }, true),
    memories: rowsOf(memories),
    events: rowsOf(events),
    labels: rowsOf(labels), cycles: rowsOf(cycles),
  }
  const numbers = rowsOf(numberings)
  const prefix = computed(() => numberingOf(numbers.value.map((row) => ({ resource: row.key, data: row.data })))?.data.prefix)
  const numbering = numberer(async () => takeNumber(await client.shape(numberingShape, { anywhere: true })), tasks)
  const pending = shallowRef(0)
  const live = shallowRef(false)
  const loaded = shallowRef<'opening' | 'all' | 'some'>('opening')
  void Promise.allSettled(all.map((s) => s.ready)).then((read) => { loaded.value = read.every((r) => r.status === 'fulfilled') ? 'all' : 'some' })
  // A kind that the approval leaves out is never read, so nobody waits for it.
  const byAgents = new Set([tasks, updates, asks, runs, memories] as Synced<unknown>[])
  for (const kind of byAgents) kind.ready.catch((error: unknown) => { if (leftOut(error)) byAgents.delete(kind) })
  const status = () => {
    pending.value = [...all, oldMemories].reduce((n, s) => n + s.pending(), 0)
    live.value = tasks.live
  }
  const oldMemories = clearOldMemories(client, connection.storage, Promise.allSettled(all.map((s) => s.ready)), localStorage, () => status())
  all.forEach((s) => s.onStatus(status))
  addEventListener('online', () => { [...all, ...sorting].forEach((s) => s.retryNow()); void numbering.retry(); status() })

  const isAnswered = (ask: string) => rows.answers.value.some((a) => a.data.ask === ask)
  const notes = notesIn(localStorage, connection.storage)
  /** What an answer or a review is written to. */
  const written = [answers, reviews, updates, tasks, memories]
  /** Writes what is not there yet of a review, and says whether its words are safe. */
  const writeReview = (one: Held) => {
    const key = tasks.currentKey(one.key)
    const run = one.run && runs.currentKey(one.run)
    const task = rows.tasks.value.find((t) => t.key === key)
    const mine = (row: { data: { task?: string, dateCreated: string } }) => row.data.task === key && Date.parse(row.data.dateCreated) === Date.parse(one.at ?? '')
    const said = rows.updates.value.find(mine)
    const left = reviewLeft(one, {
      waits: task?.data.status === 'Review' && lastRun(board, key)?.key === run, said: !!said, reviewed: rows.reviews.value.some(mine),
    })
    if (left && task) review(board, task, one, left, said?.key)
    return !!left || !one.typed.trim()
  }
  const write = (one: Held) => {
    notes.keep(one, true)
    // Another device can have answered in those seconds, the agent can have sent a newer result, and an agent can have
    // changed the memory.
    if (one.forget) {
      const memory = rows.memories.value.find((m) => m.key === memories.currentKey(one.key))
      if (memory && !saysTheSame(one.forget, memory.data)) return undefined
      if (memory) kept.remove(memory.key)
    } else if (one.verdict) { if (!writeReview(one)) return undefined } else if (!isAnswered(one.key)) answers.insert({ ask: one.key, text: one.text, dateCreated: one.at ?? new Date().toISOString() })
    // Stored, or refused and shown as such. The device has it a moment later, and the note is not needed any more.
    return Promise.all(written.map((s) => s.flush())).then(() => later(NOTE_MS))
  }
  const answered = answering(write, notes)
  const kept = keptMemories(memories)
  /** What the screens see. A memory that Hypersona kept needs no note, as the SDK remembers it. */
  const answeringAll: Answering = {
    ...answered,
    unsent: computed(() => {
      const still = new Set(kept.list.value.map((one) => one.key))
      return [...answered.unsent.value.filter((one) => !one.forget || !still.has(memories.currentKey(one.key))), ...kept.list.value]
    }),
    forget(one) { answered.forget(one); if (one.forget) kept.see(one.key) },
  }
  // What a page that is gone left behind. When it had begun to write, the SDK may still find that write on the device and
  // send it, so this waits until that is over: written twice, an answer would reach the agent twice.
  const adopted = shallowRef<Held[]>([])
  const adopt = async (one: Held, sent: boolean) => {
    if (one.unsent) { answered.leave(one); return }
    adopted.value = [...adopted.value, one]
    const read = one.verdict ? [...written, runs] : [one.forget ? memories : answers]
    await Promise.allSettled(read.map((s) => s.ready))
    if (sent) await later(TAKEN_OVER_MS)
    await Promise.race([Promise.allSettled(read.map((s) => s.refresh())), later(WAIT_MS)])
    const stored = answered.finish(one)
    adopted.value = adopted.value.filter((other) => other !== one)
    await stored
  }
  notes.adopt(adopt)
  // Another tab made a note: when that tab is closed, this one finishes it.
  addEventListener('storage', () => notes.adopt(adopt))
  // A page that is hidden may not come back, so what is held is written then. One that is being closed does not start a
  // write it can't finish: its notes are enough.
  document.addEventListener('visibilitychange', () => { setTimeout(() => { if (document.hidden) answered.settle() }, HIDDEN_MS) })

  // Until every answer was read, an ask that has one would stand on the person's list as if it waits.
  const answersRead = shallowRef(false)
  void Promise.allSettled([answers.ready]).then(() => { answersRead.value = true })
  const waiting = computed(() => {
    if (!answersRead.value) return []
    // Only an Answer clears an ask, or its own `closed`, which the person sees under Closed by itself. Agents may
    // write a Decision that names an ask it settles, and decidedBy is a name the client writes, so a Decision alone must
    // not take an ask off the person's list.
    const done = new Set([...rows.answers.value.map((a) => a.data.ask), ...[...answered.held.value, ...adopted.value].map((a) => a.key)])
    return rows.asks.value
      .filter((a) => !done.has(a.key) && !a.data.closed)
      .sort((a, b) => b.data.dateCreated.localeCompare(a.data.dateCreated))
  })

  const toReview = computed(() => {
    const done = new Set([...answered.held.value, ...adopted.value].map((one) => tasks.currentKey(one.key)))
    return rows.tasks.value.filter((t) => t.data.status === 'Review' && !done.has(t.key))
  })

  /** A memory is off the screens from the moment the person forgets it. */
  const known = computed(() => {
    const gone = new Set([...answered.held.value, ...adopted.value].filter((one) => one.forget).map((one) => memories.currentKey(one.key)))
    return gone.size ? rows.memories.value.filter((m) => !gone.has(m.key)) : rows.memories.value
  })

  const described = new Map<string, Promise<Attachment>>()
  const pictures = new Map<string, Promise<Drawn>>()
  let closed: Promise<boolean> | undefined
  const board: Board = {
    name: connection.name ?? 'Personal',
    storage: connection.storage,
    projects, tasks, updates, asks, answers, decisions, lines, runs, reviews, memories,
    rows: { ...rows, memories: known }, waiting, toReview, answering: answeringAll, pending, live, loaded, caughtUp: () => [...byAgents].every((kind) => kind.fresh), prefix, sortingRefused,
    addTask(task) { const { key } = tasks.insert(task); numbering.give(key); return key },
    describe(iri) {
      let found = described.get(iri)
      if (!found) {
        found = describe(authorized, iri)
        described.set(iri, found)
        // Without a connection it says nothing about the thing, so the next one to ask reads it again.
        void found.then((a) => { if (a.later) described.delete(iri) })
      }
      return found
    },
    picture(iri) {
      let found = pictures.get(iri)
      if (!found) {
        found = drawn(authorized, iri)
        pictures.set(iri, found)
        void found.then((one) => { if ('lost' in one) pictures.delete(iri) })
      }
      return found
    },
    picturesClosed() {
      // Hypersona answers a search for a kind that the approval leaves out as not found.
      closed ??= client.lws.storage(BASE, client.persona)
        .then(({ search }) => (search ? authorized(search, {
          method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/lws-query+json' }, body: JSON.stringify({ [CONFORMS_TO]: [kindOf(FILE_KINDS.Image)] }),
        }) : undefined))
        .then((response) => response?.status === 404 || response?.status === 403)
        .catch(() => { closed = undefined; return false })
      return closed
    },
    writers: (resource) => client.authors(resource),
    async download(a) {
      const response = await authorized(a.iri, { cache: 'no-store' })
      if (!response.ok) throw new Error(`Could not read ${a.title}`)
      const url = URL.createObjectURL(await response.blob())
      const link = Object.assign(document.createElement('a'), { href: url, download: a.title })
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
    async leave() {
      answered.settle()
      await Promise.race([Promise.all(written.map((s) => s.flush())), later(WAIT_MS)])
    },
    async disconnect() {
      notes.clear()
      await Promise.all([...all, ...sorting, oldMemories].map((s) => s.disconnect()))
      session.disconnect()
    },
  }
  watch(rows.projects, giveTones, { immediate: true })
  return board
}

// Words for the screens.

const SHORT_DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
export const isToday = (iso: string | undefined, now = new Date()) => !!iso && new Date(iso).toDateString() === now.toDateString()
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
export function ago(iso: string | undefined, now = Date.now()): string {
  if (!iso) return ''
  const minutes = Math.round((now - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 60 * 24 && isToday(iso)) return `${Math.round(minutes / 60)} h ago`
  if (minutes < 60 * 48) return 'yesterday'
  // One formatter for every row: making one for each took most of the time a phone needs to draw a large board.
  return SHORT_DAY.format(new Date(iso))
}


/** The column a task is in on the board. */
export type Column = 'Backlog' | 'Open' | 'Working' | 'Waiting on you' | 'Review' | 'Done'
/** What each column is called on the screens, with its colour, in the order of the board. */
export const COLUMNS: { column: Column, label: string, dot: string }[] = [
  { column: 'Backlog', label: 'Backlog', dot: 'var(--spot-slate)' },
  { column: 'Open', label: 'To do', dot: '#868e96' }, { column: 'Working', label: 'Working', dot: 'var(--sky)' },
  { column: 'Waiting on you', label: 'Waiting on you', dot: 'var(--amber)' },
  { column: 'Review', label: 'In review', dot: 'var(--violet)' }, { column: 'Done', label: 'Done', dot: 'var(--green)' },
]
/** What needs the person first, then what moves, and what is finished last: the order of the list. */
export const BY_NEED: Column[] = ['Waiting on you', 'Review', 'Working', 'Open', 'Backlog', 'Done']
/** The questions a task waits for: those about it, and those it names itself. */
export const asksOf = (task: Row<Task>, waiting: Row<Ask>[]) => waiting.filter((a) => a.data.task === task.key || task.data.waitsForAnswers?.includes(a.key))
export function column(task: Row<Task>, waiting: Row<Ask>[]): Column {
  if (task.data.status === 'Done' || task.data.status === 'Dropped') return 'Done'
  if (asksOf(task, waiting).length) return 'Waiting on you'
  if (task.data.status === 'Review') return 'Review'
  if (task.data.status === 'Claimed') return 'Working'
  return inBacklog(task.data) ? 'Backlog' : 'Open'
}

// Lines, runs and reviews.

/** What the board holds now, for the helpers that work on plain rows. */
export const snapshot = ({ rows }: Board) => ({
  tasks: rows.tasks.value, updates: rows.updates.value, asks: rows.asks.value, runs: rows.runs.value, reviews: rows.reviews.value, memories: rows.memories.value, lines: rows.lines.value,
})

/** A task's runs, oldest first. */
export const runsOf = (board: Board, task: string) => runsOn(task, board.rows.runs.value) as Row<Run>[]
/** The run a task in Review waits on: its last one. */
export const lastRun = (board: Board, task: string) => runsOf(board, task).at(-1)
export const lineOf = (board: Board, key?: string) => (key ? board.rows.lines.value.find((l) => l.key === key) : undefined)
/** The projects that use a line. */
export const projectsUsing = (board: Board, line: string) => board.rows.projects.value.filter((p) => p.data.lines?.includes(line))
/** A task's comments: the updates on it, oldest first. */
export const commentsOn = (board: Board, task: string) => board.rows.updates.value
  .filter((u) => u.data.task === task).sort((a, b) => a.data.dateCreated.localeCompare(b.data.dateCreated))
/** Whether a run passed all of its line's checks, by what the agent says. */
export function passes(run: Row<Run>, line?: Row<Line>) {
  const checks = line?.data.checks ?? []
  const passed = new Set(run.data.checksPassed ?? [])
  return { passed: checks.filter((c) => passed.has(c)).length, total: checks.length }
}

/**
 * The person's review of a task's result. Approving finishes the task. Sending back posts the comment as an update to
 * the agent, so it waits in the agent's queue, and gives the task back to that agent for its next run. A result that
 * came without a run has no `Review`, which names one.
 */
function review(board: Board, task: Row<Task>, one: Held, left: NonNullable<ReturnType<typeof reviewLeft>>, said?: string) {
  const at = one.at ?? new Date().toISOString()
  const run = board.rows.runs.value.find((r) => one.run !== undefined && r.key === board.runs.currentKey(one.run))
  const agent = run?.data.agent ?? task.data.claimedBy
  const comment = left.words ? board.updates.insert({
    text: one.typed.trim(), from: 'you', ...(agent ? { to: agent } : {}), task: task.key, dateCreated: at, ...(task.data.project ? { project: task.data.project } : {}),
  }).key : said
  if (run && left.review) board.reviews.insert({ run: run.key, task: task.key, verdict: one.verdict!, dateCreated: at, ...(comment ? { comment } : {}) })
  if (!left.task) return
  const now = new Date().toISOString()
  const result = safeLink(run?.data.link)
  board.tasks.update(task.key, one.verdict === 'Approved'
    // Finished when the person approved it, also when a later page writes it.
    ? { status: 'Done', dateModified: at, ...(result ? { result } : {}) }
    : { status: agent ? 'Claimed' : 'Open', ...(agent ? { claimedBy: agent } : {}), dateModified: now })
}

/** A steady colour per agent name, from the Recall palette. */
/** The agents people use most get the colours the designs give them; any other name gets a steady one. */
const KNOWN_AGENTS: Record<string, string> = { 'claude-code': '#e0734f', claude: '#c2410c', chatgpt: '#0f9d76', cursor: '#6366f1' }
const AGENT_COLOURS = ['#e0734f', '#c2410c', '#0f9d76', '#6366f1', '#db2777', '#0284c7']
export function colour(name: string): string {
  if (name === 'you') return '#475569'
  const known = KNOWN_AGENTS[name.toLowerCase()]
  if (known) return known
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return AGENT_COLOURS[hash % AGENT_COLOURS.length]
}

const PROJECT_TONES = ['rose', 'green', 'sky', 'amber', 'violet']
/** The colour of each project, by name. The oldest gets the one that fits its name, and a newer one that would get the same
 * takes the next that is used least, so the projects a person works on stay apart. Areas come after them. */
const given = shallowRef(new Map<string, string>())
export function giveTones(projects: { data: Project }[]) {
  const next = new Map<string, string>()
  const used = PROJECT_TONES.map(() => 0)
  const order = [...projects].sort((a, b) => Number(!!a.data.ongoing) - Number(!!b.data.ongoing) || a.data.dateCreated.localeCompare(b.data.dateCreated) || a.data.name.localeCompare(b.data.name))
  for (const { data: { name } } of order) {
    if (next.has(name)) continue
    const own = PROJECT_TONES.indexOf(hashed(name))
    const least = Math.min(...used)
    const at = PROJECT_TONES.map((_, i) => (own + i) % PROJECT_TONES.length).find((i) => used[i] === least)!
    used[at]! += 1
    next.set(name, PROJECT_TONES[at]!)
  }
  given.value = next
}
export const tone = (name: string | undefined): string => (name ? given.value.get(name) ?? hashed(name) : 'slate')
function hashed(name: string): string {
  // FNV-1a spreads short names over the tones better than a plain multiply.
  let hash = 0x811c9dc5
  for (const ch of name) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x01000193) >>> 0
  return PROJECT_TONES[hash % PROJECT_TONES.length]
}

/** The apps that read each attached kind, for the Open with menu (THU-677 will let the person pick their own). */
const APP_HOST = BASE.replace('://app.', '://')
export function openWith(a: Attachment): { name: string, line: string, href: string }[] {
  const at = (sub: string) => APP_HOST.replace('://', `://${sub}.`)
  const apps = a.kind === 'Deck' ? [{ name: 'Folio Slides', line: 'Opens decks · your default', href: `${at('slides')}/#${encodeURIComponent(a.iri)}` }]
    : a.kind === 'Document' ? [{ name: 'Folio Docs', line: 'Opens documents · your default', href: `${at('docs')}/#${encodeURIComponent(a.iri)}` }]
    : a.kind === 'Photo' ? [{ name: 'Chronicle', line: 'Shows photos on your timeline', href: `${at('chronicle')}/` }]
    : []
  return apps
}
