<script setup lang="ts">
// The line icons of the app, drawn on one grid of 24.
const PATHS = {
  back: 'M14.5 5.5L8 12l6.5 6.5',
  next: 'M9.5 5.5L16 12l-6.5 6.5',
  out: 'M8 16L17 7M9.5 7H17v7.5',
  check: 'M5.5 12.5l4.5 4.5 9-10',
  chat: 'M4 5h16v11h-9l-4 4v-4H4z',
  page: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  save: 'M12 4v10M7.5 10l4.5 4.5 4.5-4.5M5 20h14',
  task: 'M4 5h4.5v14H4zM10 5h4.5v9H10zM16 5h4v11h-4z',
} as const
withDefaults(defineProps<{ name: keyof typeof PATHS, size?: number }>(), { size: 18 })
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="PATHS[name]" /></svg>
</template>
