<script setup lang="ts">
// Every task on every project: as a board with rows, as a list, or as the backlog where a next week is planned. The words
// of the search and the filters hold for all three.
import { computed, ref, watch } from 'vue'
import BacklogView from './BacklogView.vue'
import Choose, { type Choice } from './Choose.vue'
import type { Making } from './Compose.vue'
import Finder from './Finder.vue'
import type { IconName } from './Icon.vue'
import Several from './Several.vue'
import TaskBoard from './TaskBoard.vue'
import TaskList from './TaskList.vue'
import { useAround } from './around'
import { BACKLOG_ORDERS, boardingIn } from './boarding'
import { changed, passesFilters, picked, search } from './find'
import { filters, part, week, words } from './finding'
import { isIn, PARTS, ROWS, type RowsBy } from './lanes'
import { useNarrow } from './narrow'
import { column, type Board } from './store'
import { dayWords, weekWords } from './weeks'

const props = defineProps<{ board: Board, view: 'tasks' | 'board' | 'backlog' }>()
defineEmits<{ make: [Making], allow: [] }>()
const { every, signs, weeks, shows, later, today, around } = useAround(props.board)
const said = computed(() => search(every.value, props.board.rows.updates.value, words.value, props.board.prefix.value))
const tasks = computed(() => (props.view === 'backlog' ? later.value : every.value)
  .filter((t) => said.value.has(t.key) && passesFilters(t.data, [column(t, props.board.waiting.value), column(t, [])], filters.value))
  .sort((a, b) => changed(b.data).localeCompare(changed(a.data))))

// How the board and the backlog are shown. The rows and the folds stay on this device.
const narrow = useNarrow()
const keeper = boardingIn(localStorage, props.board.storage)
const boarding = ref(keeper.read())
watch(boarding, (now) => keeper.keep(now))
const ICONS: Record<RowsBy, IconName> = { project: 'folder', area: 'area', agent: 'agents', priority: 'flag', label: 'tag', none: 'task' }
const rowChoices = computed((): Choice[] => ROWS.map(({ by, name, note }) => ({ value: by, name, note, icon: ICONS[by] })))
const groupName = (by: string) => (by === 'project' ? 'Project and area' : by === 'none' ? 'No groups' : ROWS.find((one) => one.by === by)!.name)
const rowsBy = (by: string) => { boarding.value = { ...boarding.value, rows: by as RowsBy, turned: [], folded: false } }

/** The week the board shows. Without one that runs, it shows everything. */
const shown = computed(() => week.value ?? weeks.value.now?.key ?? 'all')
const shownWeek = computed(() => props.board.rows.cycles.value.find(({ key }) => key === shown.value))
const weekChoices = computed((): Choice[] => {
  const near = weeks.value.near
  const all = shownWeek.value && !near.some(({ key }) => key === shown.value) ? [shownWeek.value, ...near] : near
  return [...all.map((one) => ({ value: one.key, name: weekWords(one), ...(one.key === weeks.value.now?.key ? { side: 'now' } : {}) })), { value: 'all', name: 'All weeks' }]
})
const weekName = computed(() => (shownWeek.value ? (narrow.value ? dayWords(shownWeek.value.data.starts) : weekWords(shownWeek.value)) : 'All'))
const lastly = computed(() => (shown.value === weeks.value.now?.key ? 'this week' : shownWeek.value ? 'that week' : ''))
const onBoard = computed(() => tasks.value.filter((task) => shows(task, shownWeek.value)))
const parts = computed(() => PARTS.map((one) => ({ ...one, count: onBoard.value.filter((task) => isIn(one.part, task, signs.value.get(task.key), today.value)).length })))
const inPart = computed(() => onBoard.value.filter((task) => isIn(part.value, task, signs.value.get(task.key), today.value)))

