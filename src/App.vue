<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import AgentsView from './AgentsView.vue'
import AnswerToast from './AnswerToast.vue'
import FirstVisit from './FirstVisit.vue'
import ForYouView from './ForYouView.vue'
import LineEditor from './LineEditor.vue'
import LinesView from './LinesView.vue'
import Compose, { type Making } from './Compose.vue'
import MemoryView from './MemoryView.vue'
import MoreView from './MoreView.vue'
import PhoneBar from './PhoneBar.vue'
import PhoneTabs from './PhoneTabs.vue'
import ProjectView from './ProjectView.vue'
import ProjectsView from './ProjectsView.vue'
import SearchDialog from './SearchDialog.vue'
import SideNav from './SideNav.vue'
import TaskSheet from './TaskSheet.vue'
import TimelineView from './TimelineView.vue'
import TodayView from './TodayView.vue'
import WorkView from './WorkView.vue'
import SignedOut from './signed-out/SignedOut.vue'
import type { Held } from './answering'
import { typing } from './keyboard'
import { opened } from './opened'
import { stepOf, visitIn, type Visit } from './first'
import { boardingIn } from './boarding'
import { sorterIn } from './sorting'
import { placeOf } from './places'
import { keyNow, open, session, type Board } from './store'

const board = shallowRef<Board>()
const opening = ref(true)
const lost = ref(false)
const note = ref('')
const route = ref(location.hash || '#/today')
addEventListener('hashchange', () => { route.value = location.hash || '#/today'; opened.value = undefined; scrollTo(0, 0) })
onMounted(async () => { board.value = await open(() => { lost.value = true; note.value = 'Recall lost its connection. Connect again to carry on.' }, (text) => { note.value = text }); route.value = location.hash || '#/today'; opening.value = false })

const page = computed(() => (route.value.split('/')[1] ?? 'today').split('?')[0])
/** What the address names after the page: a project, a question, a line, an agent, a memory or a day. */
const named = computed(() => decodeURIComponent(route.value.split('?')[0]!.split('/').slice(2).join('/')) || undefined)
const keyOn = (wanted: string) => computed(() => (page.value === wanted ? named.value : undefined))
const projectKey = keyOn('project')
/** The question or the result that is open. */
const itemKey = computed(() => (['you', 'review'].includes(page.value) ? named.value : undefined))
const lineKey = keyOn('line')
const memoryKey = keyOn('memory')
const agentName = keyOn('agents')
const day = keyOn('timeline')
/** A line opens to read. Changing it has an address of its own, so the way back leads to the line. */
const changing = computed(() => !!lineKey.value && route.value.endsWith('?change'))
const newLine = computed(() => route.value.startsWith('#/lines/new'))
const place = computed(() => placeOf(page.value))
/** What the top row of a phone says, and where its arrow goes back to. */
const NAMES: Record<string, string> = { today: 'Recall', you: 'For you', tasks: 'Tasks', agents: 'Agents', lines: 'Lines', memory: 'Memory', timeline: 'Timeline', more: 'More' }
const heading = computed((): { title: string, back?: { to: string, label: string } } => {
  if (itemKey.value && page.value === 'review') return { title: 'Result', back: { to: '#/review', label: 'All results' } }
  if (itemKey.value) {
    const number = board.value?.rows.asks.value.find((a) => a.key === itemKey.value)?.data.number
    return { title: number === undefined ? 'Question' : `Question ${number}`, back: { to: '#/you', label: 'All questions' } }
  }
  if (projectKey.value) return { title: board.value?.rows.projects.value.find((p) => p.key === board.value?.projects.currentKey(projectKey.value!))?.data.name ?? 'Project', back: { to: '#/projects', label: 'Back to projects' } }
  if (changing.value) return { title: 'Change the line', back: { to: `#/line/${encodeURIComponent(lineKey.value!)}`, label: 'Back to the line' } }
  if (lineKey.value || newLine.value) return { title: lineKey.value ? 'Line' : 'New line', back: { to: '#/lines', label: 'Back to lines' } }
  if (agentName.value) return { title: agentName.value === '+' ? 'New agent' : 'Agent', back: { to: '#/agents', label: 'Back to agents' } }
  if (memoryKey.value) return { title: 'Memory', back: { to: '#/memory', label: 'Back to all memories' } }
  return { title: NAMES[place.value ?? 'today']!, ...(['agents', 'lines', 'timeline'].includes(place.value ?? '') ? { back: { to: '#/more', label: 'Back to More' } } : {}) }
})

/** The first visit takes the place of Today, until the person had a first question or looks around. */
const visit = ref<Visit>({})
const visits = computed(() => board.value && visitIn(localStorage, board.value.storage))
watch(visits, (kept) => { visit.value = kept?.read() ?? {} })
/** The first task under the key it has now. */
const first = computed(() => (visit.value.task !== undefined && board.value ? keyNow(board.value, 'tasks', visit.value.task) : visit.value.task))
/** What the person is typing as their first task. It keeps the page there when something comes on the board meanwhile. */
const typed = ref('')
/** A visit that goes on after a reload, while the board is still being read. */
const resuming = computed(() => page.value === 'today' && first.value !== undefined && board.value?.loaded.value === 'opening')
const step = computed(() => {
  if (!board.value || page.value !== 'today' || board.value.loaded.value !== 'all') return undefined
  const { projects, tasks, updates, asks, decisions, lines, runs } = board.value.rows
  // Memories and events are the person's own and say nothing about a board.
  const empty = [projects, tasks, updates, asks, decisions, lines, runs].every((kind) => !kind.value.length)
  return stepOf({ ...visit.value, task: first.value }, { tasks: tasks.value, updates: updates.value, waiting: board.value.waiting.value, empty: empty || !!typed.value.trim() })
})
const keepVisit = (one: Visit) => { visit.value = one; typed.value = ''; visits.value?.keep(one) }
watch(first, (task) => { if (task !== visit.value.task) keepVisit({ ...visit.value, task }) })
const look = (to: string) => { keepVisit({ over: true }); location.hash = to }

