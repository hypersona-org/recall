<script setup lang="ts">
// The place to review a result: approve it, or send it back with a few words on what should change. With `keys`, for the
// one open result, A approves and S sends back.
import { computed, ref, watch } from 'vue'
import NoteBox from './NoteBox.vue'
import type { Held } from './answering'
import { drafts, joined, reviewDraft } from './drafts'
import type { Check } from './foryou'
import type { ReviewVerdict } from './kinds/review'

const props = defineProps<{ task: string, name: string, agent: string, run?: string, checks: Check[], unsent?: Held, keys?: boolean }>()
const emit = defineEmits<{ give: [Held], seen: [Held] }>()
const draft = reviewDraft(props.task)
const note = ref('')
// Words that could not go with the result before this one stand in the box again, as after Undo.
watch(() => props.unsent, (one) => {
  if (!one) return
  const there = drafts.get(draft) ?? ''
  if (one.unsent === 'new' || !there) { note.value = joined(one.typed, there); drafts.set(draft, note.value) }
  emit('seen', one)
}, { immediate: true })
const box = ref<InstanceType<typeof NoteBox>>()
const wordless = ref(false)
const missing = computed(() => props.checks.filter((one) => !one.passed).length)
const hint = computed(() => [
  missing.value ? `${missing.value === 1 ? 'One check is' : `${missing.value} checks are`} not done.` : '', 'Sending back needs a few words.',
].filter(Boolean).join(' '))
function decide(verdict: ReviewVerdict) {
  const words = note.value.trim()
  if (verdict === 'SentBack' && !words) {
    wordless.value = true
    box.value?.focus()
    return
  }
  drafts.delete(draft)
  emit('give', { key: props.task, to: props.agent, text: verdict === 'Approved' ? props.name : words, typed: note.value, verdict, run: props.run })
}
const press = (key: string) => { if (key === 'a') decide('Approved'); else if (key === 's') decide('SentBack') }
</script>

<template>
  <NoteBox ref="box" v-model="note" :draft="draft" :keys="keys" placeholder="What should change, or a word of thanks" label="What should change, or a word of thanks" @press="press">
    <template v-if="unsent" #above><p class="unsent" role="status">Your words were not sent, because this newer result came in first.</p></template>
    <button class="primary" type="button" @click="decide('Approved')">Approve<kbd v-if="keys" aria-hidden="true">A</kbd></button>
    <button class="ghost" type="button" @click="decide('SentBack')">Send back<kbd v-if="keys" aria-hidden="true">S</kbd></button>
    <span class="hint" :class="{ wordless: wordless && !note.trim() }" role="status">{{ hint }}</span>
  </NoteBox>
</template>

<style scoped>
.primary { border: 1px solid var(--primary); }
.hint { margin-left: 8px; font-size: 13.5px; line-height: 20px; color: var(--muted); }
.unsent { margin: 0; padding: 14px 18px 0; font-size: 13.5px; line-height: 20px; font-weight: 500; color: var(--amber); }
.wordless { color: var(--amber); font-weight: 500; }
@media (max-width: 760px) { .hint { order: -1; width: 100%; margin: 0 4px; } .hint:not(.wordless) { display: none; } }
</style>
