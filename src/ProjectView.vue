<script setup lang="ts">
// A project: what the person wants, how far it is, its milestones with their tasks, and beside them its dates, who works
// on it, what waits for the person and the latest. An area never ends, so it has its open tasks and its projects instead.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, nextTick, ref, watch, watchEffect } from 'vue'
import Acts, { type Act } from './Acts.vue'
import Choose from './Choose.vue'
import Compose, { type Making } from './Compose.vue'
import Icon from './Icon.vue'
import Markdown from './Markdown.vue'
import PageBar from './PageBar.vue'
import TaskRows from './TaskRows.vue'
import { useAround } from './around'
import { noFilters, whoHas } from './find'
import { filters, part, week, words } from './finding'
import { ORDERS, askedBy, dayIn, questionItems, untilDay } from './foryou'
import { byEnd, endOf, endWords, milestonesOf, progressOf, type Milestone } from './lanes'
import { opened } from './opened'
import { splitQuestion } from './questions'
import { SIGNS } from './signs'
import { ago, clock, colour, isToday, openWith, safeLink, snapshot, tone, type Attachment, type Board, type Project, type Task } from './store'
import { momentsOf, type Moment } from './timeline'
import { dayOf, daysWords, dayWords, weekdayWords } from './weeks'

const props = defineProps<{ board: Board, projectKey: string }>()
const { rows } = props.board
const { every, signs, today } = useAround(props.board)
const project = computed(() => rows.projects.value.find((p) => p.key === props.board.projects.currentKey(props.projectKey)))
// The key the project has now: its address once it is stored, also when the link still names the key from before.
const here = computed(() => project.value?.key ?? props.projectKey)
const isArea = computed(() => !!project.value?.data.ongoing)
const spot = computed(() => `var(--spot-${tone(project.value?.data.name)})`)
const change = (patch: Partial<Project>) => project.value && props.board.projects.update(project.value.key, { ...patch, dateModified: new Date().toISOString() })
const wanted = computed(() => {
  const said = project.value?.data.description
  return said ? splitQuestion(said) : undefined
})
const tasks = computed(() => every.value.filter((task) => task.data.project === here.value))
const progress = computed(() => progressOf(tasks.value))
const open = (some: Row<Task>[]) => some.filter(({ data }) => data.status !== 'Done').length

// The milestones, each with its tasks. A task names one by its key, so what names one that is gone stands with the rest.
const steps = computed(() => (project.value && !isArea.value ? milestonesOf(project.value.data) : []).map((step) => ({ step, tasks: tasks.value.filter(({ data }) => data.milestone === step.key) })))
const loose = computed(() => tasks.value.filter(({ data }) => !steps.value.some(({ step }) => step.key === data.milestone)))
function noteOf(step: Milestone, some: Row<Task>[]) {
  if (step.reached) return `Done ${dayWords(step.reached, true)}`
  const day = step.due ? (step.starts && step.starts !== step.due ? daysWords(step.starts, step.due, true) : weekdayWords(step.due)) : 'No date yet'
  return `${step.due && step.due < today ? `${day}, late` : day}, ${open(some)} open`
}
interface Draft { key?: string, name: string, due: string }
const draft = ref<Draft>()
const nameField = ref<HTMLInputElement>()
watch(draft, async () => { await nextTick(); nameField.value?.focus() })
function saveStep() {
  const { key, name, due } = draft.value!
  const now = project.value?.data.milestones ?? []
  const named = { name: name.trim(), due: due || undefined }
  const said = (one: Milestone): Milestone => Object.fromEntries(Object.entries(one).filter(([, value]) => value !== undefined)) as unknown as Milestone
  change({ milestones: key ? now.map((one) => (one.key === key ? said({ ...one, ...named, ...(one.starts && (!due || one.starts > due) ? { starts: undefined } : {}) }) : one)) : [...now, said({ key: crypto.randomUUID().slice(0, 8), ...named })] })
  draft.value = undefined
}
const stepActs = (step: Milestone): Act[] => [
  step.reached ? { id: 'back', name: 'Not reached yet', icon: 'flag' } : { id: 'reached', name: 'Mark as reached', icon: 'check' },
  { id: 'change', name: 'Change name or date', icon: 'pen' }, { id: 'remove', name: 'Take it off', icon: 'close', note: 'Its tasks stay in the project' },
]
function stepAct(act: string, step: Milestone) {
  const now = project.value?.data.milestones ?? []
  if (act === 'change') { draft.value = { key: step.key, name: step.name, due: step.due ?? '' }; return }
  if (act === 'remove') { change({ milestones: now.filter((one) => one.key !== step.key) }); return }
  change({ milestones: now.map((one) => { const { reached, ...rest } = one; return one.key !== step.key ? one : act === 'back' ? rest : { ...rest, reached: reached ?? dayOf(new Date()) } }) })
}

