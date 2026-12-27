<script setup lang="ts">
// The bar above the tasks: the three views, the search and the filters. The filters open beside their button, and as a
// sheet from the bottom on a phone.
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import Priority from './Priority.vue'
import { FACETS, PRIORITIES, cyclesAround, noFilters, picked, whoHas, type Facet, type Filters } from './find'
import type { TaskPriority } from './kinds/task'
import { COLUMNS, colour, tone, type Board } from './store'

const props = defineProps<{ board: Board, view: 'tasks' | 'board', count: number }>()
const words = defineModel<string>('words', { required: true })
const filters = defineModel<Filters>('filters', { required: true })
const selecting = defineModel<boolean>('selecting', { required: true })

interface Option { value: string, name: string, dot?: string, priority?: TaskPriority, face?: string }
const byName = (a: Option, b: Option) => a.name.localeCompare(b.name, 'en', { numeric: true })
const WORKING_FIRST = ['Working', 'Waiting on you', 'Review', 'Open', 'Done']
const cycles = computed(() => cyclesAround(props.board.rows.cycles.value, new Date().toLocaleDateString('sv-SE')))
/** All values of each facet, and how many to show before More: a board can have a hundred cycles. */
const FIRST = 12
const NAMES: Record<Facet, string> = { status: 'Status', priority: 'Priority', label: 'Label', cycle: 'Cycle', project: 'Project', who: 'Who' }
const facets = computed<{ facet: Facet, name: string, all: Option[], first: Option[] }[]>(() => {
  const named = (rows: { key: string, data: { name: string } }[]) => rows.map(({ key, data }): Option => ({ value: key, name: data.name }))
  const labels = named(props.board.rows.labels.value).map((o) => ({ ...o, dot: `var(--${tone(o.name)})` })).sort(byName)
  const projects = named(props.board.rows.projects.value).sort(byName)
  const who = [...new Set(props.board.rows.tasks.value.map((t) => whoHas(t.data)).filter((w): w is string => !!w))]
    .map((w): Option => ({ value: w, name: w === 'you' ? 'You' : w, face: w })).sort((a, b) => Number(a.value === 'you') - Number(b.value === 'you') || byName(a, b))
  const some = (facet: Facet, all: Option[], first = all.slice(0, FIRST)) => ({ facet, name: NAMES[facet], all, first })
  return [
    some('status', WORKING_FIRST.map((c) => COLUMNS.find((s) => s.column === c)!).map((s) => ({ value: s.column, name: s.label, dot: s.dot }))),
    some('priority', PRIORITIES.map((p) => ({ value: p, name: p, priority: p }))),
    some('label', labels), some('cycle', named(cycles.value.all), named(cycles.value.near)),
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
  <div class="finder">
    <nav class="segment" aria-label="View">
      <a href="#/projects">Projects</a>
      <a href="#/tasks" :aria-current="view === 'tasks' ? 'page' : undefined">List</a>
      <a href="#/board" :aria-current="view === 'board' ? 'page' : undefined">Board</a>
    </nav>
    <label class="search">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="7" cy="7" r="4.6" /><path d="M10.5 10.5L14 14" /></svg>
      <input v-model="words" type="search" placeholder="Search tasks and comments" aria-label="Search tasks and comments" />
      <button v-if="words" type="button" class="x" aria-label="Clear the search" @click="words = ''">✕</button>
    </label>
    <div class="anchor">
      <button ref="button" type="button" class="ghost filter" :aria-label="chosen ? `Filter, ${chosen} picked` : 'Filter'" aria-haspopup="dialog" :aria-expanded="open" @click="open ? close() : show()">
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 4.5h12M4.5 8h7M7 11.5h2" /></svg>
        <span class="word">Filter</span><b v-if="chosen">{{ chosen }}</b>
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
  <div v-if="applied.length" class="applied">
    <button v-for="a in applied" :key="a.facet + a.value" type="button" :aria-label="`Remove ${a.of} ${a.name}`" @click="toggle(a.facet, a.value)"><span>{{ a.of }}</span>{{ a.name }}<i aria-hidden="true">✕</i></button>
    <button type="button" class="clear" @click="clear">Clear</button>
  </div>
</template>

<style scoped>
.finder { display: flex; gap: 10px; align-items: center; margin-bottom: 16px; }
.search { flex: 1; max-width: 420px; display: flex; align-items: center; gap: 9px; height: 40px; padding: 0 12px 0 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); color: var(--muted); }
.search:focus-within { border-color: #b9b2d6; }
.search input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; color: var(--fg); appearance: none; }
.search input::-webkit-search-cancel-button { display: none; }
.x { border: 0; background: none; color: var(--muted); font-size: 12px; cursor: pointer; padding: 8px; margin-right: -8px; }
.filter, .select { height: 40px; border-radius: 14px; padding: 0 14px; }
.filter b { min-width: 18px; height: 18px; border-radius: 9px; background: var(--primary); color: #fff; font-size: 11px; display: grid; place-items: center; }
.anchor { position: relative; }
.panel { position: absolute; z-index: 25; top: calc(100% + 8px); left: 0; width: 600px; box-sizing: border-box; padding: 20px 24px 22px; background: var(--card); color: var(--fg); border: 1px solid var(--line); border-radius: 20px; box-shadow: 0 18px 48px rgb(41 31 97 / 0.16); display: grid; gap: 14px; outline: 0; }
.panel header { display: flex; justify-content: space-between; align-items: center; }
.facets { display: grid; gap: 14px; max-height: 56vh; overflow-y: auto; overscroll-behavior: contain; }
.facets section { display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: 12px; align-items: start; }
.panel h3 { font-size: 12.5px; font-weight: 500; color: var(--muted); margin: 7px 0 0; }
.options { display: flex; flex-wrap: wrap; gap: 6px; overflow-wrap: anywhere; }
.options button { max-width: 100%; display: inline-flex; gap: 7px; align-items: center; min-height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--line); background: var(--card); font-size: 13px; text-align: left; cursor: pointer; }
.options [aria-pressed='true'] { background: #eeebf9; border-color: #b9aee6; color: var(--primary); font-weight: 500; }
.options .dot, .options .face { flex: none; }
.options .more { border-color: transparent; color: var(--muted); }
.dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.face { width: 17px; height: 17px; }
.show { justify-self: end; height: 38px; padding: 0 18px; }
.grab, .scrim { display: none; }
.clear { border: 0; background: none; color: var(--muted); font-size: 13px; cursor: pointer; }
.applied { display: flex; flex-wrap: wrap; gap: 8px; margin: -2px 0 18px; }
.applied button:not(.clear) { display: inline-flex; gap: 6px; align-items: center; height: 30px; padding: 0 10px 0 12px; border: 0; border-radius: 999px; background: #eeebf9; color: var(--primary); font-size: 13px; font-weight: 500; cursor: pointer; }
.applied span { font-weight: 400; opacity: 0.75; }
.applied i { font-style: normal; font-size: 10px; opacity: 0.6; margin-left: 2px; }
/* Filter stands too far to the right here for a panel that opens to the right of it. */
@media (max-width: 1320px) and (min-width: 761px) {
  .panel { left: auto; right: 0; }
}
@media (max-width: 760px) {
  .finder { flex-wrap: wrap; gap: 8px; }
  .search { order: -1; flex: 1 1 calc(100% - 60px); height: 44px; box-sizing: border-box; max-width: none; }
  /* A phone zooms the page into a field whose text is smaller than 16 px. */
  .search input { font-size: 16px; }
  .anchor { order: -1; position: static; }
  .filter { height: 44px; width: 44px; padding: 0; justify-content: center; position: relative; }
  .word { display: none; }
  .filter b { position: absolute; top: -5px; right: -5px; }
  .segment { margin-right: auto; }
  .scrim { display: block; position: fixed; inset: 0; z-index: 49; background: rgb(23 19 41 / 0.28); }
  .panel { position: fixed; z-index: 50; inset: auto 0 0 0; width: auto; max-height: 88dvh; grid-template-rows: auto auto minmax(0, 1fr) auto; border-radius: 26px 26px 0 0; border: 0; padding: 10px 20px calc(env(safe-area-inset-bottom) + 28px); gap: 16px; }
  .facets { max-height: none; gap: 16px; }
  .grab { display: block; width: 38px; height: 4px; border-radius: 2px; background: #d9d5e4; justify-self: center; }
  .panel h2 { font: 400 28px/1 var(--serif); }
  .facets section { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .panel h3 { margin: 0; }
  .options button { min-height: 38px; padding: 0 14px; font-size: 14px; }
  .face { width: 20px; height: 20px; }
  .show { justify-self: stretch; height: 50px; border-radius: 16px; font-size: 15.5px; }
  .applied { flex-wrap: nowrap; overflow-x: auto; margin: -4px -16px 14px; padding: 0 16px; scrollbar-width: none; }
  .applied button { flex: none; }
}
</style>
