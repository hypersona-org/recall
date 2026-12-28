<script setup lang="ts">
// Tasks as cards in five columns: To do, Working, Waiting on you, To review and Done. A card says its priority, number,
// name, project and who has it, and one that waits for an answer its question. Clicking a card opens it beside the board.
// Dragging a card hands it on: To do lets any agent claim it, Done finishes it. The open card has the same moves.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import Priority from './Priority.vue'
import { byPriority, changed, commentCounts, notReady, taskNumber, whoHas } from './find'
import { canMoveTo, moved } from './moves'
import { opened } from './opened'
import { splitQuestion } from './questions'
import { BY_NEED, COLUMNS, colour, column, keyNow, tone, type Ask, type Board, type Column, type Task } from './store'

const props = defineProps<{ board: Board, tasks: Row<Task>[], showProject?: boolean, loose?: boolean }>()
defineEmits<{ add: [] }>()
const { rows } = props.board
const unfinished = computed(() => new Set(rows.tasks.value.filter((t) => t.data.status !== 'Done' && t.data.status !== 'Dropped').map((t) => t.key)))
const late = (task: Row<Task>) => notReady(task.data, unfinished.value)
/** The most urgent first, and in To do what nobody can take yet last. What is done stands by when it was finished. */
const ORDER: Partial<Record<Column, (a: Row<Task>, b: Row<Task>) => number>> = {
  Open: (a, b) => Number(late(a)) - Number(late(b)) || byPriority(a, b),
  Done: (a, b) => changed(b.data).localeCompare(changed(a.data)),
}
const cards = computed(() => {
  const by = new Map<Column, Row<Task>[]>(COLUMNS.map((c) => [c.column, []]))
  for (const task of props.tasks) by.get(column(task, props.board.waiting.value))!.push(task)
  for (const [name, tasks] of by) tasks.sort(ORDER[name] ?? byPriority)
  return by
})
const waitsLater = computed(() => cards.value.get('Open')!.filter(late).length)
const comments = computed(() => commentCounts(rows.updates.value))
const question = (ask: Row<Ask>) => splitQuestion(ask.data.question).title
const askOf = (task: Row<Task>) => props.board.waiting.value.find((a) => a.data.task === task.key)
/** Asks that belong to no task still wait on the person, so the board of all projects shows them too. */
const alone = computed(() => (props.loose ? props.board.waiting.value.filter((a) => !a.data.task) : []))
const count = (c: Column) => cards.value.get(c)!.length + (c === 'Waiting on you' ? alone.value.length : 0)
const names = (kept: { key: string, data: { name: string } }[]) => new Map(kept.map((row) => [row.key, row.data.name]))
const projects = computed(() => names(rows.projects.value))
const lines = computed(() => names(rows.lines.value))
/** Where a task belongs: its project, or on the board of one project the line it is done through. */
const place = (task: Row<Task>) => (props.showProject ? projects.value.get(task.data.project ?? '') : lines.value.get(task.data.line ?? ''))
const picked = computed(() => opened.value && keyNow(props.board, 'tasks', opened.value))

/** The one column a phone shows: what needs the person, until they pick another. */
const shown = ref<Column>()
watch(props.board.loaded, (loaded) => { if (loaded !== 'opening') shown.value ??= BY_NEED.find(count) ?? 'Open' }, { immediate: true })

const dragged = ref<string>()
function drop(c: Column) {
  const key = dragged.value
  dragged.value = undefined
  if (key && canMoveTo(c)) props.board.tasks.update(key, moved(c))
}
</script>

