<script setup lang="ts">
// Every task on every project, as a list or as a board. The words of the search and the filters hold for both.
import { computed, ref, watch } from 'vue'
import type { Making } from './Compose.vue'
import Finder from './Finder.vue'
import Several from './Several.vue'
import TaskBoard from './TaskBoard.vue'
import TaskList from './TaskList.vue'
import { changed, passesFilters, picked, search } from './find'
import { filters, words } from './finding'
import { column, type Board } from './store'

const props = defineProps<{ board: Board, view: 'tasks' | 'board' }>()
defineEmits<{ make: [Making], allow: [] }>()
const every = computed(() => props.board.rows.tasks.value.filter((t) => t.data.status !== 'Dropped'))
const said = computed(() => search(every.value, props.board.rows.updates.value, words.value, props.board.prefix.value))
const tasks = computed(() => every.value
  .filter((t) => said.value.has(t.key) && passesFilters(t.data, column(t, props.board.waiting.value), filters.value))
  .sort((a, b) => changed(b.data).localeCompare(changed(a.data))))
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
/** An older approval does not give labels, cycles and numbers. That matters once a task here has one. */
const missing = computed(() => props.board.sortingRefused.value && every.value.some((t) => t.data.labels?.length || t.data.cycle || t.data.number !== undefined))
</script>

<template>
  <div :class="{ wash: view === 'board' }">
    <Finder ref="finder" v-model:words="words" v-model:filters="filters" v-model:selecting="selecting" :board="board" :view="view" :count="tasks.length" />
    <div class="inner">
    <p v-if="missing" class="missing">Some tasks have labels, cycles or numbers that Recall may not read yet. <button type="button" class="link" @click="$emit('allow')">Allow it on Hypersona</button></p>
    <TaskBoard v-if="view === 'board'" :board="board" :tasks="tasks" show-project :loose="!looking" @add="$emit('make', 'task')" />
    <TaskList v-else-if="tasks.length" :board="board" :tasks="tasks" :words="words" :said="said" :selecting="selecting" :selected="selected" @select="select" />
    <p v-else-if="looking && every.length" class="empty" role="status">No task matches. Clear {{ picked(filters) ? 'a filter' : 'the search' }} to see more.</p>
    <p v-else-if="board.loaded.value === 'opening'" class="empty" role="status">Opening your tasks…</p>
    <p v-else class="empty">No tasks yet. <button type="button" class="link" @click="$emit('make', 'task')">Add a task</button></p>
    </div>
    <Several v-if="view === 'tasks'" :board="board" :selecting="selecting" :selected="selected" @stop="stop" />
  </div>
</template>

<style scoped>
.missing { color: var(--muted); margin: 0 0 18px; }
</style>
