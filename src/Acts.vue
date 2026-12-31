<script setup lang="ts">
// The button with three dots, and what can be done under it. On a phone it comes up from the bottom.
import Icon, { type IconName } from './Icon.vue'
import { useMenu } from './menu'

export interface Act { id: string, name: string, icon: IconName, note?: string }
defineProps<{ label: string, acts: Act[] }>()
const emit = defineEmits<{ act: [id: string] }>()
const { open, root, close, toggle, keys } = useMenu()
const act = (id: string) => { close(); emit('act', id) }
</script>

<template>
  <span ref="root" class="acts" @keydown="keys">
    <button type="button" class="dots" aria-haspopup="menu" :aria-expanded="open" :aria-label="label" @click="toggle"><Icon name="more" /></button>
    <span v-if="open" class="veil" aria-hidden="true" @click="close"></span>
    <span v-if="open" class="menu rises" role="menu" :aria-label="label">
      <button v-for="a in acts" :key="a.id" type="button" role="menuitem" @click="act(a.id)"><Icon :name="a.icon" /><span class="grow">{{ a.name }}<small v-if="a.note">{{ a.note }}</small></span></button>
      <span v-if="$slots.default" class="foot"><slot /></span>
    </span>
  </span>
</template>

<style scoped>
.acts { position: relative; display: inline-flex; flex: none; }
.dots { width: 36px; height: 36px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 10px; background: none; color: var(--muted); cursor: pointer; }
.dots:hover, .dots[aria-expanded='true'] { background: var(--tint); color: var(--fg); }
.menu { min-width: 0; width: 260px; line-height: 24px; }
.menu button { align-items: center; }
.menu svg { flex: none; color: var(--muted); }
.foot { display: block; margin: 6px 10px 4px; padding-top: 8px; border-top: 1px solid var(--line); font-size: 13.5px; line-height: 20px; color: var(--muted); }
@media (max-width: 760px) { .dots { width: 44px; height: 44px; margin-right: -12px; } }
</style>
