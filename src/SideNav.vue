<script setup lang="ts">
// The side navigation: what you do each day, your agents, your projects, and at the bottom the persona Recall works in.
// On a tablet only the icons stay. A phone has a top row and tabs instead (PhoneBar, PhoneTabs).
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { Making } from './Compose.vue'
import Icon from './Icon.vue'
import NewMenu from './NewMenu.vue'
import mark from './mark.svg'
import { openProjects, savedState, type Place } from './places'
import { keyNow, tone, type Board } from './store'

const props = defineProps<{ board: Board, place?: Place, project?: string }>()
const emit = defineEmits<{ make: [Making], find: [], persona: [], access: [], disconnect: [] }>()
const DAILY = [['today', 'Today', '#/today'], ['you', 'For you', '#/you'], ['tasks', 'Tasks', '#/board']] as const
const AGENTS = [['agents', 'Agents'], ['lines', 'Lines'], ['memory', 'Memory'], ['timeline', 'Timeline']] as const
const projects = computed(() => openProjects(props.board.rows.projects.value, props.board.rows.tasks.value))
/** The project in the address. One made a moment ago has a new key by now. */
const here = computed(() => props.project && keyNow(props.board, 'projects', props.project))
const waiting = computed(() => props.board.waiting.value.length + props.board.toReview.value.length)

const open = ref(false)
const anchor = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
const away = (event: MouseEvent) => { if (!anchor.value?.contains(event.target as Node)) open.value = false }
const key = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || !open.value) return
  open.value = false
  button.value?.focus({ preventScroll: true })
}
onMounted(() => { addEventListener('click', away); addEventListener('keydown', key) })
onUnmounted(() => { removeEventListener('click', away); removeEventListener('keydown', key) })
</script>

