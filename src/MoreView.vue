<script setup lang="ts">
// What has no tab of its own on a phone: agents, lines, the timeline, the projects, and the persona Recall works in.
import { computed } from 'vue'
import Icon from './Icon.vue'
import PageBar from './PageBar.vue'
import { agentsOf } from './agents'
import { openProjects, savedState } from './places'
import { snapshot, tone, type Board } from './store'

const props = defineProps<{ board: Board }>()
defineEmits<{ persona: [], access: [], disconnect: [] }>()
const projects = computed(() => openProjects(props.board.rows.projects.value, props.board.rows.tasks.value))
const working = computed(() => agentsOf(snapshot(props.board), props.board.waiting.value, props.board.toReview.value).filter((a) => a.group === 'Working now').length)
</script>

<template>
  <div>
    <PageBar title="More" />
    <div class="inner more">
      <nav class="card" aria-label="More pages">
        <a href="#/agents" class="tall"><Icon name="agents" :size="20" /><b class="grow">Agents</b><small v-if="working">{{ working }} working now</small><Icon name="next" :size="16" /></a>
        <a href="#/lines" class="tall"><Icon name="lines" :size="20" /><b class="grow">Lines</b><small v-if="board.rows.lines.value.length">{{ board.rows.lines.value.length }}</small><Icon name="next" :size="16" /></a>
        <a href="#/timeline" class="tall"><Icon name="timeline" :size="20" /><b class="grow">Timeline</b><Icon name="next" :size="16" /></a>
      </nav>
      <template v-if="projects.length">
        <h2>Projects</h2>
        <nav class="card" aria-label="Projects">
          <a v-for="p in projects" :key="p.key" :href="`#/project/${encodeURIComponent(p.key)}`"><i class="spot" :style="{ background: `var(--spot-${tone(p.name)})` }"></i><span class="grow cut">{{ p.name }}</span><small>{{ p.open }} open</small></a>
        </nav>
      </template>
      <h2>You</h2>
      <div class="card">
        <div class="tall"><span class="initial" aria-hidden="true">{{ board.name[0]?.toUpperCase() }}</span><span class="grow"><b class="cut">{{ board.name }}</b><small>Your persona · {{ savedState(board.pending.value).toLowerCase() }}</small></span></div>
        <button type="button" @click="$emit('persona')">Switch persona</button>
        <button type="button" @click="$emit('access')">What Recall can see</button>
        <button type="button" @click="$emit('disconnect')">Disconnect Recall</button>
        <a href="https://github.com/hypersona-org/recall" target="_blank" rel="noopener">Source on GitHub</a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.more { max-width: 640px; }
h2 { margin: 26px 0 8px; font-size: 13.5px; line-height: 20px; letter-spacing: 0; color: var(--muted); }
.card { overflow: hidden; }
.card > * { width: 100%; min-height: 52px; display: flex; align-items: center; gap: 12px; padding: 8px 16px; border: 0; border-top: 1px solid var(--line); background: none; text-align: left; text-decoration: none; cursor: pointer; }
.card > :first-child { border-top: 0; }
.card > .tall { min-height: 60px; }
.card > div { cursor: default; }
b { display: block; font-weight: 500; }
small { color: var(--muted); font-size: 13.5px; line-height: 20px; white-space: nowrap; }
.initial { width: 28px; height: 28px; font-size: 13.5px; }
</style>
