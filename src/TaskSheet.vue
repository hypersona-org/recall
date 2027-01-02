<script setup lang="ts">
// A task opened beside the page, or over all of it. What waits for the person stands first and opens as under For you, with
// the task one press away. Then come its status and details, its description, what it waits for, its pull requests, the
// tasks it is linked to and its activity in order (runs, comments and reviews), and at the bottom a comment.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, nextTick, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue'
import Attachments from './Attachments.vue'
import Icon from './Icon.vue'
import Markdown from './Markdown.vue'
import Pick, { type Option } from './Pick.vue'
import Priority from './Priority.vue'
import Question from './Question.vue'
import Result from './Result.vue'
import WaitsFor from './WaitsFor.vue'
import { agentsOf } from './agents'
import type { Held } from './answering'
import { choicesOf } from './choices'
import { drafts, joined } from './drafts'
import { PRIORITIES, taskNumber, whoHas } from './find'
import { askedBy, dayIn } from './foryou'
import type { TaskPriority } from './kinds/task'
import { milestonesOf, standOf } from './lanes'
import { linksIn, type Named } from './markdown'
import { MOVES, moved, planned, type MoveTo } from './moves'
import { splitQuestion } from './questions'
import { plan } from './several'
import { asksOf, CLIENT_ID, COLUMNS, ago, clock, colour, column, commentsOn, isToday, lineOf, memoryText, passes, runsOf, safeLink, snapshot, tone, type Attachment, type Board, type Task } from './store'
import { wholeDay } from './text'
import { dayOf, daysWords, dayWords, inBacklog, weekdayWords, weekWords } from './weeks'
import { useWritten } from './written'

const props = defineProps<{ board: Board, task: Row<Task> }>()
const emit = defineEmits<{ close: [], open: [string] }>()
const project = computed(() => props.board.rows.projects.value.find((p) => p.key === props.task.data.project))
const line = computed(() => lineOf(props.board, props.task.data.line))
const runs = computed(() => runsOf(props.board, props.task.key))
const run = computed(() => runs.value.at(-1))
const link = computed(() => safeLink(run.value?.data.link))
const asks = computed(() => asksOf(props.task, props.board.waiting.value))
const reviewable = computed(() => props.board.toReview.value.some((t) => t.key === props.task.key))
/** What the person looks at: a question by its key, the result, or the task. It changes only when they say so, or when it
 * does not wait any more: then it is the task, never another question in its place. */
const at = ref('task')
const full = ref(false)
const ask = computed(() => asks.value.find((a) => a.key === at.value))
const view = computed(() => (ask.value ? 'question' : at.value === 'result' && reviewable.value ? 'result' : 'task'))
const waits = computed(() => [
  ...asks.value.map(({ key, data }) => {
    const { title } = splitQuestion(data.question)
    const day = dayIn(data.neededBy)
    return { key, head: 'Waits for your answer', text: day ? askedBy(title, `by ${weekdayWords(day)}`) : title, act: 'Answer', label: `Answer: ${title}` }
  }),
  ...(reviewable.value ? [{ key: 'result', head: 'Ready for you to review', text: 'It is done when you approve the result.', act: 'Review', label: 'Review the result' }] : []),
])
const top = ref<HTMLElement>()
async function look(to: string) {
  at.value = to
  await nextTick()
  closeButton.value?.focus({ preventScroll: true })
  top.value?.querySelector('.scroll')?.scrollTo(0, 0)
  top.value?.scrollTo(0, 0)
}
function hand(answer: Held) {
  props.board.answering.give(answer)
  void look('task')
}
/** Opens it on its own page, after this one is closed. */
const openWhole = () => { const to = view.value === 'result' ? `#/review/${encodeURIComponent(props.task.key)}` : `#/you/${encodeURIComponent(at.value)}`; emit('close'); location.hash = to }
const number = computed(() => taskNumber(props.task.data.number, props.board.prefix.value))
const where = computed(() => column(props.task, props.board.waiting.value))
/** Where it stands on the board, whether or not it waits for an answer. */
const stand = computed(() => (inBacklog(props.task.data) ? 'Backlog' : standOf(props.task.data)))
/** The status as five steps. Only a result brings a task in review, and its own review takes it out again. */
const STEPS = [...MOVES.slice(0, 3), { to: 'Review' as const, label: 'In review', dot: 'var(--violet)' }, ...MOVES.slice(3)]
/** The same moves as dragging a card, for touch and the keyboard. */
const move = (to: MoveTo) => { if (to !== stand.value) props.board.tasks.update(props.task.key, moved(to, new Date(), props.task.data, planning.value)) }
/** Off hold it goes back to its week, or to the backlog when it has none or that one is over. */
const hold = (on: boolean) => change({ onHold: on || undefined, readiness: on || !cycle.value || cycle.value.data.ends < dayOf(new Date()) ? 'Backlog' : undefined })

