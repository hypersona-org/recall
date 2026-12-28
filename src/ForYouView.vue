<script setup lang="ts">
// Everything that waits for the person's answer: the list, the open question and its task side by side. After an answer
// the next question opens by itself. On a phone the list and the question are two pages.
import { computed, nextTick, ref, watch } from 'vue'
import Icon from './Icon.vue'
import Question from './Question.vue'
import TaskFacts from './TaskFacts.vue'
import TaskSheet from './TaskSheet.vue'
import type { Held } from './answering'
import { inOrder, splitQuestion } from './questions'
import { colour, column, isToday, moment, type Board } from './store'

const props = defineProps<{ board: Board, askKey?: string }>()
const rows = props.board.rows
const items = computed(() => inOrder(props.board.waiting.value, rows.tasks.value))
/** The open question stays open until the person answers it or picks another one, so nothing they type or press lands on
 * a question they have not read: a new one can go before it in the list, and another device can answer this one. */
const shown = ref(props.askKey)
const at = computed(() => items.value.findIndex((i) => i.ask.key === shown.value))
const now = computed(() => items.value[at.value])
watch(() => props.askKey, (key) => { if (key || !now.value) shown.value = key ?? items.value[0]?.ask.key })
watch(items, ([first]) => { shown.value ??= first?.ask.key }, { immediate: true })
/** A phone shows the question that the address names, and otherwise the list. */
const named = computed(() => !!props.askKey)
/** The question that was open and does not wait any more, with the answer it got. */
const gone = computed(() => {
  if (now.value || !shown.value || props.board.loaded.value === 'opening') return undefined
  const answer = [...rows.answers.value.map((a) => a.data), ...props.board.answering.held.value].find((a) => a.ask === shown.value)?.text
  const ask = rows.asks.value.find((a) => a.key === shown.value)
  return { title: ask && title(ask.data.question), answer }
})
const groups = computed(() => {
  const first = items.value.filter((i) => i.holds.length)
  const rest = items.value.filter((i) => !i.holds.length)
  return [{ name: first.length ? 'Other work waits for these' : '', items: first }, { name: first.length && rest.length ? 'The rest' : '', items: rest }].filter((g) => g.items.length)
})
const link = (key?: string) => (key ? `#/you/${encodeURIComponent(key)}` : '#/you')
const beside = (step: number) => items.value[at.value + step]?.ask.key

const taskOf = (key?: string) => rows.tasks.value.find((t) => t.key === key)
const task = computed(() => taskOf(now.value?.ask.data.task))
const projectOf = (key?: string) => rows.projects.value.find((p) => p.key === taskOf(key)?.data.project)?.data.name
const under = (item: typeof items.value[number]) => [projectOf(item.ask.data.task), item.holds.length ? `${item.holds.length} task${item.holds.length === 1 ? ' waits' : 's wait'}` : ''].filter(Boolean).join(' · ')
const title = (question: string) => splitQuestion(question).title

const page = ref<HTMLElement>()
/** Opens another question in the place of this one, so the way back does not lead to one that is over. */
async function show(key?: string) {
  shown.value = key
  location.replace(link(key))
  await nextTick()
  page.value?.querySelector<HTMLElement>('.question h1')?.focus({ preventScroll: true })
}
function give(answer: Held) {
  const next = beside(1) ?? beside(-1)
  props.board.answering.give(answer)
  void show(next)
}
watch(() => now.value?.ask.key, () => page.value?.querySelector('.main .scroll')?.scrollTo(0, 0))

const today = computed(() => rows.answers.value.filter((a) => isToday(a.data.dateCreated))
  .sort((a, b) => b.data.dateCreated.localeCompare(a.data.dateCreated))
  .flatMap((a) => { const ask = rows.asks.value.find((q) => q.key === a.data.ask); return ask ? [{ key: a.key, ask, answer: a.data }] : [] }))
const working = computed(() => rows.tasks.value.filter((t) => column(t, props.board.waiting.value) === 'Working').length)
const results = computed(() => rows.tasks.value.filter((t) => t.data.status === 'Review').length)

const opened = ref<string>()
const openTask = computed(() => rows.tasks.value.find((t) => opened.value !== undefined && t.key === props.board.tasks.currentKey(opened.value)))
</script>

