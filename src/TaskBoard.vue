<script setup lang="ts">
// Tasks as cards in five columns: To do, Working, Waiting on you, Review and Done. A card leads with its title, with the
// line it is done through as a quiet label under it. Clicking a card opens it beside the board with its activity.
// Dragging a card hands it on: To do lets any agent claim it, Done finishes it. The open card has the same moves.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, nextTick, ref } from 'vue'
import AskCard from './AskCard.vue'
import TaskSheet from './TaskSheet.vue'
import { canMoveTo, moved } from './moves'
import { COLUMNS, ago, colour, column, lastRun, lineOf, passes, tone, type Board, type Column, type Task } from './store'

const props = defineProps<{ board: Board, tasks: Row<Task>[], showProject?: boolean, loose?: boolean }>()
defineEmits<{ add: [] }>()
const shown = ref<Column>('Open')
const inColumn = (c: Column) => props.tasks.filter((t) => column(t, props.board.waiting.value) === c)
const askOf = (t: Row<Task>) => props.board.waiting.value.find((a) => a.data.task === t.key)
/** Asks that belong to no task still wait on the person, so the all-projects board shows them too. */
const waitingAlone = computed(() => (props.loose ? props.board.waiting.value.filter((a) => !a.data.task) : []))
const count = (c: Column) => inColumn(c).length + (c === 'Waiting on you' ? waitingAlone.value.length : 0)
const projectName = (key?: string) => props.board.rows.projects.value.find((p) => p.key === key)?.data.name
const lineName = (t: Row<Task>) => lineOf(props.board, t.data.line)?.data.name

const opened = ref<string>()
const openTask = computed(() => props.board.rows.tasks.value.find((t) => opened.value !== undefined && t.key === props.board.tasks.currentKey(opened.value)))

/** Closing a card gives the focus back to it on the board, also when the task moved to another column meanwhile. */
const columns = ref<HTMLElement>()
async function close() {
  const key = openTask.value?.key
  opened.value = undefined
  await nextTick()
  const card = [...(columns.value?.querySelectorAll<HTMLElement>('[data-task]') ?? [])].find((c) => c.dataset.task === key)
  card?.querySelector<HTMLElement>('.tname')?.focus({ preventScroll: true })
}

const dragged = ref<string>()
function drop(c: Column) {
  const key = dragged.value
  dragged.value = undefined
  if (key && canMoveTo(c)) props.board.tasks.update(key, moved(c))
}
function meta(t: Row<Task>, c: Column) {
  const run = lastRun(props.board, t.key)
  if (c === 'Review' && run) {
    const p = passes(run, lineOf(props.board, t.data.line))
    return p.total ? `${p.passed} of ${p.total} checks pass` : `Run by ${run.data.agent}`
  }
  if (c === 'Done' || c === 'Working') return `${t.data.claimedBy ?? 'you'} · ${ago(t.data.dateModified ?? t.data.dateCreated)}`
  return t.data.for ? `Next for ${t.data.for}` : 'Anyone can claim'
}
</script>

<template>
  <nav class="pills" aria-label="Columns">
    <button v-for="{ column: c, label } in COLUMNS" :key="c" type="button" :aria-pressed="shown === c" @click="shown = c">{{ label }} <span>{{ count(c) }}</span></button>
  </nav>
  <div ref="columns" class="columns">
    <section v-for="{ column: c, label, dot } in COLUMNS" :key="c" class="col" :class="{ shown: shown === c }" @dragover.prevent @drop="drop(c)">
      <header><span class="dot" :style="{ background: dot }"></span><h2>{{ label }}</h2><span class="count">{{ count(c) }}</span></header>
      <article v-for="t in inColumn(c)" :key="t.key" class="card tcard" :data-task="t.key" :class="{ picked: openTask?.key === t.key, review: c === 'Review' }" draggable="true"
        @dragstart="dragged = t.key" @click="opened = t.key">
        <template v-if="c === 'Waiting on you' && askOf(t)">
          <button type="button" class="tname" @click.stop="opened = t.key">{{ t.data.name }}</button>
          <AskCard :board="board" :ask="askOf(t)!" />
        </template>
        <template v-else>
          <button type="button" class="tname" :class="{ done: c === 'Done' }" @click.stop="opened = t.key">{{ t.data.name }}</button>
          <span v-if="lineName(t) || (showProject && projectName(t.data.project))" class="quiet">
            <span v-if="lineName(t)"><span aria-hidden="true">≡ </span>{{ lineName(t) }}</span>
            <span v-if="showProject && projectName(t.data.project)" class="badge" :class="`t-${tone(projectName(t.data.project))}`">{{ projectName(t.data.project) }}</span>
          </span>
          <small class="who">
            <span v-if="t.data.claimedBy && t.data.claimedBy !== 'you'" class="face" :style="{ background: colour(t.data.claimedBy) }"></span>{{ meta(t, c) }}
          </small>
        </template>
      </article>
      <template v-if="c === 'Waiting on you'">
        <article v-for="a in waitingAlone" :key="a.key" class="card tcard"><AskCard :board="board" :ask="a" /></article>
      </template>
      <button v-if="c === 'Open'" class="link add" type="button" @click="$emit('add')">＋ Add a task</button>
    </section>
  </div>
  <Teleport to="body"><TaskSheet v-if="openTask" :key="opened" :board="board" :task="openTask" @close="close" @open="opened = $event" /></Teleport>
</template>

<style scoped>
.columns { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 16px; align-items: start; }
.col { border-radius: 20px; padding: 12px 10px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-height: 120px; align-content: start; background: rgb(241 239 246 / 0.6); }
.col header { display: flex; align-items: center; gap: 8px; padding: 4px 8px; }
.col h2 { font-size: 13.5px; font-weight: 600; margin: 0; }
.count { color: var(--muted); font-size: 13.5px; }
.dot { width: 8px; height: 8px; border-radius: 50%; }
.tcard { padding: 16px 18px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; overflow-wrap: anywhere; cursor: pointer; border-color: #efedf3; }
.tcard:hover { border-color: var(--line); box-shadow: 0 4px 16px rgb(23 19 41 / 0.05); }
.tcard.picked { border-color: var(--primary); box-shadow: 0 0 0 1px var(--primary); }
.tcard.review { position: relative; }
.tcard.review::before { content: ''; position: absolute; left: 7px; top: 16px; bottom: 16px; width: 3px; border-radius: 2px; background: var(--violet); }
.tcard .tname { font: inherit; font-weight: 500; font-size: 15px; line-height: 1.4; text-align: left; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
.tcard .done { color: var(--muted); }
.quiet { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; color: var(--muted); font-size: 13.5px; }
.quiet .badge { max-width: 100%; height: auto; min-height: 20px; box-sizing: border-box; white-space: normal; }
.who { display: flex; gap: 6px; align-items: center; color: var(--muted); font-size: 13.5px; }
.who .face { width: 16px; height: 16px; }
.add { text-decoration: none; color: var(--muted); padding: 4px 10px; text-align: left; }
.pills { display: none; }
@media (max-width: 1200px) { .columns { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 760px) {
  .pills { display: flex; gap: 6px; overflow-x: auto; margin: 0 -18px 14px; padding: 0 18px; scrollbar-width: none; }
  .pills button { flex: none; height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--line); background: var(--card); color: var(--muted); font-size: 13.5px; }
  .pills button span { margin-left: 4px; opacity: 0.7; }
  .pills [aria-pressed='true'] { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .columns { grid-template-columns: 1fr; }
  .col { display: none; background: none; padding: 0; }
  .col.shown { display: grid; }
  .col header { display: none; }
}
</style>
