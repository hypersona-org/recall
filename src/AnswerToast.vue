<script setup lang="ts">
// Says what an agent is about to get, or which memory is forgotten, for as long as the person can take it back. `open` says that a question or a result
// is open, which has its box at the bottom of a phone's screen.
import { computed, onMounted, onUnmounted } from 'vue'
import Icon from './Icon.vue'
import type { Held } from './answering'
import { putBack } from './drafts'
import { typing } from './keyboard'
import type { Board } from './store'

const props = defineProps<{ board: Board, open?: boolean }>()
const emit = defineEmits<{ undone: [Held] }>()
const last = computed(() => props.board.answering.held.value.at(-1))
/** Words the agent did not get, or a memory that is still there, until the person has seen that. */
const unsent = computed(() => {
  const one = props.board.answering.unsent.value.find(({ unsent }) => unsent === 'new')
  if (!one) return undefined
  const at = encodeURIComponent(one.key)
  return one.forget ? { says: `${one.forget.refused ? 'Hypersona did not delete this memory' : 'Not forgotten, because it changed'}: “${one.text}”`, href: `#/memory/${at}` } : { says: `Not sent to ${one.to}: “${one.typed.trim()}”`, href: `#/review/${at}` }
})
const says = computed(() => {
  if (!last.value) return ''
  const { to, text, verdict, forget } = last.value
  if (forget) return `Forgotten: “${text}”`
  if (verdict === 'Approved') return `You approved “${text}”`
  return verdict ? `${to} gets it back: “${text}”` : `${to} gets “${text}”`
})
function undo() {
  const back = props.board.answering.undo()
  if (!back) return
  putBack(back)
  emit('undone', back)
}
const press = (event: KeyboardEvent) => { if (event.key.toLowerCase() === 'z' && !typing(event) && last.value) undo() }
onMounted(() => addEventListener('keydown', press))
onUnmounted(() => removeEventListener('keydown', press))
</script>

<template>
  <div class="say" :class="{ away: open }" role="status">
    <div v-if="last" class="toast">
      <Icon name="check" /><span class="cut">{{ says }}</span>
      <button type="button" @click="undo">Undo<kbd aria-hidden="true">Z</kbd></button>
    </div>
    <div v-else-if="unsent" class="toast">
      <span class="cut">{{ unsent.says }}</span>
      <a :href="unsent.href">See</a>
    </div>
  </div>
</template>

<style scoped>
.say { position: fixed; z-index: 50; left: 16px; right: 16px; bottom: 28px; display: flex; justify-content: center; pointer-events: none; }
.toast { display: flex; align-items: center; gap: 12px; max-width: min(560px, 100%); padding: 10px 10px 10px 18px; border-radius: 12px; background: #17102f; color: #fff; font-size: 15px; line-height: 24px; box-shadow: 0 18px 40px -10px rgb(23 16 47 / 0.5); pointer-events: auto; }
button, .toast a { flex: none; height: 36px; padding: 0 14px; border: 0; border-radius: 10px; background: rgb(255 255 255 / 0.14); color: #fff; font-weight: 600; cursor: pointer; }
.toast a { line-height: 36px; text-decoration: none; }
.toast svg { flex: none; }
button:hover, .toast a:hover { background: rgb(255 255 255 / 0.22); }
kbd { margin-left: 8px; font: inherit; font-weight: 500; font-size: 13.5px; opacity: 0.75; }
@media (max-width: 760px) {
  /* Above the tab bar, or above the answer box of an open question. */
  .say { bottom: calc(env(safe-area-inset-bottom) + 92px); }
  .away { bottom: calc(var(--answer, 160px) + 16px); }
  button, .toast a { height: 44px; }
  .toast a { line-height: 44px; }
  kbd { display: none; }
}
</style>
