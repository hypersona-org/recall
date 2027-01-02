<script setup lang="ts">
// A task as a card on the board: its priority, number, who has it and its name, with one line on what it waits for or by
// when it is due. Clicking it opens the task beside the board.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed } from 'vue'
import Icon, { type IconName } from './Icon.vue'
import Priority from './Priority.vue'
import { taskNumber, whoHas } from './find'
import type { Sign } from './lanes'
import { colour, tone, type Board, type Task } from './store'

/** `project` is the name of the project it is in, where the row does not say so. `faceless` where the row is who has it. */
const props = defineProps<{ board: Board, task: Row<Task>, sign?: Sign, project?: string, faceless?: boolean, picked?: boolean }>()
defineEmits<{ open: [] }>()
const ICONS: Record<Sign['kind'], IconName> = { you: 'you', waits: 'wait', late: 'today', due: 'today', pulls: 'pull' }
const who = computed(() => (props.faceless ? undefined : whoHas(props.task.data)))
</script>

<template>
  <article class="tcard" :class="{ picked }" :data-task="task.key" @click="$emit('open')">
    <span class="top">
      <Priority :priority="task.data.priority" /><span>{{ taskNumber(task.data.number, board.prefix.value) }}</span>
      <i v-if="project" class="spot" role="img" :aria-label="project" :title="project" :style="{ background: `var(--spot-${tone(project)})` }"></i>
      <span v-if="who" class="face" :class="{ me: who === 'you' }" role="img" :aria-label="who === 'you' ? 'You' : who" :title="who === 'you' ? 'You' : who" :style="who === 'you' ? {} : { background: colour(who) }">{{ who === 'you' ? board.name[0]?.toUpperCase() : '' }}</span>
    </span>
    <button type="button" class="name" @click.stop="$emit('open')">{{ task.data.name }}</button>
    <span v-if="sign" class="sign" :class="sign.kind"><Icon :name="ICONS[sign.kind]" :size="14" /><span>{{ sign.text }}</span></span>
  </article>
</template>

<style scoped>
/* A board can hold a thousand tasks: the browser draws a card only when it comes near the screen. */
.tcard { display: block; padding: 9px 11px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); overflow-wrap: anywhere; cursor: pointer; content-visibility: auto; contain-intrinsic-height: auto 84px; }
.tcard:hover { border-color: #cfc7e6; }
.tcard.picked { border-color: var(--primary); box-shadow: 0 0 0 1px var(--primary); }
.tcard:has(.name:focus-visible) { outline: 2px solid var(--primary); outline-offset: 1px; }
.top { display: flex; align-items: center; gap: 7px; min-height: 20px; font-size: 13px; line-height: 20px; color: var(--muted); }
.face { width: 20px; height: 20px; margin-left: auto; }
.name { display: block; width: 100%; margin-top: 3px; padding: 0; border: 0; outline: 0; background: none; color: inherit; font-size: 14px; font-weight: 500; line-height: 20px; text-align: left; cursor: pointer; }
.sign { display: flex; gap: 6px; align-items: flex-start; margin-top: 6px; font-size: 13px; line-height: 18px; color: var(--muted); }
.sign svg { flex: none; margin-top: 2px; }
.sign.you { color: var(--amber); font-weight: 500; }
.sign.late { color: var(--rose); font-weight: 500; }
@media (max-width: 760px) {
  .tcard { padding: 12px 14px; }
  .name { font-size: 15px; line-height: 22px; }
  .top, .sign { font-size: 13.5px; }
}
</style>
