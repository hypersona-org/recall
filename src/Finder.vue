<script setup lang="ts">
// The bar above the tasks: the views, what the page adds to them, and the filters, which open beside their button, and as a sheet from the bottom
// on a phone. Under it stands what holds back tasks: the picked filters, and the words the search brought along.
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import Icon from './Icon.vue'
import PageBar from './PageBar.vue'
import Priority from './Priority.vue'
import { useDay } from './day'
import { FACETS, PRIORITIES, cyclesAround, noFilters, picked, whoHas, type Facet, type Filters } from './find'
import TaskViews from './TaskViews.vue'
import { byEnd } from './lanes'
import type { TaskPriority } from './kinds/task'
import { BY_NEED, COLUMNS, colour, tone, type Board } from './store'
import { weekWords, type Week } from './weeks'

const props = defineProps<{ board: Board, view: 'tasks' | 'board' | 'backlog', count: number }>()
const words = defineModel<string>('words', { required: true })
const filters = defineModel<Filters>('filters', { required: true })
const selecting = defineModel<boolean>('selecting', { required: true })

interface Option { value: string, name: string, dot?: string, priority?: TaskPriority, face?: string }
const byName = (a: Option, b: Option) => a.name.localeCompare(b.name, 'en', { numeric: true })
const today = useDay()
const cycles = computed(() => cyclesAround(props.board.rows.cycles.value, today.value))
/** All values of each facet, and how many to show before More: a board can have a hundred cycles. */
const FIRST = 12
const NAMES: Record<Facet, string> = { status: 'Status', priority: 'Priority', label: 'Label', cycle: 'Week', project: 'Project', who: 'Who' }
const facets = computed<{ facet: Facet, name: string, all: Option[], first: Option[] }[]>(() => {
  const named = (rows: { key: string, data: { name: string } }[]) => rows.map(({ key, data }): Option => ({ value: key, name: data.name }))
  const labels = named(props.board.rows.labels.value).map((o) => ({ ...o, dot: `var(--${tone(o.name)})` })).sort(byName)
  const weeks = (rows: Week[]) => rows.map((week): Option => ({ value: week.key, name: weekWords(week) }))
  const projects = named([...props.board.rows.projects.value].sort(byEnd))
  const who = [...new Set(props.board.rows.tasks.value.map((t) => whoHas(t.data)).filter((w): w is string => !!w))]
    .map((w): Option => ({ value: w, name: w === 'you' ? 'You' : w, face: w })).sort((a, b) => Number(a.value === 'you') - Number(b.value === 'you') || byName(a, b))
  const some = (facet: Facet, all: Option[], first = all.slice(0, FIRST)) => ({ facet, name: NAMES[facet], all, first })
  return [
    some('status', BY_NEED.map((c) => COLUMNS.find((s) => s.column === c)!).map((s) => ({ value: s.column, name: s.label, dot: s.dot }))),
    some('priority', PRIORITIES.map((p) => ({ value: p, name: p, priority: p }))),
    some('label', labels), some('cycle', weeks(cycles.value.all), weeks(cycles.value.near)),
    some('project', projects), some('who', who),
  ].filter((f) => f.all.length)
})
const more = ref<Facet[]>([])
/** The first ones, and any other that is picked, so a picked value never hides. */
const shown = (f: typeof facets.value[number]) => (more.value.includes(f.facet) ? f.all
  : f.all.filter((o) => f.first.some((one) => one.value === o.value) || filters.value[f.facet].includes(o.value)))

const chosen = computed(() => picked(filters.value))
const toggle = (facet: Facet, value: string) => {
  const now = filters.value[facet]
  filters.value = { ...filters.value, [facet]: now.includes(value) ? now.filter((v) => v !== value) : [...now, value] }
}
const clear = () => { filters.value = noFilters() }
/** What is picked, also a value no task or thing has any more, so what holds back tasks can always be taken off. */
const applied = computed(() => FACETS.flatMap((facet) => {
  const known = facets.value.find((f) => f.facet === facet)
  return filters.value[facet].map((value) => ({ facet, value, of: NAMES[facet], name: known?.all.find((o) => o.value === value)?.name ?? (facet !== 'who' ? 'Not there any more' : value === 'you' ? 'You' : value) }))
}))

const selectButton = ref<HTMLButtonElement>()
defineExpose({ focusSelect: () => selectButton.value?.focus({ preventScroll: true }) })

