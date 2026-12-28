<script setup lang="ts">
// What an agent works with: the lines it follows, and where the person decides what it may see.
import { computed } from 'vue'
import Icon from './Icon.vue'
import RowList from './RowList.vue'
import { linesOf } from './agents'
import { BASE, snapshot, type Board } from './store'

const props = defineProps<{ board: Board, name: string, through?: string }>()
const ACCESS = `${BASE}/admin/apps`
const lines = computed(() => linesOf(props.name, snapshot(props.board)).map((l) => ({ key: l.key, name: l.data.name, icon: 'lines' as const, href: `#/line/${encodeURIComponent(l.key)}` })))
</script>

<template>
  <div>
    <h3 class="label-over">Lines it follows</h3>
    <RowList v-if="lines.length" :items="lines" />
    <p v-else class="muted">None yet. On a line you say which agents may take it.</p>
    <h3 class="label-over">What it may see</h3>
    <p>You decide this in Hypersona, for each kind of data. {{ through ? `Turning ${through} off there stops every agent that comes in through it, ${name} too.` : 'You can turn it off there.' }} What it made stays on your board.</p>
    <a class="ghost" :href="ACCESS" target="_blank" rel="noopener">Open in Hypersona<Icon name="out" :size="16" /></a>
  </div>
</template>

<style scoped>
p { margin: 0; }
.ghost { margin-top: 14px; }
</style>
