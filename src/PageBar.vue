<script setup lang="ts">
// The bar at the top of a page: its title, and what the page offers. On a phone the top row has the title already, so
// only what the page offers is left here.
import Icon from './Icon.vue'

/** `above` is the page this one belongs to, before the title, with the colour of this one. */
defineProps<{ title: string, back?: { to: string, label: string }, above?: { to: string, name: string, dot?: string } }>()
</script>

<template>
  <header class="page-bar">
    <a v-if="back" class="back" :href="back.to" :aria-label="back.label"><Icon name="back" /></a>
    <template v-if="above"><a class="above" :href="above.to">{{ above.name }}</a><Icon class="step" name="next" :size="16" /><i v-if="above.dot" class="spot" :style="{ background: above.dot }"></i></template>
    <h1 class="cut">{{ title }}</h1>
    <div v-if="$slots.default" class="tools"><slot /></div>
  </header>
</template>

<style scoped>
.page-bar { position: sticky; z-index: 10; top: 0; display: flex; align-items: center; gap: 12px; height: 72px; padding: 0 32px; background: var(--card); border-bottom: 1px solid var(--line); }
/* A long name is cut before anything the page offers gets less room. */
h1 { flex: 0 99999 auto; font-size: 18px; line-height: 26px; letter-spacing: -0.012em; }
.back { flex: none; width: 36px; height: 36px; margin-left: -8px; display: grid; place-items: center; border-radius: 10px; color: var(--muted); }
.back:hover { background: var(--tint); color: var(--fg); }
.above { flex: none; color: var(--muted); text-decoration: none; }
.above:hover { color: var(--fg); text-decoration: underline; text-underline-offset: 3px; }
.step { flex: none; margin: 0 -2px; }
.tools { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 12px; margin-left: 8px; }
@media (max-width: 1500px) { .page-bar { padding: 0 24px; } }
@media (max-width: 760px) {
  /* No layer of its own, or a menu that comes up from the bottom would end behind the tabs. */
  .page-bar { position: relative; z-index: auto; height: auto; padding: 0; background: none; border: 0; }
  .back, .above, .step, .page-bar > .spot { display: none; }
  h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .tools { margin: 0; padding: 14px 16px 0; }
  .tools:not(:has(> :not(.grow, .wide-only))) { display: none; }
}
</style>