const open = ref(false)
const button = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const narrow = matchMedia('(max-width: 760px)')
const phone = ref(narrow.matches)
const resized = () => { phone.value = narrow.matches }
async function show() {
  open.value = true
  await nextTick()
  panel.value?.focus({ preventScroll: true })
}
function close(back = true) {
  if (!open.value) return
  open.value = false
  if (back) button.value?.focus({ preventScroll: true })
}
const outside = (event: MouseEvent) => {
  const at = event.target as Node
  // A chip that was pressed may be gone from the panel by now, so a target that left the page is not outside.
  if (open.value && at.isConnected && !panel.value?.contains(at) && !button.value?.contains(at)) close(false)
}
const key = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
onMounted(() => { narrow.addEventListener('change', resized); addEventListener('click', outside); addEventListener('keydown', key) })
onUnmounted(() => { narrow.removeEventListener('change', resized); removeEventListener('click', outside); removeEventListener('keydown', key) })
</script>

<template>
  <PageBar title="Tasks">
    <div class="finder">
    <TaskViews :now="view" />
    <span class="grow"></span><span v-if="view === 'tasks'" class="count">{{ count }} {{ count === 1 ? 'task' : 'tasks' }}</span>
    <slot />
    <div class="anchor">
      <button ref="button" type="button" class="ghost filter" :aria-label="chosen ? `Filter, ${chosen} picked` : 'Filter'" aria-haspopup="dialog" :aria-expanded="open" @click="open ? close() : show()">
        <Icon name="filter" :size="16" />
        <b v-if="chosen">{{ chosen }}</b>
      </button>
      <Teleport to="body" :disabled="!phone">
        <div v-if="open" class="scrim"></div>
        <div v-if="open" ref="panel" class="panel" role="dialog" aria-label="Filter" :aria-modal="phone" tabindex="-1">
          <i class="grab" aria-hidden="true"></i>
          <header><h2>Filter</h2><button v-if="chosen" type="button" class="clear" @click="clear">Clear all</button></header>
          <div class="facets">
            <section v-for="f in facets" :key="f.facet" role="group" :aria-label="f.name">
              <h3>{{ f.name }}</h3>
              <div class="options">
                <button v-for="o in shown(f)" :key="o.value" type="button" :aria-pressed="filters[f.facet].includes(o.value)" @click="toggle(f.facet, o.value)">
                  <i v-if="o.dot" class="dot" :style="{ background: o.dot }"></i>
                  <Priority v-if="o.priority" :priority="o.priority" aria-hidden="true" />
                  <span v-if="o.face" class="face" :style="{ background: o.face === 'you' ? '#b9aee6' : colour(o.face) }"></span><span>{{ o.name }}</span>
                </button>
                <button v-if="f.all.length > f.first.length && !more.includes(f.facet)" type="button" class="more" :aria-label="`Show every ${f.name.toLowerCase()}`" @click="more = [...more, f.facet]">More</button>
              </div>
            </section>
          </div>
          <button type="button" class="primary show" @click="close()">Show {{ count }} {{ count === 1 ? 'task' : 'tasks' }}</button>
        </div>
      </Teleport>
    </div>
    <button v-if="view === 'tasks'" ref="selectButton" type="button" class="ghost select" @click="selecting = !selecting">{{ selecting ? 'Cancel' : 'Select' }}</button>
    </div>
  </PageBar>
  <div v-if="applied.length || words" class="applied">
    <button v-if="words" type="button" :aria-label="`Remove Search ${words}`" @click="words = ''"><span>Search</span>{{ words }}<i aria-hidden="true">✕</i></button>
    <button v-for="a in applied" :key="a.facet + a.value" type="button" :aria-label="`Remove ${a.of} ${a.name}`" @click="toggle(a.facet, a.value)"><span>{{ a.of }}</span>{{ a.name }}<i aria-hidden="true">✕</i></button>
    <button type="button" class="clear" @click="clear(); words = ''">Clear</button>
  </div>
</template>

