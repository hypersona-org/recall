<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import AgentsView from './AgentsView.vue'
import AnswerToast from './AnswerToast.vue'
import ForYouView from './ForYouView.vue'
import LineEditor from './LineEditor.vue'
import LinesView from './LinesView.vue'
import Compose, { type Making } from './Compose.vue'
import MemoryView from './MemoryView.vue'
import ProjectView from './ProjectView.vue'
import ProjectsView from './ProjectsView.vue'
import TimelineView from './TimelineView.vue'
import TodayView from './TodayView.vue'
import WorkView from './WorkView.vue'
import SignedOut from './signed-out/SignedOut.vue'
import { open, session, type Board } from './store'

const board = shallowRef<Board>()
const opening = ref(true)
const lost = ref(false)
const note = ref('')
const route = ref(location.hash || '#/today')
addEventListener('hashchange', () => { route.value = location.hash || '#/today'; scrollTo(0, 0) })
onMounted(async () => { board.value = await open(() => { lost.value = true; note.value = 'Recall lost its connection. Connect again to carry on.' }, (text) => { note.value = text }); opening.value = false })

const page = computed(() => (route.value.split('/')[1] ?? 'today').split('?')[0])
const projectKey = computed(() => (page.value === 'project' ? decodeURIComponent(route.value.split('/').slice(2).join('/')) : undefined))
const askKey = computed(() => (page.value === 'you' ? decodeURIComponent(route.value.split('/').slice(2).join('/')) || undefined : undefined))
const lineKey = computed(() => (page.value === 'line' ? decodeURIComponent(route.value.split('/').slice(2).join('/')) : undefined))
const newLine = computed(() => route.value.startsWith('#/lines/new'))
const section = computed(() => (page.value === 'board' || page.value === 'tasks' || page.value === 'project' ? 'projects' : page.value === 'line' || page.value.startsWith('lines') ? 'lines' : page.value))
const ICON = `${import.meta.env.BASE_URL}icon.svg`
const NAV = [['today', 'Today'], ['you', 'For you'], ['projects', 'Projects'], ['lines', 'Lines'], ['agents', 'Agents'], ['memory', 'Memory'], ['timeline', 'Timeline']]
/** The phone tab bar has no room for all of them. */
const TABS = NAV.filter(([id]) => id !== 'timeline')

const making = ref<Making>()
const newOpen = ref(false)
const personaOpen = ref(false)
const make = (what: Making) => { making.value = what; newOpen.value = false }
const go = async (options: { persona?: 'ask', review?: boolean }) => { await board.value?.leave(); location.href = (await session.start(options)).href }
/** A question the person takes back opens again, where they answer them one by one. */
const undone = (ask: string) => { if (page.value === 'you') location.replace(`#/you/${encodeURIComponent(ask)}`) }
const disconnect = async () => {
  board.value?.answering.settle()
  await nextTick()
  const waiting = board.value?.pending.value ?? 0
  if (waiting && !confirm(`${waiting} change${waiting === 1 ? ' is' : 's are'} not saved in your Hypersona yet and will be lost. Disconnect anyway?`)) return
  await board.value?.disconnect()
  location.reload()
}
const close = (event: MouseEvent) => {
  if (!(event.target as HTMLElement).closest('[data-menu]')) { newOpen.value = false; personaOpen.value = false }
}
addEventListener('click', close)
addEventListener('keydown', (event) => { if (event.key === 'Escape') { newOpen.value = false; personaOpen.value = false } })
</script>