<template>
  <div ref="page" class="desk" :class="{ named, clear: !items.length, alone: !task }">
    <section class="list" aria-label="Questions">
      <!-- A phone shows the list and a question apart, and its top row has no heading of its own. -->
      <h1 v-if="items.length" class="sr-only on-phone">For you</h1>
      <header><h2>For you</h2><span v-if="items.length">{{ items.length }}</span></header>
      <div class="scroll">
        <template v-for="g in groups" :key="g.name">
          <h3 v-if="g.name">{{ g.name }}</h3>
          <a v-for="i in g.items" :key="i.ask.key" class="item" :href="link(i.ask.key)" :aria-current="now?.ask.key === i.ask.key ? 'true' : undefined">
            <span class="face" :style="{ background: colour(i.ask.data.from) }"></span>
            <span class="small from"><span class="cut">{{ i.ask.data.from }}</span><span>{{ moment(i.ask.data.dateCreated) }}</span></span>
            <span class="what">{{ title(i.ask.data.question) }}</span>
            <span v-if="under(i)" class="small">{{ under(i) }}</span>
          </a>
        </template>
        <template v-if="!items.length && today.length">
          <h3>Answered today</h3>
          <div v-for="a in today" :key="a.key" class="item">
            <span class="face" :style="{ background: colour(a.ask.data.from) }"></span>
            <span class="small from"><span class="cut">{{ a.ask.data.from }}</span><span>{{ moment(a.answer.dateCreated) }}</span></span>
            <span class="what">{{ title(a.ask.data.question) }}</span>
            <span class="small">You: {{ a.answer.text }}</span>
          </div>
        </template>
        <a v-if="results" class="results" href="#/today">{{ results }} result{{ results === 1 ? '' : 's' }} to review on Today<Icon name="next" :size="16" /></a>
      </div>
    </section>

    <section v-if="now" class="main" aria-label="Question">
      <header>
        <a class="step up" href="#/you" aria-label="All questions"><Icon name="back" /></a>
        <span class="grow small">Question {{ at + 1 }} of {{ items.length }}</span>
        <a class="step" :href="beside(-1) && link(beside(-1))" :aria-disabled="!beside(-1) || undefined" aria-label="Previous question"><Icon name="back" /></a>
        <a class="step" :href="beside(1) && link(beside(1))" :aria-disabled="!beside(1) || undefined" aria-label="Next question"><Icon name="next" /></a>
      </header>
      <div class="scroll">
        <Question :key="now.ask.key" class="in" :board="board" :ask="now.ask" keys history @give="give" @task="opened = $event">
          <section v-if="task" class="under"><TaskFacts :board="board" :task="task" :holds="now.holds" @open="opened = $event" /></section>
        </Question>
      </div>
    </section>
    <section v-else-if="gone" class="main" aria-label="Question">
      <header><a class="step up" href="#/you" aria-label="All questions"><Icon name="back" /></a><span class="grow small">Question</span></header>
      <div class="nothing" role="status">
        <h1>{{ gone.answer === undefined ? 'This question does not wait any more' : 'This question has its answer' }}</h1>
        <p v-if="gone.title">{{ gone.title }}<template v-if="gone.answer !== undefined"><br />You: {{ gone.answer }}</template></p>
        <a class="ghost" :href="link(items[0]?.ask.key)" @click.prevent="show(items[0]?.ask.key)">{{ items.length ? 'Go to the next question' : 'Back to For you' }}</a>
      </div>
    </section>
    <section v-else class="main nothing">
      <p v-if="board.loaded.value === 'opening'" role="status">Opening your board…</p>
      <div v-else>
        <h1>Nothing waits for you</h1>
        <p>{{ working ? `${working} task${working === 1 ? ' is' : 's are'} being worked on. ` : '' }}You hear from an agent here when it needs you.</p>
        <a class="ghost" href="#/agents">See who is working</a>
      </div>
    </section>

    <aside v-if="now && task" class="context" aria-label="The task">
      <header><h2 class="grow">The task</h2><button type="button" class="open" @click="opened = task.key">Open</button></header>
      <div class="scroll"><TaskFacts class="facts-in" :board="board" :task="task" :holds="now.holds" @open="opened = $event" /></div>
    </aside>
    <TaskSheet v-if="openTask" :key="openTask.key" :board="board" :task="openTask" @close="opened = undefined" @open="opened = $event" />
  </div>
</template>

