<script setup lang="ts">
// Every project: those with an end by that end, with how far each is and what comes next, then the areas, whose work goes
// on, and what is finished.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref } from 'vue'
import type { Making } from './Compose.vue'
import Icon from './Icon.vue'
import PageBar from './PageBar.vue'
import TaskViews from './TaskViews.vue'
import { useAround } from './around'
import { whoHas } from './find'
import { byEnd, endOf, endWords, nextMilestone, progressOf } from './lanes'
import { splitQuestion } from './questions'
import { colour, tone, type Board, type Project } from './store'
import { dayWords } from './weeks'

const props = defineProps<{ board: Board }>()
defineEmits<{ make: [Making] }>()
const { every, signs, today } = useAround(props.board)

function cardOf(project: Row<Project>) {
  const { key, data } = project
  const tasks = every.value.filter((task) => task.data.project === key)
  const open = tasks.filter((task) => task.data.status !== 'Done')
  const next = nextMilestone(data)
  const end = endOf(data)
  return {
    key, name: data.name, spot: `var(--spot-${tone(data.name)})`, about: data.description && splitQuestion(data.description).title,
    progress: progressOf(tasks), open: open.length, late: !!end && end < today.value && data.stage !== 'Finished',
    when: data.ongoing ? '' : endWords(data), next: next && `${next.name}${next.due ? ` on ${dayWords(next.due)}` : ''}`,
    you: open.filter((task) => signs.value.get(task.key)?.kind === 'you').length,
    agents: [...new Set(open.filter((task) => task.data.status !== 'Open').map((task) => whoHas(task.data)).filter((who): who is string => !!who && who !== 'you'))],
  }
}
const sorted = computed(() => [...props.board.rows.projects.value].sort(byEnd))
const finished = (one: Row<Project>) => one.data.stage === 'Finished'
const groups = computed(() => [
  { name: 'Projects', cards: sorted.value.filter((one) => !finished(one) && !one.data.ongoing).map(cardOf) },
  { name: 'Areas, work that goes on', cards: sorted.value.filter((one) => !finished(one) && one.data.ongoing).map(cardOf) },
  { name: 'Finished', folds: true, cards: sorted.value.filter(finished).map(cardOf) },
].filter(({ cards }) => cards.length))
const showFinished = ref(false)
</script>

<template>
  <div>
    <PageBar title="Tasks"><TaskViews now="projects" /><span class="grow wide-only"></span><button class="ghost wide-only" type="button" @click="$emit('make', 'project')"><Icon name="plus" :size="16" />New project</button></PageBar>
    <div class="inner">
      <section v-for="g in groups" :key="g.name" :aria-label="g.name">
        <h2 v-if="g.folds"><button type="button" :aria-expanded="showFinished" @click="showFinished = !showFinished"><Icon :name="showFinished ? 'down' : 'next'" :size="16" />{{ g.name }} <span class="muted">{{ g.cards.length }}</span></button></h2>
        <h2 v-else>{{ g.name }}</h2>
        <div v-if="!g.folds || showFinished" class="rows">
          <a v-for="c in g.cards" :key="c.key" class="project" :href="`#/project/${encodeURIComponent(c.key)}`">
            <span class="what"><b><i :style="{ background: c.spot }"></i>{{ c.name }}</b><span v-if="c.about" class="about">{{ c.about }}</span></span>
            <span v-if="c.when" class="far"><span :class="{ late: c.late }">{{ c.late ? `Late, ${c.when}` : c.when }}</span><span class="bar-track"><span :style="{ width: `${c.progress.percent}%`, background: c.spot }"></span></span><small>{{ c.progress.done }} of {{ c.progress.all }} done</small></span>
            <span v-else class="far"><small>{{ c.open }} open</small></span>
            <span class="now"><span v-if="c.next" class="next"><Icon name="flag" :size="16" />{{ c.next }}</span><span v-if="c.you" class="you"><Icon name="you" :size="16" />{{ c.you }} wait{{ c.you === 1 ? 's' : '' }} for you</span></span>
            <span class="faces"><span v-for="a in c.agents.slice(0, 4)" :key="a" class="face" role="img" :aria-label="a" :title="a" :style="{ background: colour(a) }"></span></span>
          </a>
        </div>
      </section>
      <div v-if="!groups.length" class="card empty">
        <p>No projects yet. Start one, or ask your agent: "Make a Recall project for the planner app and add the open tasks."</p>
        <button class="primary" type="button" @click="$emit('make', 'project')">New project</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
section + section { margin-top: 36px; }
h2 { margin: 0 0 14px; font: 600 18px/26px var(--sans); letter-spacing: -0.012em; }
h2 button { display: inline-flex; gap: 8px; align-items: center; padding: 0; border: 0; background: none; font: inherit; letter-spacing: inherit; cursor: pointer; }
h2 .muted { font-weight: 400; }
.rows { border: 1px solid var(--line); border-radius: 12px; background: var(--card); overflow: hidden; }
.project { display: grid; grid-template-columns: minmax(0, 1fr) 190px 220px 104px; gap: 28px; align-items: center; min-height: 84px; padding: 16px 20px; box-sizing: border-box; color: inherit; font-size: 15px; line-height: 22px; text-decoration: none; }
.project + .project { border-top: 1px solid var(--line); }
.project:hover { background: var(--tint); }
.what { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
b { display: flex; gap: 10px; align-items: baseline; font-weight: 600; }
b i { flex: none; width: 8px; height: 8px; border-radius: 3px; transform: translateY(-1px); }
.about { padding-left: 18px; color: var(--muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.far { display: grid; gap: 6px; }
.far .bar-track { flex: none; }
.far .late { color: var(--rose); font-weight: 500; }
small { color: var(--muted); font-size: 13.5px; line-height: 20px; }
.now { display: grid; gap: 4px; min-width: 0; font-size: 13.5px; line-height: 20px; }
.now > span { display: flex; gap: 8px; align-items: center; min-width: 0; overflow-wrap: anywhere; }
.now svg { flex: none; }
.next { color: var(--muted); }
.you { color: var(--amber); font-weight: 500; }
.faces { display: flex; justify-content: flex-end; gap: 4px; }
.faces .face { width: 22px; height: 22px; }
@media (max-width: 1150px) { .project { grid-template-columns: minmax(0, 1fr) 190px; gap: 12px 28px; } .now { grid-column: 1; padding-left: 18px; } }
@media (max-width: 760px) {
  .project { grid-template-columns: minmax(0, 1fr); padding: 16px; }
  .far { padding-left: 18px; }
  .faces { display: none; }
}
</style>