<style scoped>
.finder { flex: 1; width: 0; min-width: 0; display: flex; gap: 12px; align-items: center; }
.count { color: var(--muted); font-size: 13.5px; white-space: nowrap; }
@media (max-width: 900px) { .count { display: none; } }
.filter b { min-width: 18px; height: 18px; border-radius: 9px; background: var(--primary); color: #fff; font-size: 13.5px; display: grid; place-items: center; }
.anchor { position: relative; }
.filter { position: relative; width: 36px; flex: none; padding: 0; justify-content: center; }
.filter b { position: absolute; top: -6px; right: -6px; }
.panel { position: absolute; z-index: 25; top: calc(100% + 8px); right: 0; width: 600px; box-sizing: border-box; padding: 20px 24px 22px; background: var(--card); color: var(--fg); border: 1px solid var(--line); border-radius: 20px; box-shadow: 0 18px 48px rgb(41 31 97 / 0.16); display: grid; gap: 14px; outline: 0; }
.panel header { display: flex; justify-content: space-between; align-items: center; }
.facets { display: grid; gap: 14px; max-height: 56vh; overflow-y: auto; overscroll-behavior: contain; }
.facets section { display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: 12px; align-items: start; }
.panel h3 { font-size: 13.5px; font-weight: 500; color: var(--muted); margin: 7px 0 0; }
.options { display: flex; flex-wrap: wrap; gap: 6px; overflow-wrap: anywhere; }
.options button { max-width: 100%; display: inline-flex; gap: 7px; align-items: center; min-height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--line); background: var(--card); font-size: 13.5px; text-align: left; cursor: pointer; }
.options [aria-pressed='true'] { background: #eeebf9; border-color: #b9aee6; color: var(--primary); font-weight: 500; }
.options .dot, .options .face { flex: none; }
.options .more { border-color: transparent; color: var(--muted); }
.dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.face { width: 17px; height: 17px; }
.show { justify-self: end; height: 38px; padding: 0 18px; }
.grab, .scrim { display: none; }
.clear { border: 0; background: none; color: var(--muted); font-size: 13.5px; cursor: pointer; }
.applied { display: flex; flex-wrap: wrap; gap: 8px; padding: 16px 32px 0; }
@media (max-width: 1500px) { .applied { padding: 16px 24px 0; } }
.applied button:not(.clear) { display: inline-flex; gap: 6px; align-items: center; height: 30px; padding: 0 10px 0 12px; border: 0; border-radius: 999px; background: #eeebf9; color: var(--primary); font-size: 13.5px; font-weight: 500; cursor: pointer; }
.applied span { font-weight: 400; opacity: 0.75; }
.applied i { font-style: normal; font-size: 10px; opacity: 0.6; margin-left: 2px; }
@media (max-width: 760px) {
  .finder { gap: 8px; }
  .select { height: 40px; padding: 0 12px; }
  .anchor { position: static; }
  .filter { height: 40px; width: 40px; }
  .scrim { display: block; position: fixed; inset: 0; z-index: 49; background: rgb(23 19 41 / 0.28); }
  .panel { position: fixed; z-index: 50; inset: auto 0 0 0; width: auto; max-height: 88dvh; grid-template-rows: auto auto minmax(0, 1fr) auto; border-radius: 26px 26px 0 0; border: 0; padding: 10px 20px calc(env(safe-area-inset-bottom) + 28px); gap: 16px; }
  .facets { max-height: none; gap: 16px; }
  .grab { display: block; width: 38px; height: 4px; border-radius: 2px; background: #d9d5e4; justify-self: center; }
  .facets section { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .panel h3 { margin: 0; }
  .options button { min-height: 38px; padding: 0 14px; font-size: 15px; }
  .face { width: 20px; height: 20px; }
  .show { justify-self: stretch; height: 50px; border-radius: 16px; font-size: 15px; }
  .applied { flex-wrap: nowrap; overflow-x: auto; padding: 12px 16px 0; scrollbar-width: none; }
  .applied button { flex: none; }
}
/* A phone gives the four views a row of their own. */
@media (max-width: 760px) {
  .finder { flex-wrap: wrap; gap: 8px 6px; }
  .finder :deep(.segment) { flex: 1 0 100%; }
  .finder :deep(.segment a) { flex: 1; justify-content: center; padding: 0 4px; text-align: center; }
  .finder > .grow:not(:has(+ .count)) { display: none; }
  .finder > .anchor { margin-left: auto; }
  .finder :deep(.now) { gap: 6px; height: 40px; }
}
@media (max-width: 389px) { .finder :deep(.lead) { display: none; } }
</style>
