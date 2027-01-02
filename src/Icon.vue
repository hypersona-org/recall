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
  today: 'M4 6h16v14H4zM4 10.5h16M9 3v4M15 3v4',
  you: 'M4 13l2.5-8h11L20 13v6H4zM4 13h5l1.2 2.5h3.6L15 13h5',
  agents: 'M5 11a7 7 0 0114 0v3a7 7 0 01-14 0zM10 11.5v2M14 11.5v2',
  lines: 'M4 6h16M4 12h16M4 18h10',
  memory: 'M12 3l2 6.5 6.5 2.5-6.5 2.5-2 6.5-2-6.5L3.5 12 10 9.5z',
  timeline: 'M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM12 7v5l3.5 2',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  search: 'M11 4.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM16 16l4 4',
  plus: 'M12 5v14M5 12h14',
  filter: 'M4 7h16M7 12h10M10 17h4',
  pen: 'M4 20h4L19 9l-4-4L4 16z',
  steps: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  eye: 'M3 12s3.2-6 9-6 9 6 9 6-3.2 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
  reply: 'M9 7l-5 5 5 5M4 12h11a5 5 0 015 5v1',
  ask: 'M9 9.3a3 3 0 115.2 2c-1.1 1-2.2 1.5-2.2 3M12 18.2v.1',
  down: 'M6 9.5l6 6 6-6',
  sort: 'M8 5v14M4.5 15.5L8 19l3.5-3.5M14 7h6M14 12h4.5M14 17h3',
  key: 'M4.5 15.5a4 4 0 108 0a4 4 0 10-8 0M11.5 12.5L19 5M16 8l2.5 2.5',
  go: 'M5 12h14M13 6l6 6-6 6',
  wait: 'M7 4h10M7 20h10M8 4c0 5 8 6 8 8s-8 3-8 8M16 4c0 5-8 6-8 8s8 3 8 8',
  moon: 'M19 14.5A8 8 0 019.5 5a8 8 0 109.5 9.5z',
  decide: 'M3.5 12a8.5 8.5 0 1017 0a8.5 8.5 0 10-17 0M9.7 9.8a2.4 2.4 0 114.1 1.7c-.9.8-1.8 1.2-1.8 2.3M12 16.6v.1',
  flag: 'M6 21V4h11l-2 4 2 4H6',
  pull: 'M4.7 6a2.3 2.3 0 104.6 0a2.3 2.3 0 10-4.6 0M4.7 18a2.3 2.3 0 104.6 0a2.3 2.3 0 10-4.6 0M14.7 18a2.3 2.3 0 104.6 0a2.3 2.3 0 10-4.6 0M7 8.3v7.4M17 15.7V10a3 3 0 00-3-3h-2',
  folder: 'M4 6h6l2 2.5h8V19H4z',
  tag: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01',
  area: 'M12 4l8 4.5-8 4.5-8-4.5zM4 13l8 4.5 8-4.5',
  live: 'M9 12a3 3 0 106 0a3 3 0 10-6 0M6.5 6.5a8 8 0 000 11M17.5 6.5a8 8 0 010 11',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  close: 'M6 6l12 12M18 6L6 18',
  grow: 'M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6',
  picture: 'M4 5h16v14H4zM4 16l4.5-4.5 4 4 3-3L20 17M15.5 9h.01',
} as const
export type IconName = keyof typeof PATHS
withDefaults(defineProps<{ name: IconName, size?: number }>(), { size: 18 })
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" :stroke-width="name === 'more' ? 3 : 1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="PATHS[name]" /></svg>
</template>