/** The tasks to change at once, by key. Only those the list shows count, so nobody changes a task they cannot see. */
const selecting = ref(false)
const keys = ref<string[]>([])
const selected = computed(() => {
  const now = new Set(keys.value.map((key) => props.board.tasks.currentKey(key)))
  return selecting.value ? tasks.value.filter((t) => now.has(t.key)) : []
})
const select = (key: string) => {
  const now = selected.value.map((t) => t.key)
  keys.value = now.includes(key) ? now.filter((k) => k !== key) : [...now, key]
  selecting.value = true
}
watch([selecting, () => props.view], ([on, view], [, before]) => { if (!on || view !== before) { selecting.value = false; keys.value = [] } })
const finder = ref<InstanceType<typeof Finder>>()
const stop = (fromBar: boolean) => { selecting.value = false; if (fromBar) finder.value?.focusSelect() }
const looking = computed(() => !!words.value || picked(filters.value) > 0)
const some = computed(() => (props.view === 'backlog' ? later.value : every.value).length > 0)
/** An older approval does not give labels, weeks and numbers. That matters once a task here has one. */
const missing = computed(() => props.board.sortingRefused.value && every.value.some((t) => t.data.labels?.length || t.data.cycle || t.data.number !== undefined))
</script>

<template>
  <div :class="{ wash: view === 'board' }">
    <Finder ref="finder" v-model:words="words" v-model:filters="filters" v-model:selecting="selecting" :board="board" :view="view" :count="view === 'board' ? onBoard.length : tasks.length">
      <template v-if="view === 'board'">
        <Choose v-if="weeks.near.length" label="Week" lead="Week" :now="weekName" :left="narrow" :parts="[{ id: 'week', on: shown, choices: weekChoices }]" @pick="(_, value) => { week = value }" />
        <Choose label="Rows" lead="Rows" :now="ROWS.find((one) => one.by === boarding.rows)!.name" :left="narrow" :parts="[{ id: 'rows', name: 'One row for each', on: boarding.rows, choices: rowChoices }]" @pick="(_, value) => rowsBy(value)">
          <template #default="{ close }">
            <span v-if="boarding.rows !== 'none'" class="more">
              <button type="button" role="menuitem" @click="boarding = { ...boarding, folded: !boarding.folded, turned: [] }; close()">{{ boarding.folded ? 'Open the rows' : 'Fold all rows to one line' }}</button>
              <button type="button" role="menuitemcheckbox" :aria-checked="boarding.hide" @click="boarding = { ...boarding, hide: !boarding.hide }"><span class="grow">Hide empty rows</span><i class="switch" :class="{ on: boarding.hide }"></i></button>
            </span>
          </template>
        </Choose>
      </template>
      <template v-else-if="view === 'backlog'">
        <Choose label="Group" lead="Group" :now="narrow && boarding.group === 'project' ? 'Project' : groupName(boarding.group)" :left="narrow" :parts="[{ id: 'group', on: boarding.group, choices: rowChoices.filter(({ value }) => ['project', 'priority', 'label', 'none'].includes(value)).map(({ value, icon }) => ({ value, icon, name: groupName(value) })) }]" @pick="(_, value) => { boarding = { ...boarding, group: value as RowsBy } }" />
        <Choose label="Order" lead="Order" :now="BACKLOG_ORDERS.find((one) => one.value === boarding.order)!.name" :left="narrow" :parts="[{ id: 'order', on: boarding.order, choices: BACKLOG_ORDERS }]" @pick="(_, value) => { boarding = { ...boarding, order: value as typeof boarding.order } }" />
      </template>
    </Finder>
    <div v-if="view === 'board' && onBoard.length" class="parts" role="group" aria-label="Show">
      <button v-for="p in parts" :key="p.part" type="button" :class="{ you: p.part === 'you' && p.count }" :aria-pressed="part === p.part" @click="part = p.part">{{ p.name }}<b v-if="p.part !== 'all'">{{ p.count }}</b></button>
    </div>
    <div :class="view === 'tasks' || !tasks.length ? 'inner' : 'full'">
    <p v-if="missing" class="missing">Some tasks have labels, weeks or numbers that Recall may not read yet. <button type="button" class="link" @click="$emit('allow')">Allow it on Hypersona</button></p>
    <p v-if="!tasks.length && looking && some" class="empty" role="status">No task matches. Clear {{ picked(filters) ? 'a filter' : 'the search' }} to see more.</p>
    <p v-else-if="!tasks.length && board.loaded.value === 'opening'" class="empty" role="status">Opening your tasks…</p>
    <p v-else-if="!tasks.length && view === 'backlog'" class="empty">Nothing waits for a later week. A task that nobody has to start yet goes here: open it and press Backlog.</p>
    <p v-else-if="!tasks.length" class="empty">No tasks yet. <button type="button" class="link" @click="$emit('make', 'task')">Add a task</button></p>
    <template v-else-if="view === 'board'">
      <p v-if="!onBoard.length && looking" class="empty" role="status">No task {{ shownWeek ? `for ${weekWords(shownWeek, true)}` : 'on the board' }} matches. Clear {{ picked(filters) ? 'a filter' : 'the search' }} to see more.</p>
      <p v-else-if="!onBoard.length" class="empty">Nothing is planned for {{ shownWeek ? weekWords(shownWeek, true) : 'now' }}. <a class="link" href="#/backlog">Open the backlog</a></p>
      <p v-else-if="!inPart.length" class="empty" role="status">{{ part === 'you' ? 'Nothing waits for you here.' : part === 'late' ? 'Nothing is late.' : 'No task can start now.' }} <button type="button" class="link" @click="part = 'all'">Show everything</button></p>
      <TaskBoard v-else v-model:boarding="boarding" :board="board" :tasks="inPart" :signs="signs" :last="lastly" />
    </template>
    <BacklogView v-else-if="view === 'backlog'" :board="board" :tasks="tasks" :boarding="boarding" :weeks="weeks" :around="around" :signs="signs" />
    <TaskList v-else :board="board" :tasks="tasks" :words="words" :said="said" :selecting="selecting" :selected="selected" @select="select" />
    </div>
    <Several v-if="view === 'tasks'" :board="board" :selecting="selecting" :selected="selected" @stop="stop" />
  </div>
