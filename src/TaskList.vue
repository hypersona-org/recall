<script setup lang="ts">
// Tasks as rows, grouped by where they stand, the most urgent first. A row opens the same card as on the board.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed } from 'vue'
import Found from './Found.vue'
import Icon from './Icon.vue'
import Priority from './Priority.vue'
import { byPriority, commentCounts, plain, snippet, taskNumber, whoHas, type Kept } from './find'
import { opened } from './opened'
import { BY_NEED, COLUMNS, colour, column, keyNow, tone, type Board, type Column, type Task, type Update } from './store'
import { dueToday } from './today'

const props = defineProps<{ board: Board, tasks: Row<Task>[], words: string, said: Map<string, Kept<Update> | undefined>, selecting: boolean, selected: Row<Task>[] }>()
const emit = defineEmits<{ select: [string] }>()
const groups = computed(() => {
  const by = new Map<Column, Row<Task>[]>(BY_NEED.map((c) => [c, []]))
  for (const task of props.tasks) by.get(column(task, props.board.waiting.value))!.push(task)
  return BY_NEED.map((c) => ({ ...COLUMNS.find((one) => one.column === c)!, tasks: by.get(c)!.sort(byPriority) })).filter((group) => group.tasks.length)
})
const names = (rows: { key: string, data: { name: string } }[]) => new Map(rows.map((row) => [row.key, row.data.name]))
const projects = computed(() => names(props.board.rows.projects.value))
const labels = computed(() => names(props.board.rows.labels.value))
const labelsOf = (task: Row<Task>) => (task.data.labels ?? []).map((key) => labels.value.get(key)).filter((name): name is string => !!name).sort((a, b) => a.localeCompare(b))
const nameOf = (who: string) => (who === 'you' ? 'You' : who)

const comments = computed(() => commentCounts(props.board.rows.updates.value))
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const now = new Date()
const dueIn = (due: string) => (dueToday(due, now) ? 'Today' : DAY.format(new Date(due)))

const openKey = computed(() => opened.value && keyNow(props.board, 'tasks', opened.value))
/** While selecting, a press anywhere on a row selects it. */
const press = (key: string) => { if (props.selecting) emit('select', key); else opened.value = key }
const selectedKeys = computed(() => new Set(props.selected.map((task) => task.key)))
</script>

<template>
  <div class="list" :class="{ selecting }">
    <section v-for="g in groups" :key="g.column" :aria-label="g.label">
      <header><i class="spot" :style="{ background: g.dot }"></i><h2>{{ g.label }}</h2><span>{{ g.tasks.length }}</span></header>
      <div v-for="t in g.tasks" :key="t.key" class="line" :class="{ picked: openKey === t.key || selectedKeys.has(t.key) }" :data-task="t.key" @click="press(t.key)">
        <span class="sign">
          <Priority :priority="t.data.priority" />
          <button type="button" class="tick" role="checkbox" :aria-checked="selectedKeys.has(t.key)" :aria-label="`Select ${t.data.name}`" @click.stop="emit('select', t.key)">
            <svg v-if="selectedKeys.has(t.key)" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5.2l2.1 2.1L8 3" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round" /></svg>
          </button>
        </span>
        <span class="num"><Found :text="taskNumber(t.data.number, board.prefix.value)" :words="words" /></span>
        <span class="what">
          <button type="button" class="name" :class="{ done: g.column === 'Done' }" @click.stop="press(t.key)"><Found :text="t.data.name" :words="words" /></button>
          <small v-if="said.get(t.key)" class="said"><b>{{ nameOf(said.get(t.key)!.data.from) }}</b> <Found :text="snippet(said.get(t.key)!.data.text, words)" :words="plain(words)" /></small>
          <small class="under">
            <span v-if="t.data.number !== undefined">{{ taskNumber(t.data.number, board.prefix.value) }}</span>
            <span v-if="t.data.project && projects.get(t.data.project)"><i class="spot" :style="{ background: `var(--spot-${tone(projects.get(t.data.project)!)})` }"></i>{{ projects.get(t.data.project) }}</span>
            <span v-for="l in labelsOf(t)" :key="l">{{ l }}</span>
          </small>
        </span>
        <span class="labels" :title="labelsOf(t).join(', ')"><span class="cut">{{ labelsOf(t)[0] }}</span><small v-if="labelsOf(t).length > 1" :aria-label="`and ${labelsOf(t).length - 1} more`">+{{ labelsOf(t).length - 1 }}</small></span>
        <span class="project"><template v-if="t.data.project && projects.get(t.data.project)"><i class="spot" :style="{ background: `var(--spot-${tone(projects.get(t.data.project)!)})` }"></i><span class="cut">{{ projects.get(t.data.project) }}</span></template></span>
        <span class="who" :title="whoHas(t.data) ? nameOf(whoHas(t.data)!) : 'Anyone can take it'">
          <span v-if="whoHas(t.data)" class="face" :class="{ me: whoHas(t.data) === 'you' }" :style="whoHas(t.data) === 'you' ? {} : { background: colour(whoHas(t.data)!) }" aria-hidden="true">{{ whoHas(t.data) === 'you' ? board.name[0]?.toUpperCase() : '' }}</span>
          <span v-else class="nobody" aria-hidden="true"></span>
          <span class="cut" :class="{ anyone: !whoHas(t.data) }">{{ whoHas(t.data) ? nameOf(whoHas(t.data)!) : 'Anyone' }}</span>
        </span>
        <span class="due">{{ t.data.due && dueIn(t.data.due) }}</span>
        <span class="comments"><span v-if="comments.get(t.key)" role="img" :aria-label="`${comments.get(t.key)} comment${comments.get(t.key) === 1 ? '' : 's'}`"><Icon name="chat" :size="16" />{{ comments.get(t.key) }}</span></span>
      </div>
    </section>
  </div>
