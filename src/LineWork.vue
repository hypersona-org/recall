<script setup lang="ts">
// How a line goes: its last results, the tasks on it, who may take them and the projects that use it.
import { computed } from 'vue'
import Icon from './Icon.vue'
import RowList from './RowList.vue'
import type { Row } from '@hypersona-org/sdk/sync'
import { taskNumber } from './find'
import type { Line } from './kinds/line'
import { howItWent, onItNow, wentInWords } from './lines'
import { colour, projectsUsing, snapshot, tone, type Board } from './store'

const props = defineProps<{ board: Board, line: Row<Line> }>()
defineEmits<{ task: [string] }>()
const FEW = 6
const went = computed(() => howItWent(props.line.key, snapshot(props.board)))
const tasks = computed(() => onItNow(props.line.key, props.board.rows.tasks.value))
const items = computed(() => tasks.value.slice(0, FEW).map((t) => ({ key: t.key, name: t.data.name, number: taskNumber(t.data.number, props.board.prefix.value) })))
const projects = computed(() => projectsUsing(props.board, props.line.key))
</script>

<template>
  <div>
    <h3 class="label-over">{{ went.length > 1 ? `Last ${went.length} results` : 'Results' }}</h3>
    <ul v-if="went.length" class="went">
      <li v-for="one in went" :key="one.key"><button type="button" :class="one.approved ? 't-green' : 't-amber'" :title="one.name" :aria-label="`${one.name}: ${one.approved ? 'approved the first time' : 'sent back'}`" @click="$emit('task', one.task)"><Icon :name="one.approved ? 'check' : 'reply'" :size="16" /></button></li>
    </ul>
    <p>{{ wentInWords(went) }}</p>
    <h3 class="label-over">On it now</h3>
    <RowList v-if="items.length" :items="items" @open="$emit('task', $event)" />
    <p v-else class="muted">Nothing. Give it a task to start.</p>
    <p v-if="tasks.length > FEW" class="muted more">and {{ tasks.length - FEW }} more</p>
    <h3 class="label-over">Who may take it</h3>
    <a v-for="a in line.data.agents ?? []" :key="a" class="who" :href="`#/agents/${encodeURIComponent(a)}`"><span class="face" :style="{ background: colour(a) }"></span>{{ a }}</a>
    <p v-if="!line.data.agents?.length" class="muted">Any agent you allowed.</p>
    <h3 class="label-over">Used in</h3>
    <a v-for="p in projects" :key="p.key" class="who" :href="`#/project/${encodeURIComponent(p.key)}`"><i class="spot" :style="{ background: `var(--spot-${tone(p.data.name)})` }"></i>{{ p.data.name }}</a>
    <p v-if="!projects.length" class="muted">No project uses it yet.</p>
  </div>
</template>

<style scoped>
p { margin: 0; }
.went { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; margin: 0 0 10px; padding: 0; }
.went button { width: 28px; height: 28px; display: grid; place-items: center; border: 0; border-radius: 50%; padding: 0; cursor: pointer; }
.more { margin-top: 8px; }
.who { display: flex; gap: 8px; align-items: center; width: fit-content; max-width: 100%; text-decoration: none; overflow-wrap: anywhere; }
.who + .who { margin-top: 4px; }
.who:hover { text-decoration: underline; text-underline-offset: 3px; }
</style>