<template>
  <div class="shell" :class="{ wide: page === 'you' && board && !lost }">
    <div v-if="page !== 'you' || !board || lost" class="glow" aria-hidden="true"></div>
    <header v-if="board && !lost" class="bar">
      <a class="brand" href="#/today"><img :src="ICON" alt="" />Recall</a>
      <nav v-if="board" class="nav" aria-label="Recall">
        <a v-for="[id, label] in NAV" :key="id" :href="`#/${id}`" :aria-current="section === id ? 'page' : undefined">{{ label }}<span v-if="id === 'you' && board.waiting.value.length" class="todo-count">{{ board.waiting.value.length }}</span></a>
      </nav>
      <div class="right">
        <template v-if="board">
          <div class="menu-anchor" data-menu>
            <button class="persona" type="button" :aria-expanded="personaOpen" @click="personaOpen = !personaOpen">
              <span class="dot">{{ board.name[0]?.toUpperCase() }}</span>
              <span><b>{{ board.name }}</b><small>Persona</small></span>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 4l3 3 3-3" stroke="currentColor" fill="none" /></svg>
            </button>
            <div v-if="personaOpen" class="menu glass" role="menu">
              <p class="label">Recall works in {{ board.name }}. It sees only this persona.</p>
              <button role="menuitem" type="button" @click="go({ persona: 'ask' })"><span class="grow"><b>Switch persona</b><small>Pick another persona on Hypersona</small></span></button>
              <button role="menuitem" type="button" @click="go({ review: true })"><span class="grow"><b>Manage what Recall can see</b><small>Opens Hypersona</small></span></button>
              <button role="menuitem" type="button" @click="disconnect"><span class="grow"><b>Disconnect Recall</b><small>Removes its copy from this device</small></span></button>
            </div>
          </div>
          <div class="menu-anchor" data-menu>
            <button class="primary big" type="button" :aria-expanded="newOpen" @click="newOpen = !newOpen">＋ New <span aria-hidden="true" style="opacity: 0.6">│ ▾</span></button>
            <div v-if="newOpen" class="menu glass" role="menu">
              <button role="menuitem" type="button" @click="make('task')">
                <span class="icon t-sky">✓</span><span class="grow"><b>Task</b><small>Something to do, for you or for an agent to claim</small></span>
              </button>
              <a role="menuitem" href="#/lines/new" @click="newOpen = false">
                <span class="icon t-sky">≡</span><span class="grow"><b>Line</b><small>Work agents do again and again, the same way</small></span>
              </a>
              <button role="menuitem" type="button" @click="make('project')">
                <span class="icon t-rose">◆</span><span class="grow"><b>Project</b><small>A goal with tasks, decisions and attached files</small></span>
              </button>
              <button role="menuitem" type="button" @click="make('memory')">
                <span class="icon t-violet">✦</span><span class="grow"><b>Memory</b><small>Something every agent you allow should know</small></span>
              </button>
            </div>
          </div>
        </template>
      </div>
    </header>

    <main v-if="opening" aria-busy="true"></main>
    <SignedOut v-else-if="!board || lost" :session="session" :note="note" @failed="note = $event" />
    <template v-else>
      <TodayView v-if="page === 'today'" :board="board" @make="make" />
      <ForYouView v-else-if="page === 'you'" :board="board" :ask-key="askKey" />
      <ProjectsView v-else-if="page === 'projects'" :board="board" @make="make" />
      <WorkView v-else-if="page === 'tasks' || page === 'board'" :board="board" :view="page" @make="make" @allow="go({ review: true })" />
      <ProjectView v-else-if="page === 'project' && projectKey" :key="projectKey" :board="board" :project-key="projectKey" />
      <LineEditor v-else-if="newLine" :key="route" :board="board" :example="route.includes('?example')" />
      <LinesView v-else-if="page === 'lines'" :board="board" />
      <LineEditor v-else-if="page === 'line' && lineKey" :key="lineKey" :board="board" :line-key="lineKey" />
      <AgentsView v-else-if="page === 'agents'" :board="board" />
      <MemoryView v-else-if="page === 'memory'" :board="board" @make="make" />
      <TimelineView v-else-if="page === 'timeline'" :board="board" />
      <footer v-if="page !== 'you'" class="foot">
        <span>{{ board.pending.value ? `${board.pending.value} change${board.pending.value === 1 ? '' : 's'} waiting to be saved` : 'All saved in your Hypersona' }}</span>
        <a href="https://github.com/hypersona-org/recall">Source on GitHub</a>
      </footer>
      <nav class="tabs glass" :class="{ away: askKey }" aria-label="Recall">
        <a v-for="[id, label] in TABS" :key="id" :href="`#/${id}`" :aria-current="section === id ? 'page' : undefined">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path v-if="id === 'today'" d="M4 6h16v14H4zM4 10h16M9 3v4M15 3v4" />
            <path v-else-if="id === 'you'" d="M4 13l2.5-8h11L20 13v6H4zM4 13h5l1.2 2.5h3.6L15 13h5" />
            <path v-else-if="id === 'projects'" d="M4 5h7v6H4zM13 5h7v14h-7zM4 13h7v6H4z" />
            <path v-else-if="id === 'lines'" d="M4 6h16M4 12h16M4 18h10" />
            <path v-else-if="id === 'agents'" d="M6 10a6 6 0 0112 0v4a6 6 0 01-12 0zM10 11v2M14 11v2" />
            <path v-else d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
          </svg>{{ label }}<span v-if="id === 'you' && board.waiting.value.length" class="todo-count">{{ board.waiting.value.length }}</span>
        </a>
      </nav>
      <AnswerToast :board="board" :open="!!askKey" @undone="undone" />
      <Compose v-if="making" :board="board" :what="making" @close="making = undefined" />
    </template>
  </div>
</template>