</template>

<style scoped>
.list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 28px; }
.list header { display: flex; gap: 8px; align-items: center; padding: 0 8px 8px; }
.list h2 { font-size: 15px; line-height: 24px; letter-spacing: 0; }
.list header span { color: var(--muted); font-size: 13.5px; }
/* A board can hold a thousand tasks: the browser draws a row only when it comes near the screen. */
.line { display: grid; grid-template-columns: 18px 66px minmax(0, 1fr) 132px 164px 168px 64px 40px; gap: 14px; align-items: center; min-height: 52px; padding: 8px; border-bottom: 1px solid var(--line); cursor: pointer; content-visibility: auto; contain-intrinsic-height: auto 52px; }
.line:hover { background: var(--wash); }
.line.picked { background: var(--tint); }
/* The tick box takes the place of the priority. */
.sign { display: grid; place-items: center start; }
.sign > * { grid-area: 1 / 1; }
.tick { width: 18px; height: 18px; border-radius: 6px; border: 1.5px solid #cfcadc; background: var(--card); display: grid; place-items: center; padding: 0; cursor: pointer; opacity: 0; }
.line:hover .tick, .tick:focus-visible, .selecting .tick { opacity: 1; }
.tick[aria-checked='true'] { background: var(--primary); border-color: var(--primary); }
.num, .labels, .due, .comments { color: var(--muted); font-size: 13.5px; line-height: 20px; white-space: nowrap; }
.num { overflow: hidden; text-overflow: ellipsis; }
.labels, .project, .who, .comments span { min-width: 0; display: flex; gap: 8px; align-items: center; }
.project, .who { font-size: 14px; line-height: 20px; }
.comments span { justify-content: flex-end; gap: 6px; }
.labels small { font-size: inherit; }
.anyone { color: var(--muted); }
.what { min-width: 0; }
.name { padding: 0; border: 0; background: none; color: inherit; font-weight: 500; line-height: 24px; text-align: left; cursor: pointer; overflow-wrap: anywhere; }
.name.done { color: var(--muted); }
.under { display: none; }
/* Room for the whole piece, so what was found is never cut off. */
.said { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; color: var(--muted); font-size: 13.5px; line-height: 20px; margin-top: 2px; overflow-wrap: anywhere; }
.said b { font-weight: 500; color: var(--fg); }
.face.me { background: #d9d3f2; color: var(--primary); font-size: 13.5px; font-weight: 600; }
.face.me::before, .face.me::after { display: none; }
.nobody { flex: none; width: 22px; height: 22px; border-radius: 50%; border: 1.5px dashed #cfcadc; }
@media (hover: none) { .list:not(.selecting) .tick { display: none; } }
@media (max-width: 1500px) and (min-width: 761px) {
  .line { grid-template-columns: 18px 66px minmax(0, 1fr) 144px 144px 40px; }
  .labels, .due { display: none; }
}
@media (max-width: 1100px) and (min-width: 761px) {
  .line { grid-template-columns: 18px 66px minmax(0, 1fr) 132px 22px 40px; }
  .who .cut { display: none; }
}
@media (max-width: 760px) {
  .line { grid-template-columns: 18px minmax(0, 1fr) 22px; align-items: start; padding: 13px 0; min-height: 64px; contain-intrinsic-height: auto 76px; }
  .list header { padding: 0 0 6px; }
  .sign { margin-top: 3px; }
  .num, .labels, .project, .due, .comments, .who .cut { display: none; }
  .selecting .line { grid-template-columns: 22px minmax(0, 1fr) 22px; }
  .selecting .tick { width: 22px; height: 22px; border-radius: 8px; }
  .under { display: flex; flex-wrap: wrap; gap: 2px 12px; margin-top: 4px; color: var(--muted); font-size: 13.5px; line-height: 20px; }
  .under span { display: inline-flex; gap: 6px; align-items: center; overflow-wrap: anywhere; }
}
</style>
