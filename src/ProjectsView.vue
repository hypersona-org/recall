<script setup lang="ts">
import { computed } from 'vue'
import AskCard from './AskCard.vue'
import type { Making } from './Compose.vue'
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
  const line = asks[0] ? `${asks[0].data.from} asks: ${asks[0].data.question}`
    : latest ? `${latest.data.from}: ${latest.data.text} · ${ago(latest.data.dateCreated)}` : p.data.description ?? ''
  return { p, tasks, done, agents, label, tone, line }
}).sort((a, b) => (b.p.data.dateModified ?? b.p.data.dateCreated).localeCompare(a.p.data.dateModified ?? a.p.data.dateCreated)))

const agents = computed(() => {
  const seen = new Map<string, { name: string, last: string, doing?: string }>()
  const note = (name: string | undefined, when: string, doing?: string) => {
    if (!name || name === 'you') return
    const known = seen.get(name)
    if (!known || known.last < when) seen.set(name, { name, last: when, doing: doing ?? known?.doing })
  }
  props.board.rows.tasks.value.forEach((t) => note(t.data.claimedBy, t.data.dateModified ?? t.data.dateCreated, t.data.status === 'Claimed' ? t.data.name : undefined))
  props.board.rows.updates.value.forEach((u) => note(u.data.from, u.data.dateCreated))
  props.board.rows.asks.value.forEach((a) => note(a.data.from, a.data.dateCreated))
  return [...seen.values()].sort((a, b) => b.last.localeCompare(a.last))
})
const working = computed(() => agents.value.filter((a) => Date.now() - new Date(a.last).getTime() < 15 * 60000).length)
const away = computed(() => {
  const since = Date.now() - 8 * 3600000
  const recent = props.board.rows.updates.value.filter((u) => new Date(u.data.dateCreated).getTime() > since && u.data.from !== 'you')
  return recent.length ? `While you were away: ${recent.slice(-3).map((u) => `${u.data.from} ${u.data.text.charAt(0).toLowerCase()}${u.data.text.slice(1).replace(/\.$/, '')}`).join('; ')}.` : ''
})
const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
</script>

<template>
  <div class="projects">
    <div class="split">
      <section>
        <div class="above" style="display: flex; gap: 10px; align-items: center">
          <span class="eyebrow"><span class="live" :class="{ off: !working }"></span>{{ working }} agent{{ working === 1 ? '' : 's' }} working</span>
          <span class="muted" style="font-size: 12.5px">{{ today }}</span>
        </div>
        <h1>Projects</h1>
        <p class="lede">Hand work to your agents and see it move while you are away. Every task lives in your Hypersona, so any agent can pick it up.</p>
        <div style="display: flex; gap: 10px; align-items: center; margin-bottom: 16px; flex-wrap: wrap">
          <nav class="segment light" aria-label="View"><button aria-pressed="true">Projects</button><a href="#/tasks">List</a><a href="#/board">Board</a></nav>
          <button class="ghost pillbtn" type="button" @click="$emit('make', 'project')">＋ Project</button>
        </div>
        <a v-if="away" class="card away" href="#/timeline"><span>🕑</span><span class="grow clamp">{{ away }}</span><span>See timeline</span></a>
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
      </section>

      <aside>
        <section class="card glass section">
          <header><h2>Waiting on you <span class="badge t-slate">{{ board.waiting.value.length }}</span></h2></header>
          <p class="muted" style="margin: 0 0 6px">Agents may ask. Only you answer.</p>
          <div class="rows">
            <AskCard v-for="a in board.waiting.value" :key="a.key" :board="board" :ask="a" style="padding: 14px 0" />
          </div>
          <p v-if="!board.waiting.value.length" class="muted">Nothing waiting on you.</p>
        </section>
        <section class="card section" style="margin-top: 16px">
          <header><h2>Agents on the board</h2><a class="ghost" href="#/agents">Manage</a></header>
          <div v-for="a in agents" :key="a.name" style="display: flex; gap: 12px; align-items: center; padding: 8px 0">
            <span class="face" style="width: 28px; height: 28px" :style="{ background: colour(a.name) }"></span>
            <span class="grow"><span class="mono" style="display: block">{{ a.name }}</span><small class="muted">{{ a.doing ? `Working on ${a.doing}` : `Seen ${ago(a.last)}` }}</small></span>
            <span v-if="Date.now() - new Date(a.last).getTime() < 15 * 60000" class="badge t-green">Live</span>
          </div>
          <p v-if="!agents.length" class="muted">No agent has used the board yet. Connect one to Hypersona and ask it to claim a task.</p>
        </section>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.split { display: grid; grid-template-columns: minmax(0, 1fr) 420px; gap: 48px; align-items: start; }
aside { margin-top: 34px; }
.away { display: flex; gap: 12px; align-items: center; padding: 10px 16px; margin-bottom: 28px; text-decoration: none; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.pcard { display: grid; gap: 8px; padding: 22px 24px; text-decoration: none; }
.pcard header { display: flex; justify-content: space-between; align-items: center; }
.pcard p { margin: 0; }
.progress { display: flex; gap: 8px; align-items: center; margin: 10px 0 6px; font-size: 13px; }
.small { font-size: 13px; }
.clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
@media (max-width: 1100px) { .split { grid-template-columns: 1fr; } aside { margin-top: 0; } }
@media (max-width: 760px) { .grid { grid-template-columns: 1fr; } }
</style>