<template>
  <div class="side">
    <div class="top">
      <a class="brand" href="#/today" aria-label="Recall, to Today"><img :src="mark" alt="" width="32" height="32" /><span class="word">Recall</span></a>
      <NewMenu @make="emit('make', $event)" />
    </div>
    <button class="find" type="button" aria-label="Search" aria-keyshortcuts="/" title="Search" @click="emit('find')"><Icon name="search" /><span class="word">Search</span><kbd class="word" aria-hidden="true">/</kbd></button>
    <nav aria-label="Recall">
      <a v-for="[id, name, to] in DAILY" :key="id" :href="to" :title="name" :aria-current="place === id ? 'page' : undefined">
        <Icon :name="id === 'tasks' ? 'task' : id" /><span class="word">{{ name }}</span><span v-if="id === 'you' && waiting" class="waiting-count">{{ waiting }}</span>
      </a>
      <h2 class="word">Your agents</h2>
      <a v-for="[id, name] in AGENTS" :key="id" :href="`#/${id}`" :title="name" :aria-current="place === id ? 'page' : undefined"><Icon :name="id" /><span class="word">{{ name }}</span></a>
      <template v-if="projects.length">
        <h2 class="word">Projects</h2>
        <a v-for="p in projects" :key="p.key" class="project word" :href="`#/project/${encodeURIComponent(p.key)}`" :aria-current="here === p.key ? 'page' : undefined">
          <i class="spot" :style="{ background: `var(--spot-${tone(p.name)})` }"></i><span class="cut">{{ p.name }}</span>
        </a>
        <a class="project all word" href="#/projects">All projects</a>
      </template>
    </nav>
    <div ref="anchor" class="me">
      <div v-if="open" class="menu" role="menu" @click="open = false">
        <p class="label">Recall works in {{ board.name }}. It sees only this persona.</p>
        <button role="menuitem" type="button" @click="emit('persona')"><span class="grow"><b>Switch persona</b><small>Pick another persona on Hypersona</small></span></button>
        <button role="menuitem" type="button" @click="emit('access')"><span class="grow"><b>Manage what Recall can see</b><small>Opens Hypersona</small></span></button>
        <button role="menuitem" type="button" @click="emit('disconnect')"><span class="grow"><b>Disconnect Recall</b><small>Removes its copy from this device</small></span></button>
        <a role="menuitem" href="https://github.com/hypersona-org/recall" target="_blank" rel="noopener"><span class="grow"><b>Source on GitHub</b><small>How Recall is made</small></span></a>
      </div>
      <button ref="button" class="persona" type="button" :aria-label="`${board.name}, your persona`" :aria-expanded="open" @click="open = !open">
        <span class="initial" aria-hidden="true">{{ board.name[0]?.toUpperCase() }}</span>
        <span class="word"><b class="cut">{{ board.name }}</b><small>{{ savedState(board.pending.value) }}</small></span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.side { position: sticky; z-index: 15; top: 0; height: 100dvh; display: flex; flex-direction: column; padding: 0 12px 12px; background: var(--deep); color: #c9c3dd; }
.top { position: relative; flex: none; height: 72px; display: flex; align-items: center; justify-content: space-between; padding: 0 10px; }
.brand { display: flex; align-items: center; gap: 10px; color: #fff; font-size: 18px; line-height: 26px; font-weight: 600; letter-spacing: -0.012em; text-decoration: none; }
.brand img { display: block; }
.find { flex: none; height: 40px; margin-bottom: 20px; padding: 0 10px; display: flex; align-items: center; gap: 12px; border: 0; border-radius: 10px; background: rgb(255 255 255 / 0.08); cursor: pointer; }
.find:hover { background: rgb(255 255 255 / 0.13); }
kbd { margin-left: auto; font: inherit; opacity: 0.75; }
nav { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: rgb(255 255 255 / 0.2) transparent; margin: 0 -12px; padding: 0 12px 16px; }
nav a { height: 40px; display: flex; align-items: center; gap: 12px; padding: 0 10px; border-radius: 10px; font-weight: 500; text-decoration: none; }
nav a:hover { background: rgb(255 255 255 / 0.06); }
nav [aria-current] { background: rgb(255 255 255 / 0.12); color: #fff; }
h2 { padding: 22px 10px 8px; font-size: 13.5px; line-height: 20px; letter-spacing: 0; color: #a49dbf; }
nav .project { height: 36px; padding-left: 14px; font-weight: 400; }
nav .project[aria-current] { font-weight: 500; }
small { font-size: 13.5px; line-height: 20px; color: #a49dbf; }
nav .all { padding-left: 34px; color: #a49dbf; }
.waiting-count { margin-left: auto; padding: 0 7px; border-radius: 7px; background: #fff; color: var(--primary); font-size: 13.5px; line-height: 20px; font-weight: 600; }
.me { position: relative; flex: none; border-top: 1px solid rgb(255 255 255 / 0.1); padding-top: 10px; }
.persona { width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 0; border-radius: 10px; background: none; color: #fff; text-align: left; cursor: pointer; }
.persona:hover { background: rgb(255 255 255 / 0.06); }
.persona .word { min-width: 0; }
.persona b { display: block; font-weight: 500; }
.persona small { display: block; }
.initial { flex: none; width: 36px; height: 36px; }
.me .menu { top: auto; right: auto; left: 0; bottom: calc(100% + 8px); }
.top :deep(.menu) { top: calc(100% - 12px); right: auto; left: 0; }
:is(a, button):focus-visible { outline: 2px solid #fff; outline-offset: -2px; }
/* In a low window a menu scrolls. */
.side :deep(.menu) { max-height: calc(100dvh - 96px); overflow-y: auto; }
.menu :is(a, button):focus-visible { outline-color: var(--primary); }
@media (max-width: 1000px) {
  .side { padding: 0 8px 8px; }
  .side .word { display: none; }
  .top { height: auto; flex-direction: column; gap: 14px; padding: 20px 0 14px; }
  .find, nav a { justify-content: center; }
  .find { margin-bottom: 12px; }
  nav { margin: 0 -8px; padding: 0 8px 8px; }
  nav a { position: relative; margin-bottom: 4px; }
  .waiting-count { position: absolute; top: 0; right: 0; padding: 0 5px; font-size: 12px; line-height: 17px; }
  .persona { justify-content: center; padding: 6px 0; }
  .top :deep(.menu) { top: 20px; left: calc(100% + 8px); }
}
@media (max-width: 760px) { .side { display: none; } }
</style>
