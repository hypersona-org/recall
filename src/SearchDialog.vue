<script setup lang="ts">
// The one search of the app, opened with / from every page: questions, tasks with their comments, memories, and adding a
// task with the words that were typed. The arrow keys walk through what was found and Enter opens it.
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { Making } from './Compose.vue'
import Found from './Found.vue'
import Icon, { type IconName } from './Icon.vue'
import Priority from './Priority.vue'
import { searchAll } from './everything'
import { plain, snippet, taskNumber } from './find'
import { words as listWords } from './finding'
import type { TaskPriority } from './kinds/task'
import { kindShown } from './memories'
import { colour, column, COLUMNS, type Board } from './store'

const props = defineProps<{ board: Board }>()
const emit = defineEmits<{ close: [], make: [Making], task: [string] }>()
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())

const words = ref('')
const { rows } = props.board
const hits = computed(() => searchAll({
  waiting: props.board.waiting.value, tasks: rows.tasks.value, comments: rows.updates.value, memories: rows.memories.value, prefix: props.board.prefix.value,
}, words.value))

interface Option { id: string, name: string, side?: string, keys?: string, said?: string, icon?: IconName, face?: string, priority?: TaskPriority | 'none', run: () => void }
const go = (hash: string) => () => { location.hash = hash }
const statusOf = (task: typeof rows.tasks.value[number]) => COLUMNS.find((one) => one.column === column(task, props.board.waiting.value))!.label
const groups = computed<{ name: string, options: Option[] }[]>(() => {
  const typed = words.value.trim()
  const { questions, tasks, allTasks, memories } = hits.value
  const add: Option[] = [{ id: 'new-task', name: typed ? `New task “${typed}”` : 'New task', icon: 'plus', keys: typed ? undefined : 'N', run: () => emit('make', typed ? { named: typed } : 'task') }]
  if (!typed) add.push(
    { id: 'new-line', name: 'New line', icon: 'lines', run: go('#/lines/new') },
    { id: 'new-project', name: 'New project', icon: 'page', run: () => emit('make', 'project') },
    { id: 'new-memory', name: 'New memory', icon: 'memory', run: () => emit('make', 'memory') },
  )
  return [
    { name: 'Questions', options: questions.map((q): Option => ({ id: q.key, name: q.title, face: q.from, side: 'Waiting on you', run: go(`#/you/${encodeURIComponent(q.key)}`) })) },
    { name: 'Tasks', options: [
      ...tasks.map(({ task, comment }): Option => ({
        id: task.key, name: task.data.name, priority: task.data.priority ?? 'none', said: comment && snippet(comment.data.text, typed),
        side: taskNumber(task.data.number, props.board.prefix.value) || statusOf(rows.tasks.value.find((one) => one.key === task.key)!), run: () => emit('task', task.key),
      })),
      ...(typed && allTasks ? [{ id: 'all-tasks', name: `See ${allTasks} task${allTasks === 1 ? '' : 's'} in the list`, icon: 'task' as const, run: () => { listWords.value = typed; location.hash = '#/tasks' } }] : []),
    ] },
    { name: 'Memories', options: memories.map((m): Option => ({ id: m.key, name: m.title, icon: 'memory', side: kindShown(m.kind), run: go(`#/memory/${encodeURIComponent(m.key)}`) })) },
    { name: 'Do', options: add },
  ].filter((group) => group.options.length)
})
const options = computed(() => groups.value.flatMap((group) => group.options))
const at = ref(0)
watch(words, () => { at.value = 0 })
/** The list can get shorter while it is open, as the board goes on. */
const here = computed(() => Math.min(at.value, options.value.length - 1))
const list = ref<HTMLElement>()
async function move(step: number) {
  at.value = (here.value + step + options.value.length) % options.value.length
  await nextTick()
  list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
}
function choose(option: Option | undefined) {
  if (!option) return
  dialog.value?.close()
  option.run()
}
/** A press outside the dialog lands on the dialog element itself. */
const outside = (event: MouseEvent) => { if (event.target === dialog.value) dialog.value?.close() }
</script>