// The details, each a chip that opens what it can be set to.
const { labels, cycles, agents, projects, planning } = choicesOf(props.board)
const change = (patch: Partial<Task>) => props.board.tasks.update(props.task.key, { ...patch, dateModified: new Date().toISOString() })
const who = computed(() => whoHas(props.task.data))
const nameOf = (name: string | undefined) => (name === 'you' ? 'You' : name ?? 'Any agent')
/** A result that waits for a review stays with who made it, and so does what is done. */
const canGive = computed(() => stand.value !== 'Review' && stand.value !== 'Done')
const priorities = computed((): Option<TaskPriority | undefined>[] => [...PRIORITIES, undefined].map((value) => ({ name: value ?? 'No priority', value, on: props.task.data.priority === value })))
const people = computed((): Option<string | undefined>[] => ['you', ...agents.value, undefined].map((value) => ({ name: nameOf(value), value, on: who.value === value })))
const cycle = computed(() => props.board.rows.cycles.value.find((c) => c.key === props.task.data.cycle))
const cycleOptions = computed((): Option<string | undefined>[] => [
  ...cycles.value.map((c) => ({ name: c.data.name, value: c.key, on: c.key === props.task.data.cycle, side: c.now ? 'now' : undefined })),
  { name: 'No week', value: undefined, on: !props.task.data.cycle },
])
const projectOptions = computed((): Option<string | undefined>[] => [
  ...projects.value.filter(({ key, data }) => data.stage !== 'Finished' || key === props.task.data.project).map(({ key, data }) => ({ name: data.name, value: key, on: key === props.task.data.project, dot: `var(--spot-${tone(data.name)})`, side: data.ongoing ? 'area' : undefined })),
  { name: 'No project', value: undefined, on: !project.value },
])
/** A milestone is one of a project, so another project takes it off. */
const setProject = (to: string | undefined) => { if (to !== props.task.data.project) change({ project: to, milestone: undefined }) }
const milestones = computed(() => (project.value ? milestonesOf(project.value.data) : []))
const milestone = computed(() => milestones.value.find((one) => one.key === props.task.data.milestone))
const milestoneOptions = computed((): Option<string | undefined>[] => [
  ...milestones.value.map((one) => ({ name: one.name, value: one.key, on: one === milestone.value, side: one.due ? daysWords(one.starts, one.due) : undefined })),
  { name: 'No milestone', value: undefined, on: !milestone.value },
])
/** When the agent that has it was last heard, on this or any other task. */
const heard = computed(() => {
  const last = who.value && who.value !== 'you' ? agentsOf(snapshot(props.board), [], []).find(({ name }) => name === who.value)?.last : undefined
  return last && `last heard ${isToday(last) ? clock(last) : dayWords(last, true)}`
})
const labelOptions = computed((): Option<string>[] => labels.value.map((l) => ({ name: l.data.name, value: l.key, dot: `var(--${tone(l.data.name)})`, on: !!props.task.data.labels?.includes(l.key) })))
function give(to: string | undefined) {
  const [step] = plan([props.task], () => where.value, { what: 'give', to }, new Date(), planning.value).steps
  if (step) props.board.tasks.update(step.key, step.patch)
}
function toggleLabel(key: string) {
  const now = props.task.data.labels ?? []
  const next = now.includes(key) ? now.filter((l) => l !== key) : [...now, key]
  change({ labels: next.length ? next : undefined })
}
const dueDay = computed(() => props.task.data.due?.slice(0, 10))
/** Whether it took the date. */
function setDue(event: Event) {
  const day = wholeDay((event.target as HTMLInputElement).value)
  if (!day) return false
  change({ due: new Date(day).toISOString() })
  return true
}

/** The tasks this one is linked to, from both sides, because a link is written on one of the two. */
const linked = computed(() => {
  const { key, data } = props.task
  const all = props.board.rows.tasks.value
  const named = (how: string, keys: string[] | undefined) => (keys ?? []).flatMap((k) => all.filter((t) => t.key === k).map((task) => ({ how, task })))
  const naming = (how: string, field: 'blockedBy' | 'related') => all.filter((t) => t.data[field]?.includes(key)).map((task) => ({ how, task }))
  const related = [...named('Related', data.related), ...naming('Related', 'related')]
  return [...naming('Holds up', 'blockedBy'), ...related.filter((one, i) => related.findIndex((r) => r.task.key === one.task.key) === i)]
    .map(({ how, task }) => ({ how, task, dot: COLUMNS.find((c) => c.column === column(task, props.board.waiting.value))!.dot }))
})
const pulls = computed(() => (props.task.data.pullRequests ?? []).map(safeLink).filter((url): url is string => !!url))
const checks = computed(() => line.value?.data.checks ?? [])
const tab = ref<'activity' | 'how' | 'attached'>('activity')

