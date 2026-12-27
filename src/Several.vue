<script setup lang="ts">
// The bar that changes every selected task at once, and the note after it that takes the change back.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { PRIORITIES, cyclesAround, whoHas } from './find'
import { MOVES } from './moves'
import { plan, told, untouched, type Change, type Step } from './several'
import { column, type Board, type Task } from './store'

const props = defineProps<{ board: Board, selecting: boolean, selected: Row<Task>[] }>()
const emit = defineEmits<{ stop: [fromBar: boolean] }>()

interface Option { name: string, change: Change, now?: boolean }
interface Action { name: string, icon: string, options: Option[] }
const byName = (a: { data: { name: string } }, b: { data: { name: string } }) => a.data.name.localeCompare(b.data.name, 'en', { numeric: true })
const today = () => new Date().toLocaleDateString('sv-SE')
const agents = computed(() => [...new Set(props.board.rows.tasks.value.map((t) => whoHas(t.data)).filter((who): who is string => !!who && who !== 'you'))].sort((a, b) => a.localeCompare(b)))
const actions = computed<Action[]>(() => {
  const { labels, cycles, projects } = props.board.rows
  const named = (what: 'label' | 'cycle' | 'project', rows: { key: string, data: { name: string } }[]): Option[] =>
    rows.map(({ key, data }) => ({ name: data.name, change: { what, to: key, name: data.name } }))
  const day = today()
  const near = cyclesAround(cycles.value, day).near
  const current = near.findIndex((cycle) => cycle.data.starts <= day && day <= cycle.data.ends)
  return [
    { name: 'Status', icon: 'M3 8h7M8 5l3 3-3 3', options: MOVES.map(({ to, label }) => ({ name: label, change: { what: 'status' as const, to, name: label } })) },
    { name: 'Priority', icon: 'M3 12V9M8 12V6M13 12V3', options: PRIORITIES.map((to) => ({ name: to, change: { what: 'priority' as const, to } })) },
    { name: 'Label', icon: 'M3 3h5l5 5-5 5-5-5z', options: named('label', [...labels.value].sort(byName)) },
    { name: 'Cycle', icon: 'M13 8a5 5 0 1 1-1.6-3.7M13 2v3h-3', options: named('cycle', near).map((option, i) => ({ ...option, now: i === current })) },
    { name: 'Project', icon: 'M3 4h4v8H3zM9 4h4v5H9z', options: named('project', [...projects.value].sort(byName)) },
    { name: 'Give to', icon: 'M8 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3.5 13a4.5 4.5 0 0 1 9 0',
      options: [...agents.value.map((to) => ({ name: to, change: { what: 'give' as const, to } })), { name: 'Any agent', change: { what: 'give' as const } }] },
  ].filter((action) => action.options.length)
})

const menu = ref<string>()
const bar = ref<HTMLElement>()
/** Says whether the focus was in the bar, which goes away, so it can get another place. */
const stop = () => emit('stop', !!bar.value?.contains(document.activeElement))
async function toggle(action: string) {
  menu.value = menu.value === action ? undefined : action
  await nextTick()
  bar.value?.querySelector<HTMLElement>('.pop button')?.focus({ preventScroll: true })
}

/** Long enough to read the note and reach for Undo. It stays while the pointer or the focus is on it. */
const STAYS = 10_000
const note = ref<{ text: string, steps: Step[] }>()
let timer: ReturnType<typeof setTimeout> | undefined
const hold = () => clearTimeout(timer)
const leave = () => { hold(); timer = setTimeout(() => { note.value = undefined }, STAYS) }
const tell = (text: string, steps: Step[] = []) => { note.value = { text, steps }; leave() }

function apply(change: Change) {
  const { steps, waiting } = plan(props.selected, (task) => column(task, props.board.waiting.value), change)
  for (const { key, patch } of steps) props.board.tasks.update(key, patch)
  tell(told(change, steps.length, waiting), steps)
  stop()
  menu.value = undefined
}
function undo() {
  const { tasks, rows } = props.board
  const steps = note.value?.steps ?? []
  let back = 0
  for (const step of steps) {
    // A task made on this device gets another key once it is stored.
    const now = rows.tasks.value.find((task) => task.key === tasks.currentKey(step.key))
    if (!now || !untouched(now.data, step)) continue
    tasks.update(now.key, step.before)
    back++
  }
  const changed = steps.length - back
  tell(changed ? `Undone, except for ${changed === 1 ? '1 task' : `${changed} tasks`} that changed since` : 'Undone')
}

const key = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || !props.selecting) return
  if (!menu.value) return stop()
  const button = bar.value?.querySelector<HTMLElement>('[aria-expanded="true"]')
  menu.value = undefined
  button?.focus({ preventScroll: true })
}
const outside = (event: MouseEvent) => { if (!bar.value?.contains(event.target as Node)) menu.value = undefined }
onMounted(() => { addEventListener('keydown', key); addEventListener('click', outside) })
onUnmounted(() => { hold(); removeEventListener('keydown', key); removeEventListener('click', outside) })
</script>