</template>

<style scoped>
.missing { color: var(--muted); margin: 0 0 18px; }
.full .missing { margin: 16px 32px; }
.link { color: var(--primary); }
.parts { display: flex; gap: 8px; padding: 16px 32px 4px; }
.parts button { flex: none; display: inline-flex; gap: 7px; align-items: center; height: 32px; padding: 0 11px; border: 1px solid var(--line); border-radius: 9px; background: var(--card); color: var(--muted); font-size: 13.5px; font-weight: 500; line-height: 20px; white-space: nowrap; cursor: pointer; }
.parts b { color: var(--fg); }
.parts .you, .parts .you b { color: var(--amber); }
.parts .you { background: var(--amber-soft); border-color: #f6dcc2; }
.parts [aria-pressed='true'] { background: var(--tint); border-color: #dcd4f5; color: var(--primary); font-weight: 600; }
.parts .you[aria-pressed='true'] { background: var(--amber-soft); border-color: var(--amber); color: var(--amber); }
.more { display: block; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
.more button { display: flex; gap: 10px; align-items: center; width: 100%; min-height: 40px; padding: 4px 10px; border: 0; border-radius: 9px; background: none; text-align: left; cursor: pointer; }
.more button:hover { background: var(--tint); }
.switch { flex: none; position: relative; width: 36px; height: 22px; border-radius: 11px; background: #cfcadc; }
.switch::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform 0.15s; }
.switch.on { background: var(--primary); }
.switch.on::after { transform: translateX(14px); }
@media (max-width: 1500px) { .parts { padding-inline: 24px; } }
@media (max-width: 760px) { .parts { padding: 12px 16px; overflow-x: auto; scrollbar-width: none; } }
</style>