// Context: the line's references and the project's spec, described by a HEAD request each.
const context = ref<Attachment[]>([])
watchEffect(async () => {
  const iris = [...new Set([project.value?.data.spec, ...(line.value?.data.context ?? [])].filter((i): i is string => !!i))]
  context.value = await Promise.all(iris.map((iri) => props.board.describe(iri)))
})
/** What is attached to the task, under the name its description gives it. */
const attached = computed((): Named[] => {
  const names = new Map(linksIn(props.task.data.description ?? '').map((l) => [l.href, l.name]))
  return [...new Set(props.task.data.attachments ?? [])].map((href) => ({ href, name: names.get(href) }))
})
const picture = ref<number>()
const memoryTitle = (a: Attachment) => {
  const m = props.board.rows.memories.value.find((r) => r.key === a.iri)
  return m ? memoryText(m.data.body).title.slice(0, 32) : a.title
}

type Entry = { at: string, kind: 'event' | 'run' | 'comment', who: string, text: string, key: string, tag?: [string, string], extra?: { passed: number, total: number }, link?: string }
const sentBack = computed(() => new Map(props.board.rows.reviews.value.filter((r) => r.data.task === props.task.key).map((r) => [r.data.comment ?? r.key, r])))
const activity = computed<Entry[]>(() => {
  const t = props.task.data
  const out: Entry[] = [{ at: t.dateCreated, kind: 'event', who: t.from, key: 'made', text: t.from === 'you' ? 'You added this' : `${t.from} added this` }]
  runs.value.forEach((r, i) => {
    if (i === 0) out.push({ at: r.data.started, kind: 'event', who: r.data.agent, key: `took-${r.key}`, text: `${r.data.agent} took it${line.value ? ' from the line' : ''}` })
    if (r.data.outcome !== 'Running' || r.data.summary) {
      out.push({ at: r.data.ended ?? r.data.started, kind: 'run', who: r.data.agent, key: r.key, text: r.data.summary ?? 'Working on it.',
        tag: [`Run ${i + 1}`, r.data.outcome === 'Failed' ? 'rose' : 'amber'], extra: checks.value.length ? passes(r, line.value) : undefined, link: safeLink(r.data.link) })
    }
  })
  for (const c of commentsOn(props.board, props.task.key)) {
    const verdict = sentBack.value.get(c.key)?.data.verdict
    out.push({ at: c.data.dateCreated, kind: 'comment', who: c.data.from, key: c.key, text: c.data.text, tag: verdict === 'SentBack' ? ['Sent back', 'rose'] : undefined })
  }
  for (const r of props.board.rows.reviews.value.filter((r) => r.data.task === props.task.key && r.data.verdict === 'Approved')) {
    out.push({ at: r.data.dateCreated, kind: 'event', who: 'you', key: r.key, text: 'You approved the result' })
  }
  return out.sort((a, b) => a.at.localeCompare(b.at))
})
const when = (iso: string) => { const past = ago(iso); return past.endsWith('ago') || past === 'just now' ? past : `${past}, ${clock(iso)}` }

// An agent can sign a comment as the person. Hypersona knows through which app each was written, so the card asks it for
// what is signed as the person, and says so when that was another app.
const signed = computed(() => [
  ...(props.task.data.from === 'you' && props.task.resource ? [{ key: 'made', resource: props.task.resource, text: '', madeOnly: true }] : []),
  ...commentsOn(props.board, props.task.key).flatMap((c) => (c.data.from === 'you' && c.resource ? [{ key: c.key, resource: c.resource, text: c.data.text }] : [])),
])
const written = useWritten(props.board.writers, CLIENT_ID, signed)
/** Who an entry is from, as far as Hypersona can tell. */
const writer = (e: Entry) => written.value.get(e.key)?.by ?? e.who
const isYou = (e: Entry) => writer(e) === 'you'

// A comment on the task. It goes to the agent that has the task, so it waits in that agent's queue.
const comment = ref(drafts.get(props.task.key) ?? '')
watch(comment, (text) => { if (text) drafts.set(props.task.key, text); else drafts.delete(props.task.key) })
// A question can close, or get its answer elsewhere, while the person writes on it. Their words then stand here to send.
const unsent = ref(false)
watch(ask, (now, before) => {
  const words = before && !now && drafts.get(before.key)
  if (!words) return
  comment.value = joined(words, comment.value)
  drafts.delete(before.key)
  unsent.value = true
})
const to = computed(() => (who.value === 'you' ? undefined : who.value))
const field = ref<HTMLTextAreaElement>()
const end = ref<HTMLElement>()
async function send() {
  const text = comment.value.trim()
  if (!text) return
  const { key, data } = props.task
  props.board.updates.insert({ text, from: 'you', task: key, dateCreated: new Date().toISOString(), ...(to.value ? { to: to.value } : {}), ...(data.project ? { project: data.project } : {}) })
  comment.value = ''
  unsent.value = false
  tab.value = 'activity'
  await nextTick()
  end.value?.scrollIntoView({ block: 'end' })
}
/** The field grows with what is written in it. */
const grow = () => { const el = field.value; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px` } }
watch(comment, grow, { flush: 'post' })

const spot = (name: string) => `var(--spot-${tone(name)})`
const linkLabel = (url: string) => { const pr = /\/pull\/(\d+)/.exec(url)?.[1]; return pr ? `#${pr}` : url.replace(/^https?:\/\//, '').slice(0, 40) }
const isGitHub = (url: string) => /^https:\/\/(www\.)?github\.com\//.test(url)
// A window over the card, such as the search, closes first.
const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) emit('close') }
// The card opens at the end of the page, so the focus moves into it: Tab reaches its status next.
const closeButton = ref<HTMLButtonElement>()
onMounted(() => { grow(); addEventListener('keydown', key); closeButton.value?.focus({ preventScroll: true }) })
onUnmounted(() => removeEventListener('keydown', key))
const KIND_ICON: Record<string, string> = { Document: '▤', Deck: '▭', Photo: '◐' }
</script>

