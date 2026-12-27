<script setup lang="ts">
// Tasks as rows, grouped by where they stand, the most urgent first. A row opens the same card as on the board.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, nextTick, ref } from 'vue'
import Found from './Found.vue'
import Priority from './Priority.vue'
import TaskSheet from './TaskSheet.vue'
import { byPriority, changed, plain, snippet, taskNumber, whoHas, type Kept } from './find'
import { COLUMNS, ago, colour, column, tone, type Board, type Column, type Task, type Update } from './store'

const props = defineProps<{ board: Board, tasks: Row<Task>[], words: string, said: Map<string, Kept<Update> | undefined>, selecting: boolean, selected: Row<Task>[] }>()
const emit = defineEmits<{ select: [string] }>()
/** What moves now comes first, and what is finished last. */
const ORDER: Column[] = ['Working', 'Waiting on you', 'Review', 'Open', 'Done']
const groups = computed(() => {
  const by = new Map<Column, Row<Task>[]>(ORDER.map((c) => [c, []]))
  for (const task of props.tasks) by.get(column(task, props.board.waiting.value))!.push(task)
  return ORDER.map((c) => ({ ...COLUMNS.find((one) => one.column === c)!, tasks: by.get(c)!.sort(byPriority) })).filter((group) => group.tasks.length)
})
const names = (rows: { key: string, data: { name: string } }[]) => new Map(rows.map((row) => [row.key, row.data.name]))
const projects = computed(() => names(props.board.rows.projects.value))
const cycles = computed(() => names(props.board.rows.cycles.value))
const labels = computed(() => names(props.board.rows.labels.value))
const labelsOf = (task: Row<Task>) => (task.data.labels ?? []).map((key) => labels.value.get(key)).filter((name): name is string => !!name).sort((a, b) => a.localeCompare(b))
/** How many labels the column shows before it counts the rest, so the names keep their room. */
const LABELS = 2
const nameOf = (who: string) => (who === 'you' ? 'You' : who)

const opened = ref<string>()
const openTask = computed(() => props.board.rows.tasks.value.find((t) => opened.value !== undefined && t.key === props.board.tasks.currentKey(opened.value)))
/** While selecting, a press anywhere on a row selects it. */
const press = (key: string) => { if (props.selecting) emit('select', key); else opened.value = key }
const selectedKeys = computed(() => new Set(props.selected.map((task) => task.key)))
const list = ref<HTMLElement>()
/** Closing a card gives the focus back to its row, also when the task moved to another group meanwhile. */
async function close() {
  const key = openTask.value?.key
  opened.value = undefined
  await nextTick()
  const row = [...(list.value?.querySelectorAll<HTMLElement>('[data-task]') ?? [])].find((r) => r.dataset.task === key)
  row?.querySelector<HTMLElement>('.name')?.focus({ preventScroll: true })
}
</script>

<template>
  <div ref="list" class="list" :class="{ selecting }">
    <section v-for="g in groups" :key="g.column" :aria-label="g.label">
      <header><i class="dot" :style="{ background: g.dot }"></i><h2>{{ g.label }}</h2><span>{{ g.tasks.length }}</span></header>
      <div class="card rows">
        <div v-for="t in g.tasks" :key="t.key" class="line" :class="{ picked: openTask?.key === t.key || selectedKeys.has(t.key) }" :data-task="t.key" @click="press(t.key)">
          <button type="button" class="tick" role="checkbox" :aria-checked="selectedKeys.has(t.key)" :aria-label="`Select ${t.data.name}`" @click.stop="emit('select', t.key)">
            <svg v-if="selectedKeys.has(t.key)" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5.2l2.1 2.1L8 3" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round" /></svg>
          </button>
          <Priority :priority="t.data.priority" />
          <span class="num"><Found :text="taskNumber(t.data.number, board.prefix.value)" :words="words" /></span>
          <span class="what">
            <button type="button" class="name" :class="{ done: g.column === 'Done' }" @click.stop="press(t.key)"><Found :text="t.data.name" :words="words" /></button>
            <small v-if="said.get(t.key)" class="said"><b>{{ nameOf(said.get(t.key)!.data.from) }}</b> <Found :text="snippet(said.get(t.key)!.data.text, words)" :words="plain(words)" /></small>
            <small class="under">
              <span v-if="t.data.number !== undefined" class="its-number">{{ taskNumber(t.data.number, board.prefix.value) }}</span>
              <span v-for="l in labelsOf(t)" :key="l"><i class="dot" :style="{ background: `var(--${tone(l)})` }"></i>{{ l }}</span>
              <span v-if="t.data.project" class="its-project">{{ projects.get(t.data.project) }}</span>
            </small>
          </span>
          <span class="labels" :title="labelsOf(t).join(', ')"><span v-for="l in labelsOf(t).slice(0, LABELS)" :key="l"><i class="dot" :style="{ background: `var(--${tone(l)})` }"></i><span>{{ l }}</span></span><small v-if="labelsOf(t).length > LABELS" :aria-label="`and ${labelsOf(t).length - LABELS} more labels`">+{{ labelsOf(t).length - LABELS }}</small></span>
          <span class="project">{{ t.data.project && projects.get(t.data.project) }}</span>
          <span class="cycle">{{ t.data.cycle && cycles.get(t.data.cycle) }}</span>
          <span class="who">
            <span v-if="whoHas(t.data)" class="face" :class="{ me: whoHas(t.data) === 'you' }" role="img" :aria-label="nameOf(whoHas(t.data)!)" :title="nameOf(whoHas(t.data)!)"
              :style="whoHas(t.data) === 'you' ? {} : { background: colour(whoHas(t.data)!) }">{{ whoHas(t.data) === 'you' ? board.name[0]?.toUpperCase() : '' }}</span>
            <span v-else class="nobody" role="img" aria-label="Anyone can claim" title="Anyone can claim"></span>
          </span>
          <span class="when">{{ ago(changed(t.data)) }}</span>
        </div>
      </div>
    </section>
  </div>
  <Teleport to="body"><TaskSheet v-if="openTask" :key="opened" :board="board" :task="openTask" @close="close" @open="opened = $event" /></Teleport>