<template>
  <Teleport to="body">
    <div v-if="selecting" ref="bar" class="several" role="group" aria-label="Change the selected tasks">
      <b role="status">{{ selected.length }}<span class="word"> selected</span></b><i class="sep"></i>
      <div v-for="a in actions" :key="a.name" class="act" :class="{ project: a.name === 'Project' }">
        <button type="button" :disabled="!selected.length" :aria-expanded="menu === a.name" @click="toggle(a.name)">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="a.icon" /></svg>{{ a.name }}
        </button>
        <div v-if="menu === a.name && selected.length" class="pop" role="group" :aria-label="a.name">
          <button v-for="o in a.options" :key="JSON.stringify(o.change)" type="button" @click="apply(o.change)">{{ o.name }}<small v-if="o.now">now</small></button>
        </div>
      </div>
      <i class="sep"></i><button type="button" class="stop" aria-label="Stop selecting" @click="stop">✕</button>
    </div>
    <div class="say" role="status">
      <div v-if="note && !selecting" class="toast" @pointerenter="hold" @pointerleave="leave" @focusin="hold" @focusout="leave">
        <span>{{ note.text }}</span><button v-if="note.steps.length" type="button" @click="undo">Undo</button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.several { position: fixed; z-index: 28; bottom: 28px; left: 50%; transform: translateX(-50%); display: flex; gap: 4px; align-items: center; height: 56px; padding: 0 10px 0 22px; border-radius: 20px; background: var(--primary); color: #faf9ff; box-shadow: 0 18px 48px rgb(41 31 97 / 0.34); white-space: nowrap; }
.several > b { font-weight: 500; font-variant-numeric: tabular-nums; }
.sep { width: 1px; height: 22px; background: rgb(255 255 255 / 0.18); margin: 0 10px; }
.act { position: relative; }
.act > button, .stop { display: flex; gap: 8px; align-items: center; height: 38px; padding: 0 12px; border: 0; border-radius: 12px; background: none; color: inherit; cursor: pointer; }
.act > button:hover, .stop:hover { background: rgb(255 255 255 / 0.08); }
.act > button:disabled { opacity: 0.5; cursor: default; background: none; }
.act > [aria-expanded='true'] { background: rgb(255 255 255 / 0.14); }
.act button:focus-visible, .stop:focus-visible { outline: 2px solid #faf9ff; outline-offset: -2px; }
.pop { position: absolute; bottom: calc(100% + 16px); left: 0; min-width: 190px; max-width: 320px; max-height: 50vh; overflow-y: auto; overscroll-behavior: contain; box-sizing: border-box; padding: 6px; border-radius: 16px; background: var(--card); color: var(--fg); border: 1px solid var(--line); box-shadow: 0 18px 48px rgb(41 31 97 / 0.2); }
.pop button { display: flex; justify-content: space-between; gap: 16px; width: 100%; padding: 10px 12px; border: 0; border-radius: 11px; background: none; text-align: left; white-space: normal; cursor: pointer; }
.pop button:hover { background: #f4f1fc; }
.act .pop button:focus-visible { outline-color: var(--primary); }
.pop small { color: var(--muted); }
.toast { position: fixed; z-index: 28; bottom: 28px; left: 50%; transform: translateX(-50%); display: flex; gap: 18px; align-items: center; min-height: 48px; box-sizing: border-box; padding: 8px 10px 8px 20px; border-radius: 16px; background: var(--fg); color: #fff; width: max-content; max-width: min(560px, calc(100vw - 32px)); }
.toast span:only-child { padding-right: 10px; }
.toast button { border: 0; background: rgb(255 255 255 / 0.14); color: #fff; height: 32px; padding: 0 14px; border-radius: 10px; cursor: pointer; margin-left: auto; }
.toast button:focus-visible { outline: 2px solid #fff; }
@media (max-width: 760px) {
  .several { left: 12px; right: 12px; bottom: calc(env(safe-area-inset-bottom) + 14px); transform: none; height: 72px; padding: 0 8px 0 18px; border-radius: 26px; gap: 0; }
  .word, .sep, .stop, .project { display: none; }
  .several > b { font-size: 20px; margin-right: 8px; }
  .act { flex: 1; position: static; }
  .act > button { flex-direction: column; justify-content: center; gap: 4px; font-size: 11px; width: 100%; height: 56px; padding: 0; }
  .act svg { width: 20px; height: 20px; }
  .pop { left: 0; right: 0; max-width: none; bottom: calc(100% + 8px); border-radius: 22px; }
  .pop button { padding: 14px 16px; font-size: 15px; }
  .toast { bottom: calc(env(safe-area-inset-bottom) + 96px); }
  .toast button { height: 40px; }
}
</style>