<template>
  <!-- It takes the focus when it is pressed, so the keys of an open question work from anywhere in it. -->
  <aside ref="top" class="sheet" :class="{ full }" role="dialog" aria-modal="false" :aria-label="task.data.name" tabindex="-1">
    <div class="crumbs">
      <span class="grow cut">{{ [number, view === 'question' ? 'Question' : view === 'result' ? 'Result' : project?.data.name ?? 'No project'].filter(Boolean).join(' · ') }}</span>
      <button v-if="view !== 'task'" class="whole" type="button" @click="openWhole">Open in For you</button>
      <button v-else class="whole wide-only" type="button" :aria-pressed="full" @click="full = !full">{{ full ? 'Open beside' : 'Open full' }}</button>
      <button ref="closeButton" class="close" type="button" aria-label="Close" @click="emit('close')"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg></button>
    </div>
    <div v-if="view !== 'task'" class="scroll whole-one">
      <section v-if="ask" aria-label="Question"><Question :key="ask.key" :board="board" :ask="ask" keys history @give="hand" @task="emit('open', $event)" /></section>
      <section v-else aria-label="Result"><Result :board="board" :task="task" keys @give="hand" @task="emit('open', $event)" /></section>
      <h2>The task</h2>
      <div class="ways"><button type="button" @click="look('task')"><Priority :priority="task.data.priority" /><span class="number">{{ number }}</span><span class="grow">{{ task.data.name }}</span><Icon name="next" :size="16" /></button></div>
    </div>
    <template v-else>
    <header class="head">
      <h2>{{ task.data.name }}</h2>
      <div v-if="waits.length" class="waits" role="group" aria-label="Waits for you">
        <div v-for="w in waits" :key="w.key"><Icon name="you" /><span class="grow"><b>{{ w.head }}</b>{{ w.text }}</span><button class="primary" type="button" :aria-label="w.label" @click="look(w.key)">{{ w.act }}</button></div>
      </div>
      <p v-if="task.data.onHold && stand === 'Backlog'" class="hold"><Icon name="moon" /><span class="grow">On hold, no agent picks it up</span><button class="ghost" type="button" @click="hold(false)">Take off hold</button></p>
      <dl class="props">
        <template v-if="stand !== 'Review'">
          <dt class="status-label">Status</dt>
          <dd class="status-row">
            <fieldset class="segment light status">
              <legend class="sr-only">Status</legend>
              <template v-for="m in STEPS" :key="m.to">
                <button v-if="m.to !== 'Review'" type="button" :aria-pressed="stand === m.to" @click="move(m.to)">{{ m.label }}</button>
                <span v-else title="A task comes here when an agent hands in a result">{{ m.label }}</span>
              </template>
            </fieldset>
          </dd>
        </template>
        <dt>Project</dt>
        <dd>
          <Pick plain label="Project" :now="project?.data.name" :options="projectOptions" @pick="setProject"><i v-if="project" class="dot square" :style="{ background: spot(project.data.name) }"></i><span class="cut">{{ project?.data.name ?? 'None' }}</span></Pick>
          <template v-if="milestones.length"><span class="muted" aria-hidden="true">·</span>
            <Pick plain class="milestone" label="Milestone" :now="milestone?.name" :options="milestoneOptions" @pick="change({ milestone: $event })"><Icon name="flag" :size="16" /><span class="cut">{{ milestone ? `${milestone.name}${milestone.due ? `, ${daysWords(milestone.starts, milestone.due, true)}` : ''}` : 'No milestone' }}</span></Pick>
          </template>
        </dd>
        <template v-if="cycles.length"><dt>Week</dt><dd><Pick plain label="Week" :now="cycle && weekWords(cycle, true)" :options="cycleOptions" @pick="change(planned(task.data, $event))">{{ cycle ? weekWords(cycle, true) : 'None' }}</Pick></dd></template>
        <dt>Priority</dt><dd><Pick plain label="Priority" :now="task.data.priority" :options="priorities" @pick="change({ priority: $event })"><Priority :priority="task.data.priority" aria-hidden="true" />{{ task.data.priority ?? 'None' }}</Pick></dd>
        <template v-if="canGive || who">
          <dt>{{ who === 'you' ? 'Who' : 'Agent' }}</dt>
          <dd>
            <Pick v-if="canGive" plain label="Who does it" :now="nameOf(who)" :options="people" @pick="give"><span v-if="who" class="face" :class="{ me: who === 'you' }" :style="who === 'you' ? {} : { background: colour(who) }"></span><span class="cut">{{ nameOf(who) }}</span></Pick>
            <span v-else-if="who" class="still"><span class="face" :class="{ me: who === 'you' }" :style="who === 'you' ? {} : { background: colour(who) }"></span><span class="cut">{{ nameOf(who) }}</span></span>
            <small v-if="heard" class="muted">{{ heard }}</small>
          </dd>
        </template>
        <template v-if="dueDay">
          <dt>Due</dt>
          <dd><Pick plain label="Due date" :now="dayWords(dueDay)" :options="[]">{{ weekdayWords(dueDay) }}
            <template #more="{ close }"><label class="date">Due date<input type="date" max="2999-12-31" :value="dueDay" @change="setDue($event)" /></label><button type="button" @click="change({ due: undefined }); close()">No due date</button></template>
          </Pick></dd>
        </template>
        <dt>Labels</dt>
        <dd class="wrap">
          <Pick v-for="l in labelOptions.filter((o) => o.on)" :key="l.value" label="Label" :now="l.name" :options="labelOptions" @pick="toggleLabel"><i class="dot" :style="{ background: l.dot }"></i><span class="cut">{{ l.name }}</span></Pick>
          <Pick label="Add a label or a date" :plain="!task.data.labels?.length" :small="!!task.data.labels?.length" :options="labelOptions.filter((o) => !o.on)" @pick="toggleLabel">{{ task.data.labels?.length ? '＋' : 'None' }}
            <template v-if="!dueDay" #more="{ close }"><label class="date">Due date<input type="date" max="2999-12-31" @change="setDue($event) && close()" /></label></template>
          </Pick>
        </dd>
        <template v-if="link && !reviewable && !pulls.includes(link)"><dt>Result</dt><dd><a class="result-link" :href="link" target="_blank" rel="noopener"><b>{{ linkLabel(link) }}</b><span class="open">{{ isGitHub(link) ? 'Open with GitHub' : 'Open' }}</span></a></dd></template>
      </dl>
    </header>
    <div class="scroll">
    <section v-if="task.data.description" class="about" aria-label="Description"><Markdown :text="task.data.description" /></section>
    <div class="parts">
      <WaitsFor :board="board" :task="task" @open="emit('open', $event)" @answer="look" />
      <section v-if="pulls.length" aria-label="Pull requests">
        <h3>Pull requests</h3>
        <div class="links"><a v-for="url in pulls" :key="url" :href="url" target="_blank" rel="noopener noreferrer"><Icon name="pull" /><span class="grow cut">{{ linkLabel(url) }}</span><small>{{ isGitHub(url) ? 'Open on GitHub' : 'Open' }}</small></a></div>
      </section>
      <section v-if="linked.length" aria-label="Linked">
        <h3>Linked</h3>
        <div class="links"><button v-for="l in linked" :key="l.how + l.task.key" type="button" @click="emit('open', l.task.key)"><i class="dot" :style="{ background: l.dot }"></i><span class="muted">{{ taskNumber(l.task.data.number, board.prefix.value) }}</span><span class="grow cut">{{ l.task.data.name }}</span><small>{{ l.how }}</small></button></div>
      </section>
      <button v-if="stand === 'Backlog' && !task.data.onHold" class="quiet" type="button" @click="hold(true)"><Icon name="moon" :size="16" />Put on hold, so no agent picks it up</button>
    </div>
    <nav class="tabs-row" aria-label="Card">
      <button type="button" :aria-pressed="tab === 'activity'" @click="tab = 'activity'">Activity</button>
      <button v-if="line" type="button" :aria-pressed="tab === 'how'" @click="tab = 'how'">How it is done</button>
      <button type="button" :aria-pressed="tab === 'attached'" @click="tab = 'attached'">Attachments {{ attached.length || '' }}</button>
    </nav>
    <div class="body">
      <template v-if="tab === 'activity'">
        <div v-for="e in activity" :key="e.key" :class="e.kind === 'event' ? 'event' : 'entry'">
          <template v-if="e.kind === 'event'">
            <span class="face small" :class="{ me: isYou(e) }" :style="isYou(e) ? {} : { background: colour(writer(e)) }">{{ isYou(e) ? board.name[0] : '' }}</span>
            <span class="grow muted">{{ e.text }}<span v-if="written.get(e.key)" class="odd">Signed as you, but {{ written.get(e.key)!.how }} by {{ writer(e) }}</span></span><span class="time">{{ when(e.at) }}</span>
          </template>
          <template v-else>
            <span class="face" :class="{ me: isYou(e) }" :style="isYou(e) ? {} : { background: colour(writer(e)) }">{{ isYou(e) ? board.name[0] : '' }}</span>
            <div class="grow">
              <span class="meta"><b>{{ nameOf(writer(e)) }}</b><span v-if="e.tag" class="badge" :class="`t-${e.tag[1]}`">{{ e.tag[0] }}</span><span class="grow"></span><span class="time">{{ when(e.at) }}</span></span>
              <span v-if="written.get(e.key)" class="odd"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2l6.3 11.2H1.7zM8 6.6v3M8 11.6v.1" /></svg>Signed as you, but {{ written.get(e.key)!.how }} by {{ writer(e) }}</span>
              <div class="bubble" :class="{ mine: isYou(e) }">
                <Markdown :text="e.text" />
                <small v-if="e.extra" :class="e.extra.passed === e.extra.total ? 'ok' : 'bad'">{{ e.extra.passed === e.extra.total ? '✓' : '✕' }} {{ e.extra.passed }} of {{ e.extra.total }} checks from the line pass</small>
              </div>
            </div>
          </template>
        </div>
        <i ref="end"></i>
      </template>
      <div v-else-if="tab === 'how' && line" class="how">
        <p class="from-line"><a class="line-chip" :href="`#/line/${encodeURIComponent(line.key)}`">≡ {{ line.data.name }}</a><span class="muted">version {{ line.data.revision ?? 1 }}</span></p>
        <p v-if="context.length" class="context"><span class="muted">Read first</span><span v-for="c in context" :key="c.iri" class="ref"><span aria-hidden="true">{{ KIND_ICON[c.kind ?? ''] ?? '◇' }}</span>{{ memoryTitle(c) }}</span></p>
        <p v-if="line.data.purpose" class="muted">{{ line.data.purpose }}</p>
        <Markdown :text="line.data.instructions ?? 'No steps written yet.'" />
      </div>
      <div v-else class="how">
        <Attachments v-if="attached.length" what="task" v-model:open="picture" :board="board" :links="attached" :text="task.data.description ?? ''" :title="task.data.name" @task="emit('open', $event)" />
        <p v-if="!line && context.length" class="context"><span class="muted">Read first</span><span v-for="c in context" :key="c.iri" class="ref"><span aria-hidden="true">{{ KIND_ICON[c.kind ?? ''] ?? '◇' }}</span>{{ memoryTitle(c) }}</span></p>
        <p v-if="!attached.length" class="muted">Nothing attached to this task.</p>
      </div>
    </div>
    </div>
    <footer class="dock say">
      <p v-if="unsent" class="unsent" role="status">That question does not wait any more, so your words were not sent. They stand here to send as a comment.</p>
      <form @submit.prevent="send">
        <textarea ref="field" v-model="comment" rows="1" :placeholder="to ? `Write to ${to}` : 'Write a comment'" aria-label="Comment" @keydown.meta.enter.prevent="send" @keydown.ctrl.enter.prevent="send"></textarea>
        <button class="primary go" type="submit" aria-label="Send" :disabled="!comment.trim()"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V3M4 7l4-4 4 4" /></svg></button>
      </form>
    </footer>
    </template>
  </aside>
