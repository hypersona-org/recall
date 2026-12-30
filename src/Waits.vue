<script setup lang="ts">
// Something an agent has to do before the page goes on.
defineProps<{ title?: string, note: string }>()
</script>

<template>
  <div class="waits"><span class="pulse" aria-hidden="true"></span><div><h2>{{ title }}</h2><p class="muted">{{ note }}</p></div></div>
</template>

<style scoped>
.waits { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 0 14px; align-items: center; padding: 20px 22px; }
h2 { font: 600 15px/24px var(--sans); letter-spacing: 0; overflow-wrap: anywhere; } p { margin: 0; }
.pulse { width: 10px; height: 10px; margin-left: 9px; border-radius: 50%; background: var(--violet); box-shadow: 0 0 0 5px rgb(100 64 214 / 0.18); }
@media (prefers-reduced-motion: no-preference) {
  .pulse { animation: breathe 2.4s ease-in-out infinite; }
  @keyframes breathe { 50% { box-shadow: 0 0 0 9px rgb(100 64 214 / 0.08); } }
}
@media (max-width: 760px) { .waits { padding: 18px 16px; } }
@media (max-width: 360px) { .waits { gap: 0 10px; padding-inline: 12px; } }
</style>