const making = ref<Making>()
const make = (what: Making) => { making.value = what }
const searching = ref(false)
/** The task open over the page the person is on, from the board, the list, the search or another page. */
const openTask = computed(() => board.value?.rows.tasks.value.find((t) => opened.value !== undefined && t.key === board.value?.tasks.currentKey(opened.value)))
/** Closing it gives the focus back to its card or row, also when the task moved to another column meanwhile. */
async function close() {
  const key = openTask.value?.key
  opened.value = undefined
  await nextTick()
  const card = [...document.querySelectorAll<HTMLElement>('[data-task]')].find((one) => one.dataset.task === key)
  card?.querySelector<HTMLElement>('button.name')?.focus({ preventScroll: true })
}
const go = async (options: { persona?: 'ask', review?: boolean }) => { await board.value?.leave(); location.href = (await session.start(options)).href }
/** What the person takes back opens again, where they answer them one by one. */
const undone = ({ key, verdict, forget }: Held) => {
  if (forget) { if (page.value === 'memory') location.replace(`#/memory/${encodeURIComponent(key)}`) } else if (place.value === 'you') location.replace(`#/${verdict ? 'review' : 'you'}/${encodeURIComponent(key)}`)
}
const disconnect = async () => {
  board.value?.answering.settle()
  await nextTick()
  const waiting = board.value?.pending.value ?? 0
  if (waiting && !confirm(`${waiting} change${waiting === 1 ? ' is' : 's are'} not saved in your Hypersona yet and will be lost. Disconnect anyway?`)) return
  visits.value?.forget()
  if (board.value) for (const kept of [sorterIn, boardingIn]) kept(localStorage, board.value.storage).forget()
  await board.value?.disconnect()
  location.reload()
}
/** / opens the search and N a new task, unless the person is writing or a dialog is open. */
addEventListener('keydown', (event) => {
  if (!board.value || lost.value || resuming.value || step.value || typing(event) || document.querySelector('dialog[open], [aria-modal="true"]')) return
  if (event.key === '/') searching.value = true
  else if (event.key.toLowerCase() === 'n') make('task')
  else return
  event.preventDefault()
})
</script>

<template>
  <main v-if="opening" aria-busy="true"></main>
  <SignedOut v-else-if="!board || lost" :session="session" :note="note" @failed="note = $event" />
  <main v-else-if="resuming" class="empty"><p role="status">Opening your board…</p></main>
  <FirstVisit v-else-if="step" v-model:typed="typed" :board="board" :step="step" :visit="{ ...visit, task: first }" @keep="keepVisit" @over="look" @task="keepVisit({ over: true }); opened = $event" />
  <div v-else class="app">
    <SideNav :board="board" :place="place" :project="projectKey" @make="make" @find="searching = true" @persona="go({ persona: 'ask' })" @access="go({ review: true })" @disconnect="disconnect" />
    <main>
      <PhoneBar :title="heading.title" :back="heading.back" :clear="page === 'today'" @make="make" @find="searching = true" />
      <TodayView v-if="page === 'today'" :board="board" @make="make" @task="opened = $event" @start="keepVisit({})" />
      <ForYouView v-else-if="page === 'you' || page === 'review'" :board="board" :tab="page" :item-key="itemKey" @task="opened = $event" />
      <ProjectsView v-else-if="page === 'projects'" :board="board" @make="make" />
      <WorkView v-else-if="page === 'tasks' || page === 'board' || page === 'backlog'" :board="board" :view="page" @make="make" @allow="go({ review: true })" />
      <ProjectView v-else-if="page === 'project' && projectKey" :key="projectKey" :board="board" :project-key="projectKey" />
      <LineEditor v-else-if="newLine" :key="route" :board="board" :example="route.includes('?example')" />
      <LineEditor v-else-if="changing" :key="lineKey" :board="board" :line-key="lineKey" />
      <LinesView v-else-if="page === 'lines' || page === 'line'" :board="board" :line-key="lineKey" @make="make" @task="opened = $event" />
      <AgentsView v-else-if="page === 'agents'" :board="board" :agent="agentName" @make="make" @task="opened = $event" />
      <MemoryView v-else-if="page === 'memory'" :board="board" :memory-key="memoryKey" @make="make" />
      <TimelineView v-else-if="page === 'timeline'" :board="board" :day="day" @task="opened = $event" />
      <MoreView v-else-if="page === 'more'" :board="board" @persona="go({ persona: 'ask' })" @access="go({ review: true })" @disconnect="disconnect" />
    </main>
    <PhoneTabs v-if="!itemKey" :place="place" :waiting="board.waiting.value.length + board.toReview.value.length" />
    <AnswerToast :board="board" :open="!!itemKey" @undone="undone" />
    <SearchDialog v-if="searching" :board="board" @close="searching = false" @make="make" @task="opened = $event" />
    <TaskSheet v-if="openTask" :key="openTask.key" :board="board" :task="openTask" @close="close" @open="opened = $event" />
    <Compose v-if="making" :board="board" :what="making" @close="making = undefined" />
  </div>
</template>
