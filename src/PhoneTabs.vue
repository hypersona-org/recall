<script setup lang="ts">
// The tabs at the bottom of a phone. What is used less often stands under More.
import Icon from './Icon.vue'
import type { Place } from './places'

const props = defineProps<{ place?: Place, waiting: number }>()
const TABS = [['today', 'Today', '#/today', 'today'], ['you', 'For you', '#/you', 'you'], ['tasks', 'Tasks', '#/board', 'task'], ['memory', 'Memory', '#/memory', 'memory'], ['more', 'More', '#/more', 'more']] as const
const UNDER_MORE: (Place | undefined)[] = ['more', 'agents', 'lines', 'timeline']
const isHere = (id: Place) => (id === 'more' ? UNDER_MORE.includes(props.place) : props.place === id)
</script>

<template>
  <nav class="phone-tabs" aria-label="Recall">
    <a v-for="[id, name, to, icon] in TABS" :key="id" :href="to" :aria-current="isHere(id) ? 'page' : undefined"><Icon :name="icon" :size="22" />{{ name }}<span v-if="id === 'you' && waiting" class="waiting-count">{{ waiting }}</span></a>
  </nav>
</template>

<style scoped>
.phone-tabs { position: fixed; z-index: 14; left: 0; right: 0; bottom: 0; display: none; padding: 8px 8px max(env(safe-area-inset-bottom), 10px); background: var(--card); border-top: 1px solid var(--line); }
a { position: relative; flex: 1; min-width: 0; height: 52px; display: grid; place-items: center; align-content: center; gap: 2px; color: var(--muted); font-size: 13.5px; line-height: 18px; font-weight: 500; text-decoration: none; white-space: nowrap; }
[aria-current] { color: var(--primary); font-weight: 600; }
.waiting-count { position: absolute; top: 0; left: calc(50% + 6px); padding: 0 5px; border: 1.5px solid #fff; border-radius: 7px; background: var(--primary); color: #fff; font-size: 12px; line-height: 17px; font-weight: 600; }
@media (max-width: 760px) { .phone-tabs { display: flex; } }
</style>
