<script setup lang="ts">
// The ways to look at the work: as a board, as a list, what is for later, and by project.
defineProps<{ now: 'board' | 'tasks' | 'backlog' | 'projects' }>()
const VIEWS = [['board', 'Board'], ['tasks', 'List'], ['backlog', 'Backlog'], ['projects', 'Projects']] as const
</script>

<template>
  <nav class="segment" aria-label="View"><a v-for="[id, name] in VIEWS" :key="id" :href="`#/${id}`" :aria-current="now === id ? 'page' : undefined">{{ name }}</a></nav>
</template>