<style scoped>
.on-phone { display: none; }
.desk { display: grid; grid-template-columns: 392px minmax(0, 1fr) 376px; height: 100dvh; overflow: hidden; background: var(--card); line-height: 24px; }
.desk.alone { grid-template-columns: 392px minmax(0, 1fr); }
.desk > section, .context { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
header { flex: none; display: flex; align-items: center; gap: 12px; height: 72px; padding: 0 24px; border-bottom: 1px solid var(--line); }
.scroll { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.small { font-size: 13.5px; line-height: 20px; color: var(--muted); }

.list { background: var(--wash); border-right: 1px solid var(--line); }
.list header span { color: var(--muted); }
h3 { margin: 0; padding: 18px 24px 8px; font-size: 13.5px; line-height: 20px; font-weight: 600; color: var(--muted); }
.item { position: relative; display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 0 12px; padding: 14px 24px; border-bottom: 1px solid var(--line); text-decoration: none; }
h3 + .item { border-top: 1px solid var(--line); }
.item > * { grid-column: 2; min-width: 0; overflow-wrap: anywhere; }
.item .face { grid-column: 1; grid-row: 1 / 4; width: 28px; height: 28px; }
.from { display: flex; gap: 8px; justify-content: space-between; white-space: nowrap; }
.what { font-weight: 500; }
a.item:hover { background: #fbfafd; }
.item[aria-current] { background: var(--card); }
.item[aria-current]::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: var(--primary); }
.results { display: flex; gap: 6px; align-items: center; justify-content: space-between; padding: 16px 24px; font-weight: 500; color: var(--primary); text-decoration: none; }

.main header { padding: 0 48px; }
.in { padding: 36px 48px 48px; max-width: 960px; }
.step { width: 36px; height: 36px; display: grid; place-items: center; border: 1px solid #d8d3e4; border-radius: 10px; }
.step:hover { background: var(--tint); }
.step[aria-disabled] { opacity: 0.35; pointer-events: none; }
.up { display: none; }
.under { display: none; margin-top: 36px; }
.nothing { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 24px; overflow-wrap: anywhere; }
.nothing h1 { font: 600 28px/36px var(--sans); letter-spacing: -0.022em; margin: 0; }
.nothing p { margin: 8px auto 24px; max-width: 44ch; color: var(--muted); }
.nothing .ghost { height: 40px; border-radius: 10px; padding: 0 16px; font-weight: 600; text-decoration: none; }

.context { border-left: 1px solid var(--line); }
.open { border: 0; background: none; padding: 8px; margin-right: -8px; font-weight: 600; color: var(--muted); cursor: pointer; }
.open:hover { color: var(--fg); }
.facts-in { padding: 24px; }

@media (max-width: 1500px) {
  .desk, .desk.alone { grid-template-columns: 320px minmax(0, 1fr); }
  .context { display: none; }
  .under { display: block; }
  header, .item, h3, .results { padding-left: 20px; padding-right: 20px; }
  .main header { padding: 0 32px; }
  .in { padding: 28px 32px 40px; }
}
@media (max-width: 1000px) { .desk, .desk.alone { grid-template-columns: 260px minmax(0, 1fr); } .main header, .in { padding-left: 24px; padding-right: 24px; } }
@media (max-width: 760px) {
  .on-phone { display: block; }
  .desk, .desk.alone { display: block; height: auto; overflow: visible; }
  .scroll { overflow: visible; }
  .list { background: none; border: 0; }
  .list header { display: none; }
  .named .list, .desk:not(.named):not(.clear) .main { display: none; }
  .main header { height: calc(env(safe-area-inset-top) + 60px); padding: env(safe-area-inset-top) 16px 0; }
  .main header .small { font-size: 18px; line-height: 26px; font-weight: 600; color: var(--fg); }
  .item { padding: 15px 16px; }
  .item[aria-current] { background: none; }
  .item[aria-current]::before { display: none; }
  h3 { padding: 16px 16px 8px; }
  .step { width: 44px; height: 44px; border-color: transparent; }
  .up { display: grid; margin-left: -12px; }
  .in { padding: 24px 16px calc(env(safe-area-inset-bottom) + var(--answer, 160px) + 24px); }
  .in :deep(.box) { position: fixed; z-index: 11; left: 0; right: 0; bottom: 0; margin: 0; border-width: 1px 0 0; border-radius: 18px 18px 0 0; padding-bottom: env(safe-area-inset-bottom); max-height: 60dvh; overflow-y: auto; }
  .nothing { padding: 48px 16px; }
}
</style>
