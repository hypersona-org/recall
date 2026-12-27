<script setup lang="ts">
// A task's priority as a small sign: three bars, or a red mark for Urgent. Without one, the bars stay empty.
import type { TaskPriority } from './kinds/task'

const props = defineProps<{ priority?: TaskPriority }>()
const BARS = { Urgent: 3, High: 3, Medium: 2, Low: 1 }
const filled = (bar: number) => bar <= (props.priority ? BARS[props.priority] : 0)
</script>

<template>
  <svg class="priority" width="16" height="16" viewBox="0 0 16 16" role="img" :aria-label="priority ? `${priority} priority` : 'No priority'">
    <template v-if="priority === 'Urgent'">
      <rect x="1.5" y="1.5" width="13" height="13" rx="4" fill="var(--rose)" />
      <path d="M8 4.6v4" stroke="#fff" stroke-width="1.8" stroke-linecap="round" /><circle cx="8" cy="11.3" r="1.05" fill="#fff" />
    </template>
    <template v-else>
      <rect v-for="bar in 3" :key="bar" :x="1.6 + (bar - 1) * 4.7" :y="11 - bar * 2.6" width="3.2" :height="3 + bar * 2.6" rx="1.2" :fill="filled(bar) ? '#4b4563' : '#dcd8e6'" />
    </template>
  </svg>
</template>

<style scoped>
.priority { flex: none; display: block; }
</style>
