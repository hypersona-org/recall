<script setup lang="ts">
// The task a question or a result is about, to read beside it: its details, its description, its links and what waits for
// the person. A result shows the links of its task itself.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed } from 'vue'
import LinkRows from './LinkRows.vue'
import Markdown from './Markdown.vue'
import Priority from './Priority.vue'
import { taskNumber, whoHas, type Kept } from './find'
import { colour, tone, type Board, type Task } from './store'

const props = defineProps<{ board: Board, task: Row<Task>, holds: Kept<Task>[], review?: boolean }>()
defineEmits<{ open: [string] }>()
const number = (task: Kept<Task>) => taskNumber(task.data.number, props.board.prefix.value)
const project = computed(() => props.board.rows.projects.value.find((p) => p.key === props.task.data.project))
const cycle = computed(() => props.board.rows.cycles.value.find((c) => c.key === props.task.data.cycle))
const who = computed(() => whoHas(props.task.data))
const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const links = computed(() => (props.review ? [] : [...new Set([...(props.task.data.attachments ?? []), ...(props.task.data.pullRequests ?? [])])].map((href) => ({ href }))))
</script>

<template>
  <div class="facts">
    <p v-if="number(task)" class="number">{{ number(task) }}</p>
    <h3>{{ task.data.name }}</h3>
    <dl>
      <template v-if="project"><dt>Project</dt><dd><i class="dot" :style="{ background: `var(--${tone(project.data.name)})` }"></i>{{ project.data.name }}</dd></template>
      <template v-if="task.data.priority"><dt>Priority</dt><dd><Priority :priority="task.data.priority" aria-hidden="true" />{{ task.data.priority }}</dd></template>
      <template v-if="cycle"><dt>Cycle</dt><dd>{{ cycle.data.name }}</dd></template>
      <template v-if="task.data.due"><dt>Due</dt><dd>{{ DAY.format(new Date(task.data.due)) }}</dd></template>
      <template v-if="who"><dt>Who</dt><dd><span v-if="who !== 'you'" class="face" :style="{ background: colour(who) }"></span>{{ who === 'you' ? 'You' : who }}</dd></template>
    </dl>
    <Markdown v-if="task.data.description" :text="task.data.description" />
    <LinkRows class="links" :board="board" :links="links" @task="$emit('open', $event)" />
    <section v-if="holds.length">
      <h3>Waits for your {{ review ? 'review' : 'answer' }}</h3>
      <div class="waits"><button v-for="t in holds" :key="t.key" type="button" @click="$emit('open', t.key)"><span class="number">{{ number(t) }}</span>{{ t.data.name }}</button></div>
    </section>
  </div>
</template>

<style scoped>
.facts { font-size: 15px; line-height: 24px; }
.number { margin: 0; font-size: 13.5px; line-height: 20px; font-weight: 500; color: var(--muted); white-space: nowrap; }
h3 { font: 600 18px/26px var(--sans); letter-spacing: -0.012em; margin: 4px 0 0; overflow-wrap: anywhere; }
dl { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 12px 8px; margin: 20px 0; }
dt { color: var(--muted); }
dd { margin: 0; display: flex; gap: 8px; align-items: center; min-width: 0; overflow-wrap: anywhere; }
dd .face { width: 20px; height: 20px; }
.dot { width: 8px; height: 8px; border-radius: 3px; flex: none; }
.links { margin-top: 20px; }
section { margin-top: 36px; }
section h3 { margin-bottom: 14px; }
.waits { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
.waits button { display: flex; gap: 12px; align-items: baseline; width: 100%; min-height: 52px; padding: 12px 16px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.waits button + button { border-top: 1px solid var(--line); }
.waits button:hover { background: var(--tint); }
</style>
