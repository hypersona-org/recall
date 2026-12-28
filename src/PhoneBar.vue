<script setup lang="ts">
// The top row of a phone: where you are, the search and the button that adds something.
import type { Making } from './Compose.vue'
import Icon from './Icon.vue'
import NewMenu from './NewMenu.vue'
import mark from './mark.svg'

defineProps<{ title: string, back?: { to: string, label: string }, clear?: boolean }>()
defineEmits<{ make: [Making], find: [] }>()
</script>

<template>
  <div class="phone-bar" :class="{ clear }">
    <a v-if="back" class="back" :href="back.to" :aria-label="back.label"><Icon name="back" :size="22" /></a>
    <a v-else href="#/today" aria-label="Recall, to Today"><img :src="mark" alt="" width="32" height="32" /></a>
    <!-- The page itself has the heading. -->
    <span class="grow cut" aria-hidden="true">{{ title }}</span>
    <button class="find" type="button" aria-label="Search" @click="$emit('find')"><Icon name="search" :size="20" /></button>
    <NewMenu @make="$emit('make', $event)" />
  </div>
</template>

<style scoped>
.phone-bar { position: relative; z-index: 12; display: none; align-items: center; gap: 10px; min-height: calc(env(safe-area-inset-top) + 60px); padding: env(safe-area-inset-top) 16px 0; background: var(--card); border-bottom: 1px solid var(--line); font-size: 18px; font-weight: 600; letter-spacing: -0.012em; }
/* Over the glow of Today. */
.clear { background: none; border-color: transparent; }
img { display: block; }
.back, .find { width: 40px; height: 40px; padding: 0; display: grid; place-items: center; border: 0; border-radius: 10px; background: none; color: inherit; cursor: pointer; }
.back { margin-left: -10px; }
.phone-bar :deep(.menu) { left: 16px; right: 16px; min-width: 0; max-height: calc(100dvh - 146px); overflow-y: auto; font-size: 15px; font-weight: 400; letter-spacing: 0; }
@media (max-width: 760px) { .phone-bar { display: flex; } }
</style>