<template>
  <dialog ref="dialog" class="search-all" aria-label="Search" @close="emit('close')" @click="outside">
    <form @submit.prevent="choose(options[here])">
      <Icon name="search" :size="20" />
      <input v-model="words" type="search" role="combobox" aria-label="Search questions, tasks and memories" placeholder="Search questions, tasks and memories" autocomplete="off" autofocus
        aria-expanded="true" aria-controls="found" :aria-activedescendant="`found-${here}`" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" />
      <button type="button" class="stop" aria-label="Close the search" @click="dialog?.close()"><kbd>Esc</kbd><span>Cancel</span></button>
    </form>
    <div id="found" ref="list" class="found" role="listbox" aria-label="Found">
      <div v-for="g in groups" :key="g.name" role="group" :aria-label="g.name">
        <p aria-hidden="true">{{ g.name }}</p>
        <div v-for="o in g.options" :id="`found-${options.indexOf(o)}`" :key="o.id" class="option" role="option" :aria-selected="options[here] === o" @click="choose(o)" @pointermove="at = options.indexOf(o)">
          <span class="sign"><Icon v-if="o.icon" :name="o.icon" /><span v-else-if="o.face" class="face" :style="{ background: colour(o.face) }"></span><Priority v-else :priority="o.priority === 'none' ? undefined : o.priority" /></span>
          <span class="grow"><span class="name"><Found :text="o.name" :words="g.name === 'Do' ? '' : words.trim()" /></span><small v-if="o.said" class="cut"><Found :text="o.said" :words="plain(words)" /></small></span>
          <small v-if="o.side">{{ o.side }}</small><kbd v-if="o.keys" aria-hidden="true">{{ o.keys }}</kbd>
        </div>
      </div>
      <p v-if="words.trim() && options.length === 1" class="none" role="status">Nothing on your board holds these words.</p>
    </div>
  </dialog>
</template>

<style scoped>
.search-all { width: min(760px, calc(100vw - 48px)); max-height: min(720px, calc(100dvh - 160px)); margin: 120px auto auto; padding: 0; border-radius: 16px; overflow: hidden; box-shadow: 0 40px 90px -20px rgb(23 16 47 / 0.5); }
.search-all[open] { display: flex; flex-direction: column; }
.search-all::backdrop { background: rgb(23 16 47 / 0.34); backdrop-filter: none; }
form { flex: none; display: flex; align-items: center; gap: 14px; height: 64px; padding: 0 22px; border-bottom: 1px solid var(--line); }
input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; font-size: 18px; appearance: none; }
input::-webkit-search-cancel-button { display: none; }
.stop { border: 0; background: none; padding: 8px 0; color: var(--muted); cursor: pointer; }
.stop span { display: none; }
kbd { font: inherit; font-size: 13.5px; color: var(--muted); }
.found { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 8px 12px 14px; }
p { margin: 0; padding: 12px 12px 4px; font-size: 13.5px; line-height: 20px; font-weight: 600; color: var(--muted); }
.none { font-weight: 400; }
.option { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 8px 12px; border-radius: 10px; cursor: pointer; }
.option[aria-selected='true'] { background: var(--tint); }
.sign { flex: none; width: 20px; display: grid; place-items: center; color: var(--muted); }
.sign .face { width: 20px; height: 20px; }
.name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
small { color: var(--muted); font-size: 13.5px; line-height: 20px; white-space: nowrap; }
small.cut { display: block; }
@media (max-width: 760px) {
  .search-all { width: 100vw; max-width: 100vw; height: 100dvh; max-height: 100dvh; margin: 0; padding-top: env(safe-area-inset-top); border-radius: 0; }
  form { height: 60px; padding: 0 16px; gap: 12px; }
  kbd { display: none; }
  .stop span { display: inline; font-weight: 500; }
  .found { padding: 8px 4px calc(env(safe-area-inset-bottom) + 14px); }
}
</style>
