<script setup lang="ts">
// Lines: work the person hands out again and again. The list, and the open line as the path an agent follows: what it
// reads first, how it works, the checks and the review. Changing a line happens on its own page.
import { computed } from 'vue'
import Icon from './Icon.vue'
import LineWork from './LineWork.vue'
import LinkRows from './LinkRows.vue'
import Markdown from './Markdown.vue'
import type { Making } from './Compose.vue'
import { agentsInWords, openOn, REVIEWS } from './lines'
import type { Board } from './store'

const props = defineProps<{ board: Board, lineKey?: string }>()
defineEmits<{ make: [Making], task: [string] }>()
const lines = computed(() => [...props.board.rows.lines.value].sort((a, b) => a.data.name.localeCompare(b.data.name, 'en', { numeric: true }))
  .map((l) => ({ ...l, open: openOn(l.key, props.board.rows.tasks.value).length })))
const line = computed(() => (props.lineKey ? lines.value.find((l) => l.key === props.board.lines.currentKey(props.lineKey!)) : lines.value[0]))
const link = (key: string) => `#/line/${encodeURIComponent(key)}`
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })
const context = computed(() => (line.value?.data.context ?? []).map((href) => ({ href })))
</script>

<template>
  <div class="desk" :class="{ named: lineKey, clear: !lines.length, alone: !line }">
    <section class="list" aria-label="All lines">
      <h1 v-if="lines.length" class="sr-only on-phone">Lines</h1>
      <header><h2 class="grow">Lines</h2><a class="ghost" href="#/lines/new"><Icon name="plus" :size="16" />New</a></header>
      <div class="scroll">
        <p class="small intro">A line is work you hand out again and again. Agents follow it the same way each time.</p>
        <a v-for="l in lines" :key="l.key" class="item" :href="link(l.key)" :aria-current="line?.key === l.key ? 'true' : undefined">
          <span class="from"><b class="cut">{{ l.data.name }}</b><span class="small">{{ l.open ? `${l.open} open` : 'Nothing open' }}</span></span>
          <span class="small">{{ agentsInWords(l.data) }} · {{ REVIEWS[l.data.review].title }}</span>
        </a>
      </div>
    </section>

    <section v-if="line" class="main" aria-label="Line">
      <header>
        <span class="grow small">Version {{ line.data.revision ?? 1 }}<span v-if="line.data.dateModified" class="changed"> · changed {{ DAY.format(new Date(line.data.dateModified)) }}</span></span>
        <a class="ghost" :href="`${link(line.key)}?change`"><Icon name="pen" :size="16" />Change</a>
        <button class="primary" type="button" @click="$emit('make', { line: line.key })">Give it a task</button>
      </header>
      <div class="scroll">
        <div class="in">
          <h1>{{ line.data.name }}</h1>
          <p v-if="line.data.purpose" class="purpose">{{ line.data.purpose }}</p>
          <ol class="path">
            <li>
              <i class="tile"><Icon name="page" /></i>
              <h2>The agent reads this first</h2>
              <LinkRows :board="board" :links="context" @task="$emit('task', $event)">
                <div class="spec"><Icon name="page" :size="20" /><b class="grow">The spec of the project</b><span class="small">Always</span></div>
              </LinkRows>
            </li>
            <li>
              <i class="tile"><Icon name="steps" /></i>
              <h2>Then it works like this</h2>
              <Markdown v-if="line.data.instructions" class="steps" :text="line.data.instructions" />
              <p v-else class="muted">No steps yet. The agent decides how to work.</p>
            </li>
            <li>
              <i class="tile"><Icon name="check" /></i>
              <h2>A result must pass these checks</h2>
              <ul v-if="line.data.checks?.length" class="line-rows"><li v-for="c in line.data.checks" :key="c" class="line-row"><span class="mark t-slate"><Icon name="check" :size="14" /></span><span class="check">{{ c }}</span></li></ul>
              <p v-else class="muted">No checks yet.</p>
            </li>
            <li>
              <i class="tile"><Icon name="eye" /></i>
              <h2>{{ REVIEWS[line.data.review].title }}</h2>
              <p class="muted">{{ REVIEWS[line.data.review].text }}</p>
            </li>
          </ol>
          <section class="below" aria-label="How it goes"><h2>How it goes</h2><LineWork :board="board" :line="line" @task="$emit('task', $event)" /></section>
        </div>
      </div>
    </section>
    <section v-else class="main nothing">
      <p v-if="board.loaded.value === 'opening'" role="status">Opening your board…</p>
      <div v-else-if="lines.length"><h1>This line is not there any more</h1><p>It may be deleted in another place.</p><a class="ghost" href="#/lines">See your lines</a></div>
      <div v-else>
        <h1>Your first line</h1>
        <p>Do you ask an agent for the same kind of work every week? Write down once what it reads first, how it works and what you check.</p>
        <a class="ghost" href="#/lines/new?example">Start from an example</a> <a class="primary" href="#/lines/new">Start a line</a>
      </div>
    </section>

    <aside v-if="line" aria-label="How it goes">
      <header><h2>How it goes</h2></header>
      <div class="scroll"><LineWork class="about" :board="board" :line="line" @task="$emit('task', $event)" /></div>
    </aside>
  </div>