const area = computed(() => rows.projects.value.find((p) => p.key === project.value?.data.area))
const within = computed(() => (isArea.value ? rows.projects.value.filter((p) => p.data.area === here.value && !p.data.ongoing).sort(byEnd) : []))
const agents = computed(() => [...new Set(tasks.value.map(({ data }) => whoHas(data)).filter((who): who is string => !!who && who !== 'you'))])
const inProject = (task?: string) => !!task && tasks.value.some((t) => t.key === task)
/** What waits for the person here: questions first, and a result to review after them. */
const asks = computed(() => questionItems(props.board.waiting.value.filter((ask) => inProject(ask.data.task) || tasks.value.some((t) => t.data.waitsForAnswers?.includes(ask.key))), rows.tasks.value).sort(ORDERS.needed))
const results = computed(() => props.board.toReview.value.filter((task) => inProject(task.key)))
const waits = computed(() => {
  const count = asks.value.length + results.value.length
  if (!count) return undefined
  const first = asks.value[0]
  const ask = first && rows.asks.value.find(({ key }) => key === first.key)
  const day = dayIn(ask?.data.neededBy)
  const title = ask && splitQuestion(ask.data.question).title
  return { count, to: first ? `#/you/${encodeURIComponent(first.key)}` : `#/review/${encodeURIComponent(results.value[0]!.key)}`,
    text: title ? (day ? askedBy(title, untilDay(day)) : title) : `The result of “${results.value[0]!.data.name}”` }
})
const decisions = computed(() => rows.decisions.value.filter((d) => d.data.project === here.value || inProject(d.data.task)).sort((a, b) => b.data.dateCreated.localeCompare(a.data.dateCreated)))

// The latest: what happened on its tasks and what somebody wrote. New tasks are no news here, the list has them.
const LATEST = 5
const many = ref(LATEST)
const latest = computed(() => momentsOf({ ...snapshot(props.board), answers: rows.answers.value, decisions: rows.decisions.value, projects: rows.projects.value })
  .filter((one) => one.sort !== 'added' && (one.project === here.value || inProject(one.task))))
const says = (one: Moment) => (one.sort === 'comment' ? one.text : one.title) ?? one.verb
const when = (iso: string) => (isToday(iso) ? `Today, ${clock(iso)}` : ago(iso).replace(/^y/, 'Y'))
const writing = ref('')
/** A line from the person. An @name mentions that agent, so it sees it next time it checks in. */
function send() {
  const text = writing.value.trim()
  if (!text) return
  const to = /@([\w.-]+)/.exec(text)?.[1]
  props.board.updates.insert({ text, from: 'you', project: here.value, dateCreated: new Date().toISOString(), ...(to ? { to } : {}) })
  writing.value = ''
}