</template>

<style scoped>
.list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 26px; }
.list header { display: flex; gap: 9px; align-items: center; padding: 0 6px 10px; }
.list h2 { font-size: 14px; }
.list header .dot { width: 9px; height: 9px; }
.list header span { color: var(--muted); font-size: 13px; }
.rows { overflow: hidden; }
/* A board can hold a thousand tasks: the browser draws a row only when it comes near the screen. */
.line { display: grid; grid-template-columns: 18px 16px 66px minmax(0, 1fr) auto 118px 72px 24px 88px; gap: 14px; align-items: center; min-height: 52px; box-sizing: border-box; padding: 8px 20px 8px 16px; cursor: pointer; content-visibility: auto; contain-intrinsic-height: auto 52px; }
.line:hover { background: #fbfafd; }
.line.picked { background: #f4f1fc; }
.tick { width: 18px; height: 18px; box-sizing: border-box; border-radius: 6px; border: 1.5px solid #cfcadc; background: var(--card); display: grid; place-items: center; padding: 0; cursor: pointer; opacity: 0; }
.line:hover .tick, .tick:focus-visible, .selecting .tick { opacity: 1; }
.tick[aria-checked='true'] { background: var(--primary); border-color: var(--primary); }
.num, .project, .cycle, .when { color: var(--muted); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.num { font-variant-numeric: tabular-nums; }
.when { text-align: right; }
.what { min-width: 0; }
.name { font: inherit; font-size: 14.5px; font-weight: 500; line-height: 1.4; text-align: left; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; overflow-wrap: anywhere; }
.name.done { color: var(--muted); font-weight: 400; }
.under { display: none; }
/* Room for the whole piece, so what was found is never cut off. */
.said { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; color: var(--muted); font-size: 12.5px; line-height: 1.45; margin-top: 3px; overflow-wrap: anywhere; }
.said b { font-weight: 500; color: var(--fg); }
.labels { display: flex; gap: 12px; align-items: center; }
.labels > span, .under span { display: inline-flex; gap: 6px; align-items: center; font-size: 12.5px; color: #4b4563; white-space: nowrap; }
.labels > span > span { max-width: 124px; overflow: hidden; text-overflow: ellipsis; }
.labels small { color: var(--muted); font-size: 12px; }
.dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
.who { display: grid; }
.face.me { background: #d9d3f2; color: var(--primary); font-size: 11px; font-weight: 600; }
.face.me::before, .face.me::after { display: none; }
.nobody { width: 22px; height: 22px; box-sizing: border-box; border-radius: 50%; border: 1.5px dashed #cfcadc; }
/* Narrower, the labels go under the name, where they wrap. */
@media (max-width: 1300px) {
  .labels { display: none; }
  .under { display: flex; flex-wrap: wrap; gap: 3px 10px; margin-top: 4px; }
  .under:empty { display: none; }
  .under span { white-space: normal; overflow-wrap: anywhere; }
}
@media (max-width: 1300px) and (min-width: 761px) {
  .line { grid-template-columns: 18px 16px 66px minmax(0, 1fr) 118px 72px 24px 88px; }
  .under .its-number, .under .its-project { display: none; }
}
@media (max-width: 1100px) and (min-width: 761px) {
  .line { grid-template-columns: 18px 16px 66px minmax(0, 1fr) 24px 88px; }
  .project, .cycle { display: none; }
  .under .its-project { display: inline-flex; }
}
@media (max-width: 760px) {
  .list { gap: 22px; }
  .line { grid-template-columns: 16px minmax(0, 1fr) 24px; gap: 12px; padding: 13px 16px; min-height: 64px; contain-intrinsic-height: auto 68px; }
  .tick, .num, .project, .cycle, .when { display: none; }
  .selecting .line { grid-template-columns: 22px 16px minmax(0, 1fr) 24px; }
  .selecting .tick { display: grid; width: 22px; height: 22px; border-radius: 8px; }
  .name { font-size: 15px; line-height: 1.35; }
  .under span { color: var(--muted); }
}
</style>
