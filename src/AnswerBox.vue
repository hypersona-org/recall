<script setup lang="ts">
// The place to answer a question: a note, and the options its agent wrote, all looking alike so none is favoured. With
// `keys`, for the one open question, the numbers 1 to 9 press them. With `later` it can be set aside until tomorrow.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import NoteBox from './NoteBox.vue'
import { answerText, type Held } from './answering'
import { drafts } from './drafts'
import type { Ask } from './store'

const props = defineProps<{ ask: Row<Ask>, keys?: boolean, later?: boolean }>()
const emit = defineEmits<{ give: [Held], later: [] }>()
const options = computed(() => (props.ask.data.options?.length ? props.ask.data.options : ['Yes', 'No']))
const note = ref('')
function give(option?: string) {
  const text = answerText(option, note.value)
  if (!text) return
  drafts.delete(props.ask.key)
  emit('give', { key: props.ask.key, to: props.ask.data.from, text, typed: note.value })
}
function press(key: string) {
  const option = /^[1-9]$/.test(key) ? options.value[Number(key) - 1] : undefined
  if (option) give(option)
}
</script>

<template>
  <NoteBox v-model="note" :draft="ask.key" :keys="keys" placeholder="Add a note, or write your own answer" label="Your note or answer" @send="give()" @press="press">
    <button v-for="(option, n) in options" :key="option" class="option" type="button" @click="give(option)">{{ option }}<kbd v-if="keys && n < 9" aria-hidden="true">{{ n + 1 }}</kbd></button>
    <button v-if="note.trim()" class="own" type="submit">Send only my words</button>
    <button v-if="later" class="own later" type="button" @click="$emit('later')"><Icon name="moon" :size="16" />Later</button>
  </NoteBox>
</template>

<style scoped>
.option { border: 1px solid #dcd4f5; background: var(--tint); color: var(--primary); text-align: left; }
.option:hover { background: #e8e2fa; border-color: #c9bdf0; }
.own { border: 1px solid transparent; background: none; color: var(--muted); }
.own:hover { color: var(--fg); }
.later { display: inline-flex; gap: 8px; align-items: center; margin-left: auto; }
/* A phone has it under the three dots, so the answers have all the room. */
@media (max-width: 760px) { .later { display: none; } }
</style>