// Attached: what the project and its tasks point to, described by a HEAD request each.
const attached = ref<Attachment[]>([])
watchEffect(async () => {
  const iris = [...new Set([...(project.value?.data.attachments ?? []), ...tasks.value.flatMap((t) => t.data.attachments ?? []), ...decisions.value.flatMap((d) => d.data.attachments ?? [])])]
  attached.value = await Promise.all(iris.map((iri) => props.board.describe(iri)))
})
const KIND_TONE = { Deck: 'rose', Document: 'sky', Photo: 'amber', Image: 'amber' } as const
/** What is typed in the field under the details: the address of the spec, or of something to attach. */
const linking = ref<'spec' | 'attach'>()
const linkField = ref<HTMLInputElement>()
watch(linking, async () => { await nextTick(); linkField.value?.focus() })
const link = ref('')
function saveLink() {
  const iri = link.value.trim()
  if (!/^https?:\/\//.test(iri)) return
  change(linking.value === 'spec' ? { spec: iri } : { attachments: [...new Set([...(project.value?.data.attachments ?? []), iri])] })
  linking.value = undefined
}
const detach = (iri: string) => change({ attachments: (project.value?.data.attachments ?? []).filter((one) => one !== iri) })
const specTitle = ref('')
watchEffect(async () => { const spec = project.value?.data.spec; specTitle.value = spec ? (await props.board.describe(spec)).title : '' })
// Lines this project uses: each is the persona's, so the same line can work on several projects.
const lines = computed(() => (project.value?.data.lines ?? []).map((key) => rows.lines.value.find((l) => l.key === key)).filter((l) => !!l))
const otherLines = computed(() => rows.lines.value.filter((l) => !project.value?.data.lines?.includes(l.key)))

const making = ref<Making>()
const acts = computed((): Act[] => [
  { id: 'change', name: isArea.value ? 'Change the area' : 'Change the project', icon: 'pen', note: 'Name, what you want, end date and area' },
  ...(isArea.value ? [] : [{ id: 'milestone', name: 'Add a milestone', icon: 'flag' as const }]),
  { id: 'decision', name: 'Record a decision', icon: 'decide', note: 'Kept here, so every agent works from it' },
  { id: 'attach', name: 'Attach something', icon: 'page' }, { id: 'spec', name: project.value?.data.spec ? 'Change the spec' : 'Add the spec', icon: 'lines', note: 'Agents read it before they start a task' },
  project.value?.data.stage === 'Finished' ? { id: 'again', name: 'Take it up again', icon: 'reply' } : { id: 'finish', name: isArea.value ? 'Stop this area' : 'Finish the project', icon: 'check', note: 'It leaves the board and the navigation' },
])
function act(id: string) {
  if (id === 'change') making.value = { change: here.value }
  else if (id === 'milestone') draft.value = { name: '', due: '' }
  else if (id === 'decision') making.value = { decision: here.value }
  else if (id === 'attach' || id === 'spec') { linking.value = id; link.value = id === 'spec' ? project.value?.data.spec ?? '' : '' }
  else change({ stage: id === 'finish' ? 'Finished' : 'Building' })
}
function showOnBoard() {
  filters.value = { ...noFilters(), project: [here.value] }
  words.value = ''
  part.value = 'all'
  week.value = 'all'
  location.hash = '#/board'
}
const started = computed(() => project.value && dayWords(project.value.data.starts ?? project.value.data.dateCreated, true))
</script>

<template>
  <div v-if="project">
    <PageBar :title="project.data.name" :above="{ to: '#/projects', name: 'Projects', dot: spot }">
      <span v-if="project.data.stage === 'Finished'" class="badge t-green">Finished</span><span v-if="isArea" class="badge t-slate">Area</span>
      <span class="grow"></span><button type="button" class="ghost" @click="showOnBoard">Show on the board</button><Acts :label="`More for ${project.data.name}`" :acts="acts" @act="act" />
    </PageBar>
    <div class="page">
      <div class="main">
        <p class="over">{{ isArea ? 'What it is about' : 'What we want' }}</p>
        <h2 v-if="wanted" class="want">{{ wanted.title.replace(/[.]$/, '') }}</h2>
        <button v-else type="button" class="link" @click="act('change')">Say in a sentence what you want</button>
        <Markdown v-if="wanted?.rest" class="words" :text="wanted.rest" />
        <template v-if="!isArea">
          <p class="far"><b>{{ progress.percent }}%</b> {{ progress.done }} of {{ progress.all }} task{{ progress.all === 1 ? '' : 's' }} done</p>
          <span class="track"><i :style="{ width: `${progress.percent}%`, background: spot }"></i></span>
        </template>

        <template v-if="!isArea">
          <header class="over-part"><h2>Milestones</h2><button type="button" class="add" @click="draft = { name: '', due: '' }">Add</button></header>
          <form v-if="draft && !draft.key" class="card draft" @submit.prevent="saveStep">
            <label class="grow">Milestone<input ref="nameField" v-model="draft.name" class="field" required placeholder="Ready to show" /></label><label>By<input v-model="draft.due" class="field" type="date" max="2999-12-31" /></label>
            <span class="buttons"><button type="button" class="ghost" @click="draft = undefined">Cancel</button><button type="submit" class="primary">Add</button></span>
          </form>
          <p v-if="!steps.length && !draft" class="quiet">No milestones yet. A milestone is a step on the way with a date, so you see early whether the project gets there.</p>
          <template v-for="s in steps" :key="s.step.key">
            <form v-if="draft?.key === s.step.key" class="card draft" @submit.prevent="saveStep">
              <label class="grow">Milestone<input v-model="draft.name" class="field" required /></label><label>By<input v-model="draft.due" class="field" type="date" max="2999-12-31" /></label>
              <span class="buttons"><button type="button" class="ghost" @click="draft = undefined">Cancel</button><button type="submit" class="primary">Save</button></span>
            </form>
            <TaskRows v-else :board="board" :name="s.step.name" :note="noteOf(s.step, s.tasks)" :tasks="s.tasks" :signs="signs" :start="!s.step.reached">
              <template #sign><Icon v-if="s.step.reached" class="reached" name="check" /><Icon v-else name="flag" :style="{ color: spot }" /></template>
              <template #acts><Acts class="beside" :label="`More for ${s.step.name}`" :acts="stepActs(s.step)" @act="stepAct($event, s.step)" /></template>
            </TaskRows>
          </template>
        </template>
        <template v-if="within.length">
          <header class="over-part"><h2>Projects in this area</h2></header>
          <nav class="card within" aria-label="Projects in this area"><a v-for="p in within" :key="p.key" :href="`#/project/${encodeURIComponent(p.key)}`"><i class="spot" :style="{ background: `var(--spot-${tone(p.data.name)})` }"></i><b class="grow">{{ p.data.name }}</b><small>{{ endWords(p.data, true) }}</small><Icon name="next" :size="16" /></a></nav>
        </template>
        <TaskRows v-if="loose.length || !steps.length" :key="`${isArea}`" class="loose" :board="board" :name="steps.length ? 'Without a milestone' : 'Tasks'" :note="`${open(loose)} open`" :tasks="loose" :signs="signs" :start="!steps.length || open(loose) > 0">
          <template #acts><button type="button" class="add" @click="making = { task: here }">Add</button></template>
        </TaskRows>

        <template v-if="decisions.length">
          <header class="over-part"><h2>Decisions</h2><button type="button" class="add" @click="act('decision')">Add</button></header>
          <div class="card list"><div v-for="d in decisions" :key="d.key"><Icon class="reached" name="check" :size="16" /><span class="grow">{{ d.data.text }}<small v-if="d.data.because">{{ d.data.because }}</small><small>{{ d.data.decidedBy === 'you' ? 'You' : d.data.decidedBy }}, {{ when(d.data.dateCreated) }}</small></span></div></div>
        </template>
        <template v-if="attached.length">
          <header class="over-part"><h2>Attached</h2><button type="button" class="add" @click="act('attach')">Add</button></header>
          <div class="card list">
            <div v-for="a in attached" :key="a.iri"><span class="icon" :class="`t-${a.kind ? KIND_TONE[a.kind] : 'slate'}`">{{ (a.kind ?? 'File')[0] }}</span>
              <span class="grow">{{ a.title }}<small>{{ a.kind ?? 'File' }}{{ project.data.attachments?.includes(a.iri) ? '' : ', on a task' }}</small></span>
              <a v-for="app in openWith(a).slice(0, 1)" :key="app.name" class="ghost" :href="app.href" target="_blank" rel="noopener" :title="`In ${app.name}`">Open</a><button v-if="!openWith(a).length" type="button" class="ghost" @click="board.download(a).catch(() => undefined)">Download</button>
              <button v-if="project.data.attachments?.includes(a.iri)" type="button" class="off" :aria-label="`Take ${a.title} off the project`" @click="detach(a.iri)"><Icon name="close" :size="16" /></button>
            </div>
          </div>
        </template>
      </div>

      <aside>
        <dl class="card">
          <template v-if="!isArea"><dt>Target</dt><dd><button type="button" class="plain" @click="act('change')">{{ endOf(project.data) ? endWords(project.data, true) : 'No date yet' }}</button></dd></template>
          <dt>Started</dt><dd>{{ started }}</dd>
          <template v-if="area"><dt>Area</dt><dd><a :href="`#/project/${encodeURIComponent(area.key)}`">{{ area.data.name }}</a></dd></template>
          <template v-if="agents.length"><dt>Agents</dt><dd class="who"><a v-for="a in agents.slice(0, 8)" :key="a" :href="`#/agents/${encodeURIComponent(a)}`" :title="a" :aria-label="a"><span class="face" :style="{ background: colour(a) }"></span></a><small v-if="agents.length > 8">+{{ agents.length - 8 }}</small></dd></template>
          <template v-if="rows.lines.value.length"><dt>Lines</dt><dd class="lines"><a v-for="l in lines" :key="l.key" :href="`#/line/${encodeURIComponent(l.key)}`">{{ l.data.name }}</a>
            <Choose v-if="otherLines.length" label="Use a line" now="Use a line" left :parts="[{ id: 'line', name: 'The same line can work on several projects.', on: '', choices: otherLines.map((l) => ({ value: l.key, name: l.data.name, note: l.data.purpose })) }]" @pick="(_, key) => change({ lines: [...new Set([...(project!.data.lines ?? []), key])] })" /></dd></template>
          <template v-if="safeLink(project.data.spec)"><dt>Spec</dt><dd><a :href="safeLink(project.data.spec)" target="_blank" rel="noopener">{{ specTitle || 'Open' }}</a></dd></template>
        </dl>
        <form v-if="linking" class="card linking" @submit.prevent="saveLink">
          <label>{{ linking === 'spec' ? 'Address of the spec' : 'Address of a deck, a document or a photo' }}<input ref="linkField" v-model="link" class="field" type="url" required placeholder="https://" /></label>
          <span class="buttons"><button type="button" class="ghost" @click="linking = undefined">Cancel</button><button type="submit" class="primary">{{ linking === 'spec' ? 'Save' : 'Attach' }}</button></span>
        </form>
        <a v-if="waits" class="answers" :href="waits.to"><b>{{ waits.count }} answer{{ waits.count === 1 ? '' : 's' }} from you</b>{{ waits.count > 1 ? 'First: ' : '' }}{{ waits.text }}</a>
        <h2>Latest</h2>
        <ol class="latest">
          <li v-for="one in latest.slice(0, many)" :key="one.key"><span class="mark" :class="`t-${SIGNS[one.sort][1]}`"><Icon :name="SIGNS[one.sort][0]" :size="14" /></span>
            <span class="grow"><button v-if="one.task" type="button" class="plain" @click="opened = one.task">{{ says(one) }}</button><span v-else class="said">{{ says(one) }}</span><small>{{ when(one.at) }} · {{ one.who === 'you' ? 'You' : one.who }} {{ one.verb }}</small></span></li>
        </ol>
        <p v-if="!latest.length" class="quiet">Nothing happened here yet.</p>
        <button v-if="latest.length > many" type="button" class="add more" @click="many += 10">Show more</button>
        <form class="sendbox" @submit.prevent="send"><input v-model="writing" placeholder="Write an update or @ an agent" aria-label="Write an update" /><button class="primary" type="submit" :disabled="!writing.trim()">Send</button></form>
      </aside>
    </div>
    <Compose v-if="making" :board="board" :what="making" @close="making = undefined" />
  </div>
  <div v-else class="empty gone">
    <p>This project is not in this persona.</p>
    <a class="ghost" href="#/projects">Back to projects</a>
  </div>
</template>

<style scoped>
.page { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 36px; max-width: 1320px; padding: 32px 40px 64px; }
.main { min-width: 0; }
h2 { font-size: 18px; line-height: 26px; letter-spacing: -0.012em; }
.over { margin: 0 0 6px; color: var(--muted); font-size: 13.5px; line-height: 20px; font-weight: 500; }
.want { max-width: 24em; font-size: 26px; line-height: 32px; letter-spacing: -0.022em; text-wrap: balance; overflow-wrap: anywhere; }
.words { max-width: 68ch; margin-top: 12px; }
.far { margin: 24px 0 6px; color: var(--muted); }
.far b { margin-right: 4px; color: var(--fg); }
.track { display: block; height: 5px; border-radius: 9px; overflow: hidden; background: #e4e0ee; }
.track i { display: block; height: 100%; border-radius: 9px; }
.over-part { display: flex; justify-content: space-between; align-items: center; margin: 32px 0 4px; }
.add { padding: 6px 12px; border: 0; border-radius: 8px; background: none; color: var(--muted); font-weight: 500; cursor: pointer; }
.add:hover { background: var(--tint); color: var(--fg); }
.main .card { margin-top: 12px; }
.main .loose:not(header + .loose) { margin-top: 12px; }
.reached { color: var(--spot-green); }
.quiet { max-width: 60ch; margin: 8px 0 0; color: var(--muted); }
.draft { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; padding: 16px 18px; }
.draft label, .linking label { display: grid; gap: 4px; color: var(--muted); font-size: 13.5px; }
.draft .grow { min-width: 200px; }
.beside { margin-right: 10px; }
.buttons { display: flex; gap: 8px; }
.field { color: var(--fg); }
.within a { display: flex; gap: 12px; align-items: center; min-height: 48px; padding: 8px 18px; text-decoration: none; overflow-wrap: anywhere; }
.within a + a, .list > div + div { border-top: 1px solid var(--line); }
.within a:hover { background: var(--wash); }
.within b { font-weight: 500; }
small { color: var(--muted); font-size: 13.5px; line-height: 20px; }
.list > div { display: flex; gap: 12px; align-items: flex-start; padding: 12px 18px; overflow-wrap: anywhere; }
.list small { display: block; }
.list svg { flex: none; margin-top: 4px; }
.list .ghost { height: 32px; padding: 0 12px; }
.off { padding: 0 4px; border: 0; background: none; color: var(--muted); cursor: pointer; }
aside { min-width: 0; }
dl { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 12px 16px; margin: 0; padding: 18px; }
dt { color: var(--muted); }
dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
dd a { text-decoration: none; }
dd a:hover, .plain:hover { text-decoration: underline; text-underline-offset: 3px; }
.plain { padding: 0; border: 0; background: none; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.who { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.who a { display: grid; }
.lines { display: grid; gap: 6px; justify-items: start; }
.lines :deep(.now) { height: 28px; padding: 0 8px; margin-left: -8px; border: 0; color: var(--muted); }
.linking { display: grid; gap: 12px; margin-top: 14px; padding: 16px 18px; }
.answers { display: block; margin-top: 14px; padding: 16px 18px; border: 1px solid #f6dcc2; border-radius: 12px; background: var(--amber-soft); line-height: 22px; text-decoration: none; overflow-wrap: anywhere; }
.answers b { display: block; margin-bottom: 4px; color: var(--amber); }
.answers:hover { border-color: var(--amber); }
aside > h2 { margin: 28px 0 8px; }
.latest { margin: 0; padding: 0; list-style: none; }
.latest li { display: flex; gap: 12px; align-items: flex-start; padding: 10px 0; }
.latest li + li { border-top: 1px solid var(--line); }
.latest .plain, .said { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; line-height: 22px; overflow-wrap: anywhere; }
.latest small { display: block; margin-top: 2px; }
.mark { flex: none; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; }
.more { margin-left: 22px; }
.sendbox { display: flex; gap: 8px; align-items: center; margin-top: 14px; padding: 5px 5px 5px 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
.sendbox:focus-within { border-color: #b9b2d6; }
.sendbox input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; }
.sendbox .primary { height: 34px; padding: 0 14px; }
.sendbox .primary:disabled { opacity: 0.35; }
.gone { margin-top: 80px; }
@media (max-width: 1240px) { .page { grid-template-columns: minmax(0, 1fr) 290px; gap: 28px; padding: 28px 24px 56px; } }
@media (max-width: 1000px) { .page { display: block; } aside { max-width: 560px; margin-top: 28px; } }
@media (max-width: 760px) {
  .page { padding: 22px 16px 40px; }
  aside { max-width: none; }
}
</style>
