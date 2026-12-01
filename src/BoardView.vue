<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Making } from './Compose.vue'
import TaskBoard from './TaskBoard.vue'
import type { Board } from './store'

const props = defineProps<{ board: Board }>()
defineEmits<{ make: [Making] }>()
const project = ref('')
const agent = ref('')
const line = ref('')
const agents = computed(() => [...new Set(props.board.rows.tasks.value.map((t) => t.data.claimedBy).filter((a): a is string => !!a))])
const tasks = computed(() => props.board.rows.tasks.value
  .filter((t) => t.data.status !== 'Dropped')
  .filter((t) => !project.value || t.data.project === project.value)
  .filter((t) => !agent.value || t.data.claimedBy === agent.value)
  .filter((t) => !line.value || t.data.line === line.value)
  .sort((a, b) => (b.data.dateModified ?? b.data.dateCreated).localeCompare(a.data.dateModified ?? a.data.dateCreated)))
</script>

<template>
  <div>
    <h1 style="margin-top: 70px">Board</h1>
    <p class="lede">Every task on every project, by where it stands. Open a card to see its runs and comments, or drag it to hand it on.</p>
    <div class="filters">
      <nav class="segment" aria-label="View"><a href="#/projects">Projects</a><a href="#/board" aria-current="page">Board</a></nav>
      <select v-model="project" class="ghost pillbtn" aria-label="Project"><option value="">All projects</option><option v-for="p in board.rows.projects.value" :key="p.key" :value="p.key">{{ p.data.name }}</option></select>
      <select v-model="line" class="ghost pillbtn" aria-label="Line"><option value="">All lines</option><option v-for="l in board.rows.lines.value" :key="l.key" :value="l.key">{{ l.data.name }}</option></select>
      <select v-model="agent" class="ghost pillbtn" aria-label="Agent"><option value="">All agents</option><option v-for="a in agents" :key="a" :value="a">{{ a }}</option></select>
    </div>
    <TaskBoard :board="board" :tasks="tasks" show-project loose @add="$emit('make', 'task')" />
  </div>
</template>

<style scoped>
.filters { display: flex; gap: 10px; align-items: center; margin-bottom: 24px; flex-wrap: wrap; }
select.ghost { appearance: auto; }
</style>
