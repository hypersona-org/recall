<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import AgentsView from './AgentsView.vue'
import BoardView from './BoardView.vue'
import LineEditor from './LineEditor.vue'
import LinesView from './LinesView.vue'
import Compose, { type Making } from './Compose.vue'
import MemoryView from './MemoryView.vue'
import ProjectView from './ProjectView.vue'
import ProjectsView from './ProjectsView.vue'
import TimelineView from './TimelineView.vue'
import TodayView from './TodayView.vue'
import { open, session, type Board } from './store'

const board = shallowRef<Board>()
const opening = ref(true)
const lost = ref(false)
const route = ref(location.hash || '#/today')
addEventListener('hashchange', () => { route.value = location.hash || '#/today'; scrollTo(0, 0) })
onMounted(async () => { board.value = await open(() => { lost.value = true }); opening.value = false })

const page = computed(() => (route.value.split('/')[1] ?? 'today').split('?')[0])
const projectKey = computed(() => (page.value === 'project' ? decodeURIComponent(route.value.split('/').slice(2).join('/')) : undefined))
const lineKey = computed(() => (page.value === 'line' ? decodeURIComponent(route.value.split('/').slice(2).join('/')) : undefined))
const newLine = computed(() => route.value.startsWith('#/lines/new'))
const section = computed(() => (page.value === 'board' || page.value === 'project' ? 'projects' : page.value === 'line' || page.value.startsWith('lines') ? 'lines' : page.value))
const ICON = `${import.meta.env.BASE_URL}icon.svg`
const NAV = [['today', 'Today'], ['projects', 'Projects'], ['lines', 'Lines'], ['agents', 'Agents'], ['memory', 'Memory'], ['timeline', 'Timeline']]
/** The phone tab bar has room for five. */
const TABS = NAV.filter(([id]) => id !== 'timeline')

const making = ref<Making>()
const newOpen = ref(false)
const personaOpen = ref(false)
const make = (what: Making) => { making.value = what; newOpen.value = false }
const connect = (el: unknown) => { if (el) (el as { session: unknown }).session = session }
const go = async (options: { persona?: 'ask', review?: boolean }) => { location.href = (await session.start(options)).href }
const disconnect = async () => { await board.value?.disconnect(); location.reload() }
const close = (event: MouseEvent) => {
  if (!(event.target as HTMLElement).closest('[data-menu]')) { newOpen.value = false; personaOpen.value = false }
}
addEventListener('click', close)
</script>

<template>
  <div class="shell">
    <div class="glow" aria-hidden="true"></div>
    <header class="bar">
      <a class="brand" href="#/today"><img :src="ICON" alt="" />Recall</a>
      <nav v-if="board" class="nav" aria-label="Recall">
        <a v-for="[id, label] in NAV" :key="id" :href="`#/${id}`" :aria-current="section === id ? 'page' : undefined">{{ label }}</a>
      </nav>
      <div class="right">
        <template v-if="board">
          <div style="position: relative" data-menu>
            <button class="persona" type="button" :aria-expanded="personaOpen" @click="personaOpen = !personaOpen">
              <span class="dot">{{ board.name[0]?.toUpperCase() }}</span>
              <span><b>{{ board.name }}</b><small>Hypersona persona</small></span>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 4l3 3 3-3" stroke="currentColor" fill="none" /></svg>
            </button>
            <div v-if="personaOpen" class="menu glass" role="menu">
              <p class="label">Recall works in one persona at a time</p>
              <button role="menuitem" type="button" @click="go({ persona: 'ask' })"><span class="grow"><b>Switch persona</b><small>Pick another persona on Hypersona</small></span></button>
              <button role="menuitem" type="button" @click="go({ review: true })"><span class="grow"><b>Change what Recall may do</b><small>Review its access on Hypersona</small></span></button>
              <button role="menuitem" type="button" @click="disconnect"><span class="grow"><b>Disconnect</b><small>Recall forgets this device's copy</small></span></button>
            </div>
          </div>
          <div style="position: relative" data-menu>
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
    <main v-else-if="!board || lost" style="padding-top: 60px; max-width: 760px">
      <span class="eyebrow"><span class="live"></span>Your agents, one board</span>
      <h1>{{ lost ? 'Connect again' : 'Recall' }}</h1>
      <p class="lede">Hand work to your agents and see it move while you are away. Tasks, asks and memories live in your own
        Hypersona, so Claude, ChatGPT, Cursor or any agent you allow can pick them up. Agents may ask; only you answer.</p>
      <hypersona-connect :ref="connect"></hypersona-connect>
      <footer class="foot"><span>Synthetic data only in examples.</span><a href="https://github.com/hypersona-org/recall">Source on GitHub</a></footer>
    </main>
    <template v-else>
      <TodayView v-if="page === 'today'" :board="board" />
      <ProjectsView v-else-if="page === 'projects'" :board="board" @make="make" />
      <BoardView v-else-if="page === 'board'" :board="board" @make="make" />
      <ProjectView v-else-if="page === 'project' && projectKey" :key="projectKey" :board="board" :project-key="projectKey" />
      <LineEditor v-else-if="newLine" :key="route" :board="board" :example="route.includes('?example')" />
      <LinesView v-else-if="page === 'lines'" :board="board" />
      <LineEditor v-else-if="page === 'line' && lineKey" :key="lineKey" :board="board" :line-key="lineKey" />
      <AgentsView v-else-if="page === 'agents'" :board="board" />
      <MemoryView v-else-if="page === 'memory'" :board="board" @make="make" />
      <TimelineView v-else-if="page === 'timeline'" :board="board" />
      <footer class="foot">
        <span>{{ board.pending.value ? `${board.pending.value} changes waiting to be stored` : 'All stored in your Hypersona' }}</span>
        <a href="https://github.com/hypersona-org/recall">Source on GitHub</a>
      </footer>
      <nav class="tabs glass" aria-label="Recall">
        <a v-for="[id, label] in TABS" :key="id" :href="`#/${id}`" :aria-current="section === id ? 'page' : undefined">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path v-if="id === 'today'" d="M4 6h16v14H4zM4 10h16M9 3v4M15 3v4" />
            <path v-else-if="id === 'projects'" d="M4 5h7v6H4zM13 5h7v14h-7zM4 13h7v6H4z" />
            <path v-else-if="id === 'lines'" d="M4 6h16M4 12h16M4 18h10" />
            <path v-else-if="id === 'agents'" d="M6 10a6 6 0 0112 0v4a6 6 0 01-12 0zM10 11v2M14 11v2" />
            <path v-else d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
          </svg>{{ label }}
        </a>
      </nav>
      <Compose v-if="making" :board="board" :what="making" @close="making = undefined" />
    </template>
  </div>
</template>