</template>

<style scoped>
.sheet { position: fixed; z-index: 30; top: 0; right: 0; bottom: 0; width: min(680px, calc(100vw - 96px)); display: flex; flex-direction: column;
  background: var(--card); border-left: 1px solid var(--line); box-shadow: -24px 0 60px -20px rgb(23 16 47 / 0.28); overflow: clip; }
@media (max-width: 1500px) { .sheet { width: min(600px, calc(100vw - 96px)); } }
.sheet.full { width: calc(100vw - 248px); }
@media (max-width: 1500px) { .sheet.full { width: calc(100vw - 220px); } }
@media (max-width: 1000px) { .sheet.full { width: calc(100vw - 64px); } }
.sheet.full .scroll > *, .sheet.full .head, .sheet.full .say form { width: 100%; max-width: 880px; margin-inline: auto; box-sizing: border-box; }
.sheet:focus { outline: 0; }
.crumbs { flex: none; display: flex; gap: 8px; align-items: center; height: 72px; padding: 0 20px 0 28px; border-bottom: 1px solid var(--line); background: var(--card); color: var(--muted); font-size: 13.5px; line-height: 20px; }
.crumbs button { height: 36px; border: 0; border-radius: 10px; background: none; color: var(--muted); font-weight: 600; cursor: pointer; }
.crumbs button:hover { background: var(--tint); color: var(--fg); }
.whole { padding: 0 12px; }
.close { width: 36px; padding: 0; display: grid; place-items: center; }
.head { padding: 24px 28px 16px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.whole-one { padding: 28px 28px 48px; }
.whole-one > h2 { margin: 36px 0 14px; font-size: 18px; line-height: 26px; letter-spacing: -0.012em; }
/* Rows that lead from the task to what waits, and back. */
.ways { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
.ways button { display: flex; gap: 12px; align-items: center; width: 100%; min-height: 52px; padding: 10px 16px; border: 0; background: none; font-weight: 500; line-height: 22px; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.ways button + button { border-top: 1px solid var(--line); }
.ways button:hover { background: var(--tint); }
.ways .number { color: var(--muted); font-size: 13.5px; font-weight: 400; white-space: nowrap; }
.ways svg:last-child { flex: none; color: var(--muted); }
.waits { display: grid; gap: 8px; }
.waits > div { display: flex; gap: 14px; align-items: center; padding: 14px 12px 14px 18px; border-radius: 12px; background: var(--amber-soft); color: var(--amber); line-height: 22px; overflow-wrap: anywhere; }
.waits b { display: block; font-weight: 600; }
.waits svg { flex: none; }
.waits button { flex: none; height: 40px; }
.hold { display: flex; gap: 14px; align-items: center; margin: 0; padding: 10px 12px 10px 18px; border-radius: 12px; background: var(--soft); }
.hold svg { flex: none; color: var(--muted); }
.status { margin: 0; min-width: 0; background: var(--soft); border: 0; padding: 3px; border-radius: 12px; }
.status button, .status span { display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 12px; font-size: 15px; white-space: nowrap; color: var(--muted); }
.status [aria-pressed='true'] { color: var(--fg); }
.status span { cursor: default; }
h2 { font: 600 24px/32px var(--sans); letter-spacing: -0.022em; text-wrap: balance; overflow-wrap: anywhere; }
.props { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 2px 8px; margin: 4px 0 0; font-size: 15px; align-items: center; }
.props dt, .props dd { min-height: 32px; }
.props dt { display: flex; align-items: center; }
.props .status-row { margin-bottom: 6px; }
.props dt { color: var(--muted); }
.props dd { margin: 0; display: flex; gap: 6px; align-items: center; min-width: 0; }
.props .wrap { flex-wrap: wrap; }
.props .face { width: 20px; height: 20px; }
.line-chip { display: inline-flex; gap: 5px; align-items: center; height: 20px; padding: 0 8px; border-radius: 999px; background: var(--sky-soft); color: var(--sky); font-size: 13.5px; font-weight: 500; text-decoration: none; }
.ref { display: inline-flex; gap: 5px; align-items: center; height: 20px; padding: 0 8px; border-radius: 999px; background: var(--soft); font-size: 13.5px; font-weight: 500; white-space: nowrap; }
.ref span { color: var(--muted); }
.result-link { display: inline-flex; gap: 8px; align-items: center; padding: 3px 8px; border: 1px solid var(--line); border-radius: 8px; text-decoration: none; }
.result-link .open { color: var(--sky); font-weight: 500; font-size: 13.5px; }
.tabs-row { display: flex; gap: 18px; padding: 0 28px; border-bottom: 1px solid #efedf3; }
.tabs-row button { border: 0; background: none; padding: 8px 0 9px; color: var(--muted); font-size: 13.5px; cursor: pointer; border-bottom: 2px solid transparent; }
.tabs-row [aria-pressed='true'] { color: var(--fg); font-weight: 600; border-color: var(--primary); }
.scroll { flex: 1; overflow-y: auto; overscroll-behavior: contain; }
.dot { width: 8px; height: 8px; border-radius: 50%; flex: none; background: #868e96; }
.still { max-width: 100%; box-sizing: border-box; display: inline-flex; gap: 7px; align-items: center; height: 30px; padding: 0 6px; font-size: 13.5px; }
.date { display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 8px 12px; font-size: 13.5px; }
.date input { border: 1px solid var(--line); border-radius: 9px; background: none; padding: 4px 8px; }
.about { padding: 4px 28px 20px; font-size: 15px; line-height: 1.6; }
.parts { display: grid; grid-template-columns: minmax(0, 1fr); gap: 32px; padding: 0 28px 28px; }
.parts h3 { margin: 0 0 14px; font: 600 18px/26px var(--sans); letter-spacing: -0.012em; }
.links { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
.links > * { display: flex; gap: 14px; align-items: center; width: 100%; box-sizing: border-box; min-height: 52px; padding: 10px 16px; border: 0; background: none; color: inherit; font: inherit; font-weight: 500; text-align: left; text-decoration: none; cursor: pointer; }
.links > * + * { border-top: 1px solid var(--line); }
.links > :hover { background: var(--tint); }
.links small { flex: none; color: var(--muted); font-size: 13.5px; font-weight: 400; }
.links .muted { font-weight: 400; white-space: nowrap; }
.links svg { flex: none; }
.dot.square { border-radius: 3px; }
.quiet { justify-self: start; display: inline-flex; gap: 8px; align-items: center; min-height: 36px; margin: -8px 0 0 -10px; padding: 0 10px; border: 0; border-radius: 10px; background: none; color: var(--muted); font: inherit; cursor: pointer; }
.quiet:hover { background: var(--tint); color: var(--fg); }
.context { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 13.5px; }
.from-line { display: flex; gap: 8px; align-items: center; font-size: 13.5px; }
.odd { display: flex; gap: 6px; align-items: center; margin: -2px 0 8px; font-size: 13.5px; font-weight: 500; color: var(--amber); }
.event .odd { margin: 2px 0 0; }
.say { padding: 12px 16px 16px; }
.unsent { margin: 0 0 10px; font-size: 13.5px; line-height: 20px; color: var(--muted); }
.say form { display: flex; gap: 8px; align-items: flex-end; padding: 6px 6px 6px 16px; border: 1px solid var(--line); border-radius: 20px; background: var(--card); }
.say form:focus-within { border-color: #b9b2d6; }
.say textarea { flex: 1; min-width: 0; border: 0; outline: 0; resize: none; background: none; font: inherit; font-size: 15px; line-height: 1.5; padding: 7px 0; max-height: 160px; color: var(--fg); }
.go { width: 36px; height: 36px; padding: 0; border-radius: 50%; display: grid; place-items: center; flex: none; }
.go:disabled { opacity: 0.25; }
.body { padding: 24px 28px 30px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 30px; align-content: start; }
.event { display: flex; gap: 8px; align-items: center; font-size: 13.5px; }
.entry { display: flex; gap: 10px; align-items: flex-start; }
.face.small { width: 20px; height: 20px; }
.entry .face { width: 26px; height: 26px; }
.time { color: var(--muted); font-size: 13.5px; }
.meta { display: flex; gap: 6px; align-items: center; font-size: 13.5px; margin-bottom: 8px; }
.meta b { font-weight: 600; min-width: 0; overflow-wrap: anywhere; }
.entry > .grow { min-width: 0; }
.bubble { display: grid; gap: 10px; padding: 14px 16px; border-radius: 12px; background: #f8f7fa; font-size: 13.5px; line-height: 1.55; }
.bubble.mine { background: var(--violet-soft); }
.bubble small { font-size: 13.5px; font-weight: 500; }
.ok { color: var(--green); } .bad { color: #c92a2a; }
.how p { margin: 0; }
.dock { border-top: 1px solid #efedf3; background: #fcfbfe; padding: 16px 28px 20px; display: grid; gap: 12px; }
@media (min-width: 761px) and (max-height: 639px) {
  /* In a low window, such as a phone held sideways, the whole card scrolls: its top alone can fill it. */
  .sheet { display: block; overflow-y: auto; overscroll-behavior: contain; }
  .scroll { overflow: visible; }
}
@media (max-width: 760px) {
  /* On a phone the whole card scrolls as one page, the review last, so the activity is not squeezed. */
  .sheet, .sheet.full { inset: 0; width: auto; border-radius: 0; top: 0; padding-top: env(safe-area-inset-top); z-index: 40; display: block; overflow-y: auto; }
  .scroll { overflow: visible; }
  .crumbs { position: sticky; z-index: 3; top: calc(-1 * env(safe-area-inset-top)); height: 60px; padding: 0 8px 0 16px; }
  .whole-one { padding: 20px 16px calc(env(safe-area-inset-bottom) + 40px); }
  .whole.wide-only { display: none; }
  .still { height: 36px; font-size: 13.5px; }
  .about { padding: 4px 18px 18px; }
  .parts { padding: 0 18px 24px; }
  .props dt, .props dd { min-height: 40px; }
  .props dt { align-self: start; }
  .milestone { flex-basis: 100%; }
  .props dd { flex-wrap: wrap; row-gap: 0; }
  .props dd > .muted[aria-hidden] { display: none; }
  .dock { padding-bottom: calc(env(safe-area-inset-bottom) + 24px); }
  .head, .body, .dock { padding-left: 18px; padding-right: 18px; }
  .tabs-row { padding: 0 18px; }
  /* The comment stays at hand while the card scrolls. A field with smaller text makes a phone zoom in. */
  .dock.say { position: sticky; z-index: 2; bottom: 0; padding: 12px 16px calc(env(safe-area-inset-bottom) + 16px); background: rgb(252 251 254 / 0.94); }
  .say textarea { font-size: 16px; }
  /* The five steps fill the row, each wide enough for a thumb. */
  .props .status-label { display: none; }
  .status-row { grid-column: 1 / -1; }
  .status { flex: 1; }
  .status button, .status span { flex: 1 1 auto; height: 44px; padding: 0 4px; font-size: 13.5px; }
}
</style>
