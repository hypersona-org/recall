<script setup lang="ts">
// Lines: the persona's repeatable kinds of work. Each says what the work is for, what agents read first, how it is done,
// the checks a result must pass and how often you review. Projects pick the lines they use.
import { computed } from 'vue'
import Icon from './Icon.vue'
import PageBar from './PageBar.vue'
import { colour, column, passes, projectsUsing, runsOf, tone, type Board, type Column } from './store'

const props = defineProps<{ board: Board }>()
const REVIEW = { EveryResult: 'Review every result', FirstResults: 'Review the first 5', NoReview: 'No review' } as const
const week = () => new Date(Date.now() - 7 * 86400000).toISOString()
const cards = computed(() => props.board.rows.lines.value.map((l) => {
  const tasks = props.board.rows.tasks.value.filter((t) => t.data.line === l.key && t.data.status !== 'Dropped')
  const count = (c: Column) => tasks.filter((t) => column(t, props.board.waiting.value) === c).length
  const runs = tasks.flatMap((t) => runsOf(props.board, t.key)).filter((r) => r.data.outcome !== 'Running' && r.data.started >= week())
  const clean = runs.filter((r) => { const p = passes(r, l); return p.passed === p.total }).length
  return {
    line: l, projects: projectsUsing(props.board, l.key), runs: runs.length, clean,
    counts: [['To do', count('Open')], ['Working', count('Working')], ['To review', count('Review')], ['Done', count('Done')]] as const,
  }
}).sort((a, b) => a.line.data.name.localeCompare(b.line.data.name)))
</script>

<template>
  <div>
    <PageBar title="Lines"><span class="grow"></span><a class="ghost wide-only" href="#/lines/new"><Icon name="plus" :size="16" />New line</a></PageBar>
    <div class="inner">
    <p class="lede">A line is work you hand to agents again and again, done the same way each time. Lines are yours, so any
      project can use them. Agents read the line's context first, follow how it is done, and you check the result.</p>
    <div class="grid">
      <a v-for="c in cards" :key="c.line.key" class="card lcard" :href="`#/line/${encodeURIComponent(c.line.key)}`">
        <header>
          <span class="icon t-sky"><Icon name="lines" /></span>
          <span class="grow"><h2>{{ c.line.data.name }}</h2><small class="muted">{{ REVIEW[c.line.data.review] }} · version {{ c.line.data.revision ?? 1 }}</small></span>
          <span class="faces"><span v-for="a in c.line.data.agents ?? []" :key="a" class="face" :style="{ background: colour(a) }" :title="a"></span></span>
        </header>
        <p v-if="c.line.data.purpose" class="purpose">{{ c.line.data.purpose }}</p>
        <div class="counts">
          <span v-for="[label, n] in c.counts" :key="label" :class="{ hot: label === 'To review' && n }"><b>{{ n }}</b><small>{{ label }}</small></span>
        </div>
        <footer>
          <span class="muted">{{ c.runs ? `${c.clean} of ${c.runs} runs this week pass every check` : 'No runs this week' }}</span>
          <span class="grow"></span>
          <span v-for="p in c.projects" :key="p.key" class="badge" :class="`t-${tone(p.data.name)}`">{{ p.data.name }}</span>
          <span v-if="!c.projects.length" class="muted">No project uses it yet</span>
        </footer>
      </a>
      <a class="card lcard start" href="#/lines/new">
        <span class="plus" aria-hidden="true">＋</span>
        <b>Start a line</b>
        <small class="muted">Name the work, say what agents read first, how it is done and how you check it.</small>
      </a>
      <a v-if="!cards.length" class="card lcard start example" href="#/lines/new?example">
        <span class="badge t-violet">Example</span>
        <b>Fix reported bugs</b>
        <small class="muted">An agent reproduces a reported bug, fixes it with a test, and opens a pull request for you to review.</small>
      </a>
    </div>
    </div>
  </div>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(380px, 1fr)); gap: 16px; }
.lcard { padding: 22px 24px; display: grid; gap: 18px; text-decoration: none; color: inherit; align-content: start; }
.lcard:hover { box-shadow: 0 6px 24px rgb(23 19 41 / 0.06); }
.lcard header { display: flex; gap: 14px; align-items: center; }
.lcard header small { font-size: 13.5px; }
.purpose { margin: 0; font-size: 15px; line-height: 1.55; color: var(--fg); opacity: 0.8; }
.counts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.counts span { background: var(--soft); border-radius: 12px; padding: 10px 12px; }
.counts span.hot { background: var(--violet-soft); color: var(--violet); }
.counts b { display: block; font-size: 20px; font-weight: 500; }
.counts small { font-size: 13.5px; color: var(--muted); }
.counts .hot small { color: inherit; }
.lcard footer { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 13.5px; border-top: 1px solid #efedf3; padding-top: 16px; }
.start { border-style: dashed; background: none; place-content: center; text-align: center; justify-items: center; min-height: 220px; gap: 8px; }
.start b { font-weight: 500; font-size: 15px; }
.start small { max-width: 280px; line-height: 1.5; }
.plus { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: var(--soft); font-size: 18px; }
@media (max-width: 760px) { .grid { grid-template-columns: 1fr; } .lcard { padding: 20px; } }
</style>
