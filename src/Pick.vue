<script setup lang="ts" generic="T">
// A detail of a task as a chip. Pressing it opens what it can be set to: under the chip, and from the bottom on a phone.
import { nextTick, onMounted, onUnmounted, ref } from 'vue'

export interface Option<V> { name: string, value: V, on?: boolean, dot?: string, side?: string }

/** `now` is what it is set to, which a screen reader says after the label. `plain` shows it as a value in a row instead of as a chip. */
defineProps<{ label: string, now?: string, small?: boolean, plain?: boolean, options: Option<T>[] }>()
const emit = defineEmits<{ pick: [T] }>()
const open = ref(false)
const right = ref(false)
const up = ref(false)
const root = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
const MENU = { width: 240, height: 326 }
async function toggle() {
  open.value = !open.value
  if (!open.value) return
  // The chip can stand at the right side of the card, which cuts off what goes over its edge.
  const edge = root.value!.closest('dialog, [role="dialog"]')?.getBoundingClientRect().right ?? innerWidth
  const { left, top, bottom } = button.value!.getBoundingClientRect()
  right.value = left + MENU.width > edge
  up.value = bottom + MENU.height > innerHeight && top > MENU.height
  await nextTick()
  // In a dialog that scrolls, the menu can open below what shows.
  root.value?.querySelector('.options')?.scrollIntoView({ block: 'nearest' })
  root.value?.querySelector<HTMLElement>('.options button, .options input')?.focus({ preventScroll: true })
}
function close() {
  open.value = false
  button.value?.focus({ preventScroll: true })
}
const pick = (value: T) => { close(); emit('pick', value) }
const outside = (event: MouseEvent) => { if (!root.value?.contains(event.target as Node)) open.value = false }
const escape = (event: KeyboardEvent) => { if (open.value) { event.stopPropagation(); event.preventDefault(); close() } }
onMounted(() => addEventListener('click', outside))
onUnmounted(() => removeEventListener('click', outside))
</script>

<template>
  <span ref="root" class="pick" :class="{ small, plain }" @keydown.esc="escape">
    <button ref="button" type="button" class="chip" :class="{ empty: !now }" :aria-label="now ? `${label}: ${now}` : label" :aria-expanded="open" @click="toggle"><slot /></button>
    <!-- Takes a tap beside the menu on a phone, where the card is dimmed, so that it only closes the menu. -->
    <span v-if="open" class="behind" aria-hidden="true" @click="close"></span>
    <span v-if="open" class="options" :class="{ 'to-left': right, up }" role="group" :aria-label="label">
      <button v-for="(o, i) in options" :key="i" type="button" :aria-pressed="o.on" @click="pick(o.value)">
        <i v-if="o.dot" class="dot" :style="{ background: o.dot }"></i><span class="grow">{{ o.name }}</span><small v-if="o.side">{{ o.side }}</small><span v-if="o.on" aria-hidden="true">✓</span>
      </button>
      <slot name="more" :close="close" />
    </span>
  </span>
</template>

<style scoped>
.pick { position: relative; display: inline-flex; max-width: 100%; }
.chip { display: inline-flex; gap: 7px; align-items: center; height: 30px; max-width: 100%; padding: 0 11px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); font-size: 13.5px; white-space: nowrap; cursor: pointer; }
.chip:hover, .chip[aria-expanded='true'] { background: #f4f1fc; }
.chip.empty { color: var(--muted); }
.small .chip { width: 30px; padding: 0; justify-content: center; }
.plain { min-width: 0; }
.plain .chip { max-width: calc(100% + 8px); height: 32px; margin-left: -8px; padding: 0 8px; border: 0; border-radius: 8px; background: none; font-size: 15px; font-weight: 500; }
.plain .chip.empty { font-weight: 400; }
.plain .chip:hover, .plain .chip[aria-expanded='true'] { background: var(--tint); }
.behind { display: none; }
.options { position: absolute; z-index: 5; top: calc(100% + 6px); left: 0; width: 240px; max-height: 320px; overflow-y: auto; overscroll-behavior: contain; box-sizing: border-box; padding: 6px; border-radius: 16px; background: var(--card); border: 1px solid var(--line); box-shadow: 0 18px 48px rgb(41 31 97 / 0.2); }
.options.to-left { left: auto; right: 0; }
.options.up { top: auto; bottom: calc(100% + 6px); }
.options button { display: flex; gap: 9px; align-items: center; width: 100%; padding: 9px 12px; border: 0; border-radius: 11px; background: none; font-size: 13.5px; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.options button:hover { background: #f4f1fc; }
.options small { color: var(--muted); }
.dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
@media (max-width: 760px) {
  .chip { height: 36px; padding: 0 13px; font-size: 13.5px; }
  .small .chip { width: 36px; }
  .plain .chip { height: 40px; padding: 0 8px; font-size: 15px; }
  .behind { display: block; position: fixed; z-index: 44; inset: 0; background: rgb(23 19 41 / 0.28); }
  .options, .options.to-left, .options.up { position: fixed; z-index: 45; top: auto; left: 12px; right: 12px; bottom: calc(env(safe-area-inset-bottom) + 14px); width: auto; max-height: 60dvh; border-radius: 22px; }
  .options button { padding: 14px 16px; font-size: 15px; }
}
</style>
