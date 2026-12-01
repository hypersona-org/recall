<script setup lang="ts">
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref } from 'vue'
import AskCard from './AskCard.vue'
import type { Making } from './Compose.vue'
import { ago, colour, column, tone, type Board, type Column, type Task } from './store'

const props = defineProps<{ board: Board }>()
defineEmits<{ make: [Making] }>()
const COLUMNS: [Column, string][] = [['Open', '#868e96'], ['Working', 'var(--sky)'], ['Waiting on you', 'var(--amber)'], ['Done', 'var(--green)']]
const project = ref('')
const agent = ref('')
const projectName = (key?: string) => props.board.rows.projects.value.find((p) => p.key === key)?.data.name
const agents = computed(() => [...new Set(props.board.rows.tasks.value.map((t) => t.data.claimedBy).filter((a): a is string => !!a))])
const tasks = computed(() => props.board.rows.tasks.value
  .filter((t) => t.data.status !== 'Dropped')
  .filter((t) => !project.value || t.data.project === project.value)
  .filter((t) => !agent.value || t.data.claimedBy === agent.value)
  .sort((a, b) => (b.data.dateModified ?? b.data.dateCreated).localeCompare(a.data.dateModified ?? a.data.dateCreated)))
const inColumn = (c: Column) => tasks.value.filter((t) => column(t, props.board.waiting.value) === c)
const askOf = (t: Row<Task>) => props.board.waiting.value.find((a) => a.data.task === t.key)
const waitingAlone = computed(() => props.board.waiting.value.filter((a) => !a.data.task))

// Dragging a card to another column hands it on: Open lets any agent claim it, Done finishes it.
const dragged = ref<string>()
function drop(c: Column) {
  const key = dragged.value
  dragged.value = undefined
  if (!key || c === 'Waiting on you') return
  const status = c === 'Done' ? 'Done' : c === 'Working' ? 'Claimed' : 'Open'
  props.board.tasks.update(key, { status, dateModified: new Date().toISOString(), ...(status === 'Open' ? { claimedBy: undefined } : status === 'Claimed' ? { claimedBy: 'you' } : {}) })
}
const line = (t: Row<Task>) => t.data.status === 'Done' || t.data.status === 'Claimed'
  ? `${t.data.claimedBy ?? 'you'} · ${ago(t.data.dateModified ?? t.data.dateCreated)}`
  : t.data.for ? `Next for ${t.data.for}` : 'Anyone can claim'
</script>

<template>
  <div>
    <h1 style="margin-top: 70px">Board</h1>
    <p class="lede">Every task on every project, by where it stands. Drag a card to hand it on, or let an agent claim it.</p>
    <div class="filters">
      <nav class="segment" aria-label="View"><a href="#/projects">Projects</a><a href="#/board" aria-current="page">Board</a></nav>
      <select v-model="project" class="ghost pillbtn" aria-label="Project"><option value="">All projects</option><option v-for="p in board.rows.projects.value" :key="p.key" :value="p.key">{{ p.data.name }}</option></select>
      <select v-model="agent" class="ghost pillbtn" aria-label="Agent"><option value="">All agents</option><option v-for="a in agents" :key="a" :value="a">{{ a }}</option></select>
    </div>
    <div class="columns">
      <section v-for="[c, dot] in COLUMNS" :key="c" class="col glass" @dragover.prevent @drop="drop(c)">
        <header><span class="dot" :style="{ background: dot }"></span><h2>{{ c }}</h2><span class="badge t-slate">{{ inColumn(c).length + (c === 'Waiting on you' ? waitingAlone.length : 0) }}</span></header>
        <article v-for="t in inColumn(c)" :key="t.key" class="card tcard" draggable="true" @dragstart="dragged = t.key">
          <div class="tags">
            <span v-if="projectName(t.data.project)" class="badge" :class="`t-${tone(projectName(t.data.project))}`">{{ projectName(t.data.project) }}</span>
            <span v-if="t.data.command" class="mono muted">{{ t.data.command }}</span>
          </div>
          <template v-if="c === 'Waiting on you' && askOf(t)">
            <AskCard :board="board" :ask="askOf(t)!" />
          </template>
          <template v-else>
            <b :class="{ done: c === 'Done' }">{{ t.data.name }}</b>
            <small class="muted" style="display: flex; gap: 6px; align-items: center">
              <span v-if="t.data.claimedBy" class="face" style="width: 18px; height: 18px" :style="{ background: colour(t.data.claimedBy) }"></span>{{ line(t) }}
            </small>
          </template>
        </article>
        <template v-if="c === 'Waiting on you'">
          <article v-for="a in waitingAlone" :key="a.key" class="card tcard"><AskCard :board="board" :ask="a" /></article>
        </template>
        <button v-if="c === 'Open'" class="link add" type="button" @click="$emit('make', 'task')">＋ Add a task</button>
      </section>
    </div>
  </div>
</template>

<style scoped>
.filters { display: flex; gap: 10px; align-items: center; margin-bottom: 24px; flex-wrap: wrap; }
.columns { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; align-items: start; }
.col { border-radius: 20px; padding: 14px 12px; display: grid; gap: 12px; min-height: 120px; }
.col header { display: flex; align-items: center; gap: 8px; padding: 4px 6px; }
.dot { width: 8px; height: 8px; border-radius: 50%; }
.tcard { padding: 16px 18px; display: grid; gap: 10px; cursor: grab; }
.tcard b { font-weight: 500; font-size: 14.5px; }
.tcard .done { color: var(--muted); }
.tags { display: flex; gap: 8px; align-items: center; }
.tags:empty { display: none; }
.add { text-decoration: none; color: var(--muted); padding: 4px 10px; text-align: left; }
select.ghost { appearance: auto; }
@media (max-width: 1100px) { .columns { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 760px) { .columns { grid-template-columns: 1fr; } }
</style>
