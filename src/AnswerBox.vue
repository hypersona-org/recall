<script setup lang="ts">
// The place to answer a question: a note, and the options its agent wrote, all looking alike so none is favoured. With
// `keys`, for the one open question, the numbers 1 to 9 press them.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { answerText, type Held } from './answering'
import { drafts } from './drafts'
import { typing } from './keyboard'
import type { Ask } from './store'

const props = defineProps<{ ask: Row<Ask>, keys?: boolean }>()
const emit = defineEmits<{ give: [Held] }>()
const options = computed(() => (props.ask.data.options?.length ? props.ask.data.options : ['Yes', 'No']))
const note = ref(drafts.get(props.ask.key) ?? '')
watch(note, (text) => { if (text) drafts.set(props.ask.key, text); else drafts.delete(props.ask.key) })
function give(option?: string) {
  const text = answerText(option, note.value)
  if (!text) return
  const typed = note.value
  drafts.delete(props.ask.key)
  emit('give', { ask: props.ask.key, text, typed })
}
/** The next question opens by itself after an answer, so a key pressed twice must not answer that one too. */
const SETTLE_MS = 500
let shown = 0
function press(event: KeyboardEvent) {
  if (!props.keys || event.repeat || typing(event) || document.querySelector('[role="dialog"], dialog[open]') || performance.now() - shown < SETTLE_MS) return
  const option = /^[1-9]$/.test(event.key) ? options.value[Number(event.key) - 1] : undefined
  if (option) give(option)
}
// On a phone the box stays at the bottom of the screen: what is above it has to know how high it is.
const box = ref<HTMLElement>()
const size = new ResizeObserver(() => document.documentElement.style.setProperty('--answer', `${box.value?.offsetHeight ?? 0}px`))
onMounted(() => { shown = performance.now(); addEventListener('keydown', press); if (props.keys && box.value) size.observe(box.value) })
onUnmounted(() => { removeEventListener('keydown', press); size.disconnect() })
</script>

<template>
  <form ref="box" class="answer" @submit.prevent="give()">
    <textarea v-model="note" rows="1" placeholder="Add a note, or write your own answer" aria-label="Your note or answer" @keydown.meta.enter.prevent="give()" @keydown.ctrl.enter.prevent="give()"></textarea>
    <div class="options">
      <button v-for="(option, n) in options" :key="option" class="option" type="button" @click="give(option)">{{ option }}<kbd v-if="keys && n < 9" aria-hidden="true">{{ n + 1 }}</kbd></button>
      <button v-if="note.trim()" class="own" type="submit">Send only my words</button>
    </div>
  </form>
</template>

<style scoped>
.answer { border: 1px solid #cfc7e6; border-radius: 12px; background: var(--card); box-shadow: 0 1px 3px rgb(42 30 97 / 0.06), 0 12px 32px -12px rgb(42 30 97 / 0.16); }
.answer:focus-within { border-color: var(--primary); }
textarea { display: block; box-sizing: border-box; width: 100%; min-height: 60px; max-height: 240px; padding: 16px 18px; border: 0; outline: 0; background: none; font: inherit; color: var(--fg); resize: none; field-sizing: content; }
textarea::placeholder { color: var(--muted); opacity: 1; }
.options { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px; border-top: 1px solid var(--line); }
.option, .own { min-height: 40px; padding: 7px 16px; border-radius: 10px; border: 1px solid #dcd4f5; background: var(--tint); color: var(--primary); font-weight: 600; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.option:hover { background: #e8e2fa; border-color: #c9bdf0; }
.own { background: none; border-color: transparent; color: var(--muted); }
.own:hover { color: var(--fg); }
kbd { margin-left: 8px; font: inherit; font-weight: 500; font-size: 13.5px; opacity: 0.75; }
@media (max-width: 760px) {
  textarea { min-height: 52px; font-size: 16px; padding: 14px 16px 12px; }
  kbd { display: none; }
  .option, .own { flex: 1 1 auto; min-height: 44px; text-align: center; }
}
</style>
