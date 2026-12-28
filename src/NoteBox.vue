<script setup lang="ts">
// A place to write with buttons under it: an answer to a question, or the review of a result. With `keys`, for the one
// that is open, a key pressed outside a field goes to the buttons, and the box stays at the bottom of a phone's screen.
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { drafts } from './drafts'
import { typing } from './keyboard'

const props = defineProps<{ draft: string, placeholder: string, label: string, keys?: boolean }>()
const emit = defineEmits<{ press: [string], send: [] }>()
const note = defineModel<string>({ required: true })
note.value = drafts.get(props.draft) ?? ''
watch(note, (text) => { if (text) drafts.set(props.draft, text); else drafts.delete(props.draft) })
/** The next one opens by itself after an answer, so a key pressed twice must not answer that one too. */
const SETTLE_MS = 500
let shown = 0
function press(event: KeyboardEvent) {
  // What stands over the page takes the keys, so of two open boxes only the one in front hears them.
  const over = [...document.querySelectorAll('[role="dialog"]')].at(-1)
  if (!props.keys || event.repeat || typing(event) || document.querySelector('dialog[open]') || (over && !over.contains(box.value!)) || performance.now() - shown < SETTLE_MS) return
  emit('press', event.key.toLowerCase())
  // A key that opens the field is not typed into it.
  if (document.activeElement === field.value) event.preventDefault()
}
// What is above the box on a phone has to know how high it is.
const box = ref<HTMLElement>()
const field = ref<HTMLTextAreaElement>()
defineExpose({ focus: () => field.value?.focus() })
const size = new ResizeObserver(() => document.documentElement.style.setProperty('--answer', `${box.value?.offsetHeight ?? 0}px`))
onMounted(() => { shown = performance.now(); addEventListener('keydown', press); if (props.keys && box.value) size.observe(box.value) })
onUnmounted(() => { removeEventListener('keydown', press); size.disconnect() })
</script>

<template>
  <form ref="box" class="note-box" @submit.prevent="emit('send')">
    <slot name="above"></slot>
    <textarea ref="field" v-model="note" rows="1" :placeholder="placeholder" :aria-label="label" @keydown.meta.enter.prevent="emit('send')" @keydown.ctrl.enter.prevent="emit('send')"></textarea>
    <div class="buttons"><slot></slot></div>
  </form>
</template>

<style scoped>
.note-box { border: 1px solid #cfc7e6; border-radius: 12px; background: var(--card); box-shadow: 0 1px 3px rgb(42 30 97 / 0.06), 0 12px 32px -12px rgb(42 30 97 / 0.16); }
.note-box:focus-within { border-color: var(--primary); }
textarea { display: block; box-sizing: border-box; width: 100%; min-height: 60px; max-height: 240px; padding: 16px 18px; border: 0; outline: 0; background: none; font: inherit; color: var(--fg); resize: none; field-sizing: content; }
textarea::placeholder { color: var(--muted); opacity: 1; }
.buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px; border-top: 1px solid var(--line); }
.buttons :deep(button) { min-height: 40px; padding: 7px 16px; border-radius: 10px; font-weight: 600; overflow-wrap: anywhere; cursor: pointer; }
.buttons :deep(kbd) { margin-left: 8px; font: inherit; font-weight: 500; font-size: 13.5px; opacity: 0.75; }
@media (max-width: 760px) {
  textarea { min-height: 52px; font-size: 16px; padding: 14px 16px 12px; }
  .buttons :deep(kbd) { display: none; }
  .buttons :deep(button) { flex: 1 1 auto; min-height: 44px; text-align: center; }
}
</style>
