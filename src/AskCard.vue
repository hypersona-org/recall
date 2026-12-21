<script setup lang="ts">
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, nextTick, ref, watch } from 'vue'
import { ago, colour, type Ask, type Board } from './store'

const props = defineProps<{ board: Board, ask: Row<Ask>, compact?: boolean }>()
const writing = ref(false)
const field = ref<HTMLInputElement>()
// The answer field takes the focus when it opens, as the person just asked to write.
watch(writing, (open) => { if (open) void nextTick(() => field.value?.focus()) })
const text = ref('')
const task = computed(() => props.board.rows.tasks.value.find((t) => t.key === props.ask.data.task))
const project = computed(() => props.board.rows.projects.value.find((p) => p.key === task.value?.data.project))
const options = computed(() => (props.ask.data.options?.length ? props.ask.data.options : ['Yes', 'No']))

/** Only the person answers: the answer is its own kind, which agents may read but not write. */
function answer(reply: string) {
  if (!reply.trim()) return
  props.board.answers.insert({ ask: props.ask.key, text: reply.trim(), dateCreated: new Date().toISOString() })
  writing.value = false
}
</script>

<template>
  <div class="ask">
    <div class="muted" style="display: flex; flex-wrap: wrap; gap: 2px 6px; align-items: center; font-size: 12.5px">
      <span class="face" :style="{ background: colour(ask.data.from) }"></span>
      <span class="mono" style="color: var(--fg)">{{ ask.data.from }}</span>
      <span v-if="project" style="white-space: nowrap">· {{ project.data.name }}</span>
      <span v-if="compact">· {{ ago(ask.data.dateCreated) }}</span>
    </div>
    <p style="margin: 8px 0 0; font-size: 15px">{{ ask.data.question }}</p>
    <div v-if="!writing" class="choices">
      <button v-for="(o, i) in options" :key="o" :class="i === 0 ? 'primary' : 'ghost'" type="button" @click="answer(o)">{{ o }}</button>
      <button class="ghost" type="button" @click="writing = true">Answer…</button>
    </div>
    <form v-else class="choices" @submit.prevent="answer(text)">
      <input ref="field" v-model="text" class="field grow" placeholder="Your answer" aria-label="Your answer" />
      <button class="primary" type="submit">Send</button>
    </form>
  </div>
</template>
