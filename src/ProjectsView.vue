<script setup lang="ts">
import { computed } from 'vue'
import type { Making } from './Compose.vue'
import Icon from './Icon.vue'
import PageBar from './PageBar.vue'
import TaskViews from './TaskViews.vue'
import { splitQuestion } from './questions'
import { ago, colour, type Board } from './store'

const props = defineProps<{ board: Board }>()
defineEmits<{ make: [Making] }>()

const STAGE_TONE = { Idea: 'slate', Planning: 'amber', Building: 'rose', Finished: 'green' } as const
const BAR = { slate: '#94a3b8', amber: 'var(--amber)', rose: 'var(--rose)', green: 'var(--green)', sky: 'var(--sky)' }

const cards = computed(() => props.board.rows.projects.value.map((p) => {
  const tasks = props.board.rows.tasks.value.filter((t) => t.data.project === p.key)
  const done = tasks.filter((t) => t.data.status === 'Done').length
  const asks = props.board.waiting.value.filter((a) => tasks.some((t) => t.key === a.data.task))
  const agents = [...new Set(tasks.map((t) => t.data.claimedBy).filter((a): a is string => !!a && a !== 'you'))]
  const latest = props.board.rows.updates.value.filter((u) => u.data.project === p.key || tasks.some((t) => t.key === u.data.task))
    .sort((a, b) => b.data.dateCreated.localeCompare(a.data.dateCreated))[0]
  const repeats = tasks.some((t) => t.data.repeats)
  const [label, tone] = asks.length ? ['Waiting on you', 'amber'] as const
    : repeats ? ['Repeats', 'green'] as const
    : tasks.some((t) => t.data.status === 'Claimed') && p.data.stage !== 'Building' ? ['Working', 'sky'] as const
    : [p.data.stage ?? 'Idea', STAGE_TONE[p.data.stage ?? 'Idea']] as const
  const line = asks[0] ? `${asks[0].data.from} asks: ${splitQuestion(asks[0].data.question).title}`
    : latest ? `${latest.data.from}: ${latest.data.text} · ${ago(latest.data.dateCreated)}` : p.data.description ?? ''
  return { p, tasks, done, agents, label, tone, line }
}).sort((a, b) => (b.p.data.dateModified ?? b.p.data.dateCreated).localeCompare(a.p.data.dateModified ?? a.p.data.dateCreated)))

</script>

<template>
  <div>
    <PageBar title="Tasks"><TaskViews now="projects" /><span class="grow"></span><button class="ghost wide-only" type="button" @click="$emit('make', 'project')"><Icon name="plus" :size="16" />New project</button></PageBar>
    <div class="inner">
    <div v-if="cards.length" class="grid">
      <a v-for="c in cards" :key="c.p.key" class="card pcard" :href="`#/project/${encodeURIComponent(c.p.key)}`">
        <header><h2>{{ c.p.data.name }}</h2><span class="badge" :class="`t-${c.tone}`">{{ c.label }}</span></header>
        <p class="muted">{{ c.p.data.description }}</p>
        <div class="progress">
          <span class="faces"><span v-for="a in c.agents.slice(0, 3)" :key="a" class="face" :style="{ background: colour(a) }"></span></span>
          <span class="muted">{{ c.agents.length }} agent{{ c.agents.length === 1 ? '' : 's' }}</span>
          <span class="bar-track"><span :style="{ width: `${c.tasks.length ? (100 * c.done) / c.tasks.length : 0}%`, background: BAR[c.tone] }"></span></span>
          <span>{{ c.done }} of {{ c.tasks.length }}</span>
        </div>
        <p class="muted small">{{ c.line }}</p>
      </a>
    </div>
    <div v-else class="card empty">
      <p>No projects yet. Start one, or ask your agent: "Make a Recall project for the planner app and add the open tasks."</p>
      <button class="primary" type="button" @click="$emit('make', 'project')">New project</button>
    </div>
    </div>
  </div>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 400px), 1fr)); gap: 16px; }
.pcard { display: grid; gap: 8px; align-content: start; padding: 20px 24px; text-decoration: none; }
.pcard:hover { border-color: #cfc7e6; }
.pcard header { display: flex; gap: 12px; justify-content: space-between; align-items: center; }
.pcard p { margin: 0; overflow-wrap: anywhere; }
.pcard h2 { min-width: 0; overflow-wrap: anywhere; }
.progress { display: flex; gap: 8px; align-items: center; margin: 8px 0 4px; font-size: 13.5px; }
.small { font-size: 13.5px; }
</style>