<template>
  <nav class="pills" aria-label="Columns">
    <button v-for="c in BY_NEED" :key="c" type="button" :aria-pressed="shown === c" @click="shown = c">{{ COLUMNS.find((one) => one.column === c)!.label }} <span>{{ count(c) }}</span></button>
  </nav>
  <div class="columns">
    <section v-for="{ column: c, label, dot } in COLUMNS" :key="c" class="col" :class="{ shown: shown === c }" :aria-label="label" @dragover.prevent @drop="drop(c)">
      <header><i class="spot" :style="{ background: dot }"></i><h2>{{ label }}</h2><span class="small">{{ count(c) }}</span><span v-if="c === 'Open' && waitsLater" class="small later">{{ waitsLater }} not ready</span></header>
      <article v-for="t in cards.get(c)" :key="t.key" class="card tcard" :data-task="t.key" :class="{ picked: picked === t.key, done: c === 'Done' }" draggable="true"
        @dragstart="dragged = t.key" @click="opened = t.key">
        <div class="top">
          <Priority :priority="t.data.priority" /><span class="small grow">{{ taskNumber(t.data.number, board.prefix.value) }}</span>
          <span v-if="c === 'Open' && late(t)" class="small">Not ready</span>
          <span v-if="whoHas(t.data)" class="face" :class="{ me: whoHas(t.data) === 'you' }" role="img" :aria-label="whoHas(t.data) === 'you' ? 'You' : whoHas(t.data)" :title="whoHas(t.data) === 'you' ? 'You' : whoHas(t.data)"
            :style="whoHas(t.data) === 'you' ? {} : { background: colour(whoHas(t.data)!) }">{{ whoHas(t.data) === 'you' ? board.name[0]?.toUpperCase() : '' }}</span>
        </div>
        <button type="button" class="name" @click.stop="opened = t.key">{{ t.data.name }}</button>
        <div v-if="place(t) || comments.get(t.key)" class="small under">
          <template v-if="place(t)"><i v-if="showProject" class="spot" :style="{ background: `var(--spot-${tone(place(t)!)})` }"></i><Icon v-else name="lines" :size="14" /><span class="cut">{{ place(t) }}</span></template>
          <span v-if="comments.get(t.key)" class="said" role="img" :aria-label="`${comments.get(t.key)} comment${comments.get(t.key) === 1 ? '' : 's'}`"><Icon name="chat" :size="16" />{{ comments.get(t.key) }}</span>
        </div>
        <p v-if="askOf(t)" class="asks"><i aria-hidden="true">?</i><span>{{ question(askOf(t)!) }}</span></p>
      </article>
      <template v-if="c === 'Waiting on you'">
        <a v-for="a in alone" :key="a.key" class="card tcard" :href="`#/you/${encodeURIComponent(a.key)}`">
          <span class="top"><span class="small grow cut">{{ a.data.from }}</span><span class="face" :style="{ background: colour(a.data.from) }"></span></span>
          <span class="asks only"><i aria-hidden="true">?</i><span>{{ question(a) }}</span></span>
        </a>
      </template>
      <button v-if="c === 'Open'" class="add" type="button" @click="$emit('add')"><Icon name="plus" :size="16" />Add a task</button>
      <p v-else-if="!count(c)" class="small none">Nothing here.</p>
    </section>
  </div>
</template>

<style scoped>
.columns { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 16px; }
.col { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; min-height: 120px; align-content: start; }
.small { font-size: 13.5px; line-height: 20px; color: var(--muted); }
/* The heads stay in sight under the bar of the page, while the cards scroll. */
header { position: sticky; z-index: 2; top: 72px; display: flex; align-items: center; gap: 8px; margin-top: -8px; padding: 8px 2px 6px; background: var(--wash); }
h2 { font-size: 15px; line-height: 24px; letter-spacing: 0; white-space: nowrap; }
header .later { margin-left: auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* A board can hold a thousand tasks: the browser draws a card only when it comes near the screen. */
.tcard { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 14px 16px; overflow-wrap: anywhere; color: inherit; text-decoration: none; cursor: pointer; content-visibility: auto; contain-intrinsic-height: auto 120px; }
.tcard:hover { border-color: #cfc7e6; }
.tcard.picked { border-color: var(--primary); box-shadow: 0 0 0 1px var(--primary); }
.tcard:has(.name:focus-visible) { outline: 2px solid var(--primary); outline-offset: 1px; }
.top { display: flex; gap: 8px; align-items: center; min-height: 22px; }
.name { padding: 0; border: 0; outline: 0; background: none; color: inherit; font-weight: 600; line-height: 24px; text-align: left; cursor: pointer; }
.done .name { color: var(--muted); font-weight: 500; }
.under { display: flex; gap: 8px; align-items: center; }
.said { flex: none; margin-left: auto; padding-left: 8px; display: inline-flex; gap: 6px; align-items: center; }
.asks { display: flex; gap: 10px; margin: 2px 0 0; padding-top: 10px; border-top: 1px solid var(--line); font-size: 14px; line-height: 20px; }
.asks.only { margin: 0; padding: 0; border: 0; font-size: 15px; line-height: 24px; font-weight: 600; }
.asks i { flex: none; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: var(--amber-soft); color: var(--amber); font-size: 12px; font-weight: 600; font-style: normal; }
.asks.only i { margin-top: 2px; }
.face.me { background: #d9d3f2; color: var(--primary); font-size: 13.5px; font-weight: 600; }
.face.me::before, .face.me::after { display: none; }
.add { justify-self: start; display: inline-flex; gap: 8px; align-items: center; height: 36px; padding: 0 10px; border: 0; border-radius: 10px; background: none; color: var(--muted); font-weight: 500; cursor: pointer; }
.add:hover { background: var(--soft); color: var(--fg); }
.none { margin: 0; padding: 0 2px; }
.pills { display: none; }
@media (max-width: 1200px) { .columns { grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 28px; } }
@media (max-width: 760px) {
  .pills { display: flex; gap: 8px; overflow-x: auto; margin: 0 -16px 14px; padding: 0 16px; scrollbar-width: none; }
  .pills button { flex: none; height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); font-weight: 500; }
  .pills [aria-pressed='true'] { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  .columns { grid-template-columns: minmax(0, 1fr); }
  .col { display: none; }
  .col.shown { display: grid; }
  .col header { display: none; }
}
</style>
