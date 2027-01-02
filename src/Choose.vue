<script setup lang="ts">
// A button that says how a list is shown, such as its order, and opens the choices under it: one or more parts, each
// with one choice that is on. On a phone they come up from the bottom.
import Icon, { type IconName } from './Icon.vue'
import { useMenu } from './menu'

export interface Choice { name: string, value: string, note?: string, side?: string | number, icon?: IconName }
export interface Part { id: string, name?: string, on: string, choices: Choice[] }

/** `now` is what the button shows, after `lead` when it needs a word before it. `label` says to a screen reader what it changes. */
defineProps<{ label: string, lead?: string, now: string, icon?: IconName, parts: Part[], left?: boolean, picked?: boolean }>()
const emit = defineEmits<{ pick: [part: string, value: string] }>()
const { open, root, close, toggle, keys } = useMenu()
const pick = (part: string, value: string) => { close(); emit('pick', part, value) }
</script>

<template>
  <span ref="root" class="choose" @keydown="keys">
    <button type="button" class="now" :class="{ picked }" aria-haspopup="menu" :aria-expanded="open" :aria-label="`${label}: ${now}`" @click="toggle">
      <Icon v-if="icon" :name="icon" :size="16" /><span v-if="lead" class="lead">{{ lead }}</span><span class="grow cut">{{ now }}</span><Icon name="down" :size="15" />
    </button>
    <!-- Takes a tap beside the choices on a phone, so that it only closes them. -->
    <span v-if="open" class="veil" aria-hidden="true" @click="close"></span>
    <span v-if="open" class="menu rises" :class="{ left }" role="menu" :aria-label="label">
      <span v-for="p in parts" :key="p.id" class="part" role="group" :aria-label="p.name">
        <span v-if="p.name" class="label" aria-hidden="true">{{ p.name }}</span>
        <button v-for="c in p.choices" :key="c.value" type="button" role="menuitemradio" :aria-checked="c.value === p.on" @click="pick(p.id, c.value)">
          <Icon v-if="c.icon" :name="c.icon" /><span class="grow">{{ c.name }}<small v-if="c.note">{{ c.note }}</small></span><small v-if="c.side !== undefined">{{ c.side }}</small><Icon v-if="c.value === p.on" name="check" />
        </button>
      </span>
      <slot :close="close" />
    </span>
  </span>
</template>

<style scoped>
.choose { position: relative; display: inline-flex; min-width: 0; }
.now { display: inline-flex; align-items: center; gap: 8px; width: 100%; height: 36px; padding: 0 11px; border: 1px solid #d8d3e4; border-radius: 10px; background: var(--card); font-weight: 500; text-align: left; white-space: nowrap; cursor: pointer; }
.now:hover { background: var(--wash); }
.now[aria-expanded='true'], .picked { border-color: var(--primary); box-shadow: inset 0 0 0 1px var(--primary); }
.now svg { flex: none; }
.lead { color: var(--muted); font-weight: 400; }
.menu { min-width: 0; width: 300px; padding: 8px; }
.menu .part { display: block; }
.menu .part + .part { margin-top: 8px; padding-top: 4px; border-top: 1px solid var(--line); }
.menu .label { display: block; padding: 10px 10px 4px; font-weight: 600; }
.menu button { align-items: center; min-height: 40px; padding: 4px 10px; gap: 10px; }
.menu button[aria-checked='true'] { font-weight: 600; }
.menu small { font-weight: 400; }
.menu svg { flex: none; }
</style>
