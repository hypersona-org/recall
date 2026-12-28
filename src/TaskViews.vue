<script setup lang="ts">
// The three ways to look at the work: as a board, as a list and by project.
defineProps<{ now: 'board' | 'tasks' | 'projects' }>()
const VIEWS = [['board', 'Board'], ['tasks', 'List'], ['projects', 'Projects']] as const
</script>

<template>
  <nav class="segment" aria-label="View"><a v-for="[id, name] in VIEWS" :key="id" :href="`#/${id}`" :aria-current="now === id ? 'page' : undefined">{{ name }}</a></nav>
</template>