</template>

<style scoped>
.alone { grid-template-columns: 392px minmax(0, 1fr); }
.intro { margin: 0; padding: 16px 24px; border-bottom: 1px solid var(--line); }
.desk .item { grid-template-columns: minmax(0, 1fr); }
.desk .item > * { grid-column: 1; }
.purpose { margin: 8px 0 0; max-width: 68ch; }
.path { list-style: none; margin: 32px 0 0; padding: 0; }
.path > li { position: relative; padding: 0 0 30px 56px; }
/* From one step to the next. */
.path > li:not(:last-child)::before { content: ''; position: absolute; left: 17.5px; top: 42px; bottom: 6px; border-left: 1.5px solid #dcd5ee; }
.tile { position: absolute; left: 0; width: 36px; height: 36px; display: grid; place-items: center; border-radius: 10px; background: var(--tint); color: var(--primary); }
.path h2 { padding: 5px 0; margin-bottom: 8px; }
.path p { margin: 0; }
.spec { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 8px 16px; }
.spec svg { flex: none; color: var(--violet); }
.spec b { font-weight: 500; }
.path .line-row { min-height: 46px; }
.check { min-width: 0; padding: 10px 0; overflow-wrap: anywhere; }
.mark { flex: none; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; }
.steps :deep(ol) { list-style: none; padding: 0; margin: 0; counter-reset: step; }
.steps :deep(ol li) { counter-increment: step; position: relative; padding-left: 24px; margin: 0 0 6px; }
.steps :deep(ol li)::before { content: counter(step); position: absolute; left: 0; color: var(--muted); }
.below { display: none; margin-top: 24px; padding-top: 32px; border-top: 1px solid var(--line); }
.in h1 { overflow-wrap: anywhere; }
.below h2 { margin-bottom: 18px; }
.nothing .primary { text-decoration: none; }

@media (max-width: 1500px) { .alone { grid-template-columns: 320px minmax(0, 1fr); } .below { display: block; } .intro { padding: 16px 20px; } }
@media (max-width: 1000px) { .alone { grid-template-columns: 260px minmax(0, 1fr); } }
@media (max-width: 760px) {
  .desk:not(.named):not(.clear) .main { display: none; }
  .desk > .main > header { height: auto; padding: 14px 16px 0; border: 0; flex-wrap: wrap; }
  .changed { display: none; }
  .intro { padding: 16px; }
  .path > li { padding-left: 48px; }
}
@media (max-width: 340px) { .desk > .main > header > .small { flex-basis: 100%; } }
</style>
