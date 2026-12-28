<script setup lang="ts">
// Everything that waits for the person: questions to answer and results to review, each in a list with the open one and
// its task side by side. After an answer the next one opens by itself. On a phone the list and the open one are two pages.
import { computed, nextTick, reactive, ref, watch } from 'vue'
import Icon from './Icon.vue'
import Question from './Question.vue'
import Result from './Result.vue'
import TaskFacts from './TaskFacts.vue'
import type { Held } from './answering'
import { drafts, joined } from './drafts'
import { holdsInWords, questionItems, resultItems, type Item } from './foryou'
import { splitQuestion } from './questions'
import { colour, column, isToday, moment, type Board } from './store'

const props = defineProps<{ board: Board, tab: 'you' | 'review', itemKey?: string }>()
const emit = defineEmits<{ task: [string] }>()
const rows = props.board.rows
const questions = computed(() => questionItems(props.board.waiting.value, rows.tasks.value))
const results = computed(() => resultItems(props.board.toReview.value, rows.tasks.value, rows.runs.value, rows.lines.value))
const TABS = computed(() => [{ id: 'you', name: 'Questions', count: questions.value.length }, { id: 'review', name: 'Reviews', count: results.value.length }])
const word = computed(() => (props.tab === 'you' ? 'question' : 'result'))
const items = computed(() => (props.tab === 'you' ? questions.value : results.value))
/** A task made on this device gets another key once it is stored. */
const wanted = computed(() => (props.tab === 'review' && props.itemKey ? props.board.tasks.currentKey(props.itemKey) : props.itemKey))
/** What is open on each tab stays open until the person answers it or picks another one, so nothing they type or press lands
 * on something they have not read: a new one can go before it in the list, and another device can answer this one. */
const shown = reactive<{ you?: string, review?: string }>({ [props.tab]: wanted.value })
const open = computed(() => (props.tab === 'review' && shown.review ? props.board.tasks.currentKey(shown.review) : shown[props.tab]))
const at = computed(() => items.value.findIndex((i) => i.key === open.value))
const now = computed((): Item | undefined => items.value[at.value])
watch([() => props.tab, wanted], ([tab, key]) => { if (key || !now.value) shown[tab] = key ?? items.value[0]?.key })
watch(items, ([first]) => { shown[props.tab] ??= first?.key }, { immediate: true })
const ask = computed(() => (props.tab === 'you' ? props.board.waiting.value.find((a) => a.key === now.value?.key) : undefined))
/** A phone shows what the address names, and otherwise the list. */
const named = computed(() => !!props.itemKey)
/** What was open and does not wait any more: a question with the answer it got, or a result. */
const gone = computed(() => {
  if (now.value || !open.value || props.board.loaded.value === 'opening') return undefined
  if (props.tab === 'review') return { heading: 'This result does not wait any more', title: rows.tasks.value.find((t) => t.key === open.value)?.data.name }
  const answer = [...rows.answers.value.map(({ data }) => ({ key: data.ask, text: data.text })), ...props.board.answering.held.value].find((a) => a.key === open.value)?.text
  const asked = rows.asks.value.find((a) => a.key === open.value)
  return { heading: answer === undefined ? 'This question does not wait any more' : 'This question has its answer', title: asked && splitQuestion(asked.data.question).title, answer }
})
/** What the person wrote with a review that could not be sent any more. */
const unsent = computed(() => (gone.value && props.tab === 'review' ? props.board.answering.unsent.value.find((one) => props.board.tasks.currentKey(one.key) === open.value) : undefined))
watch(unsent, (one) => { if (one) props.board.answering.see(one) }, { immediate: true })
/** Opens the task with those words as a comment, for the person to send. */
function comment({ key, typed }: Held) {
  const about = props.board.tasks.currentKey(key)
  drafts.set(about, joined(typed, drafts.get(about)))
  props.board.answering.forget(unsent.value!)
  emit('task', about)
}
const groups = computed(() => {
  const first = items.value.filter((i) => i.holds.length)
  const rest = items.value.filter((i) => !i.holds.length)
  return [{ name: first.length ? 'Other work waits for these' : '', items: first }, { name: first.length && rest.length ? 'The rest' : '', items: rest }].filter((g) => g.items.length)
})
const link = (key?: string) => (key ? `#/${props.tab}/${encodeURIComponent(key)}` : `#/${props.tab}`)
const beside = (step: number) => items.value[at.value + step]?.key

const task = computed(() => rows.tasks.value.find((t) => t.key === now.value?.task))
const projectOf = (key?: string) => rows.projects.value.find((p) => p.key === rows.tasks.value.find((t) => t.key === key)?.data.project)?.data.name
const under = (item: Item) => [projectOf(item.task), item.checks, holdsInWords(item.holds)].filter(Boolean).join(' · ')

const page = ref<HTMLElement>()
/** Opens another question in the place of this one, so the way back does not lead to one that is over. */
async function show(key?: string) {
  shown[props.tab] = key
  location.replace(link(key))
  await nextTick()
  page.value?.querySelector<HTMLElement>('.main h1')?.focus({ preventScroll: true })
}
function give(answer: Held) {
  const next = beside(1) ?? beside(-1)
  props.board.answering.give(answer)
  void show(next)
}
watch(() => now.value?.key, () => page.value?.querySelector('.main .scroll')?.scrollTo(0, 0))

const today = computed(() => rows.answers.value.filter((a) => isToday(a.data.dateCreated))
  .sort((a, b) => b.data.dateCreated.localeCompare(a.data.dateCreated))
  .flatMap((a) => { const asked = rows.asks.value.find((q) => q.key === a.data.ask); return asked ? [{ key: a.key, from: asked.data.from, at: a.data.dateCreated, title: splitQuestion(asked.data.question).title, said: `You: ${a.data.text}` }] : [] }))
const reviewed = computed(() => rows.reviews.value.filter((r) => isToday(r.data.dateCreated))
  .sort((a, b) => b.data.dateCreated.localeCompare(a.data.dateCreated))
  .flatMap((r) => { const about = rows.tasks.value.find((t) => t.key === r.data.task); return about ? [{ key: r.key, from: rows.runs.value.find((one) => one.key === r.data.run)?.data.agent ?? 'An agent', at: r.data.dateCreated, title: about.data.name, said: r.data.verdict === 'Approved' ? 'You approved it' : 'You sent it back' }] : [] }))
const earlier = computed(() => (props.tab === 'you' ? today.value : reviewed.value))
const working = computed(() => rows.tasks.value.filter((t) => column(t, props.board.waiting.value) === 'Working').length)
/** What waits under the other tab, for when this one is empty. */
const other = computed(() => TABS.value.find((t) => t.id !== props.tab && t.count))
</script>

<template>
  <div ref="page" class="desk" :class="{ named, clear: !items.length, alone: !task }">
    <section class="list" :aria-label="tab === 'you' ? 'Questions' : 'Reviews'">
      <!-- A phone shows the list and the open one apart, and its top row has no heading of its own. -->
      <h1 v-if="items.length" class="sr-only on-phone">For you</h1>
      <header><h2>For you</h2></header>
      <nav class="segment" aria-label="What waits"><a v-for="t in TABS" :key="t.id" :href="`#/${t.id}`" :aria-current="tab === t.id ? 'page' : undefined">{{ t.name }} <span>{{ t.count || '' }}</span></a></nav>
      <div class="scroll">
        <template v-for="g in groups" :key="g.name">
          <h3 v-if="g.name">{{ g.name }}</h3>
          <a v-for="i in g.items" :key="i.key" class="item" :href="link(i.key)" :aria-current="now?.key === i.key ? 'true' : undefined">
            <span class="face" :style="{ background: colour(i.from) }"></span>
            <span class="small from"><span class="cut">{{ i.from }}</span><span>{{ moment(i.at) }}</span></span>
            <span class="what">{{ i.title }}</span>
            <span v-if="under(i)" class="small">{{ under(i) }}</span>
          </a>
        </template>
        <template v-if="!items.length && earlier.length">
          <h3>{{ tab === 'you' ? 'Answered today' : 'Reviewed today' }}</h3>
          <div v-for="a in earlier" :key="a.key" class="item">
            <span class="face" :style="{ background: colour(a.from) }"></span>
            <span class="small from"><span class="cut">{{ a.from }}</span><span>{{ moment(a.at) }}</span></span>
            <span class="what">{{ a.title }}</span>
            <span class="small">{{ a.said }}</span>
          </div>
        </template>
      </div>
    </section>

    <section v-if="now" :aria-label="tab === 'you' ? 'Question' : 'Result'" class="main">
      <header>
        <a class="step up" :href="link()" :aria-label="`All ${word}s`"><Icon name="back" /></a>
        <span class="grow small">{{ tab === 'you' ? 'Question' : 'Result' }} {{ at + 1 }} of {{ items.length }}</span>
        <a class="step" :href="beside(-1) && link(beside(-1))" :aria-disabled="!beside(-1) || undefined" :aria-label="`Previous ${word}`"><Icon name="back" /></a>
        <a class="step" :href="beside(1) && link(beside(1))" :aria-disabled="!beside(1) || undefined" :aria-label="`Next ${word}`"><Icon name="next" /></a>
      </header>
      <div class="scroll">
        <Question v-if="ask" :key="ask.key" class="in" :board="board" :ask="ask" keys history @give="give" @task="$emit('task', $event)">
          <section v-if="task" class="under"><TaskFacts :board="board" :task="task" :holds="now.holds" @open="$emit('task', $event)" /></section>
        </Question>
        <Result v-else-if="task" :key="now.key" class="in" :board="board" :task="task" keys @give="give" @task="$emit('task', $event)">
          <section class="under"><TaskFacts :board="board" :task="task" :holds="now.holds" review @open="$emit('task', $event)" /></section>
        </Result>
      </div>
    </section>
    <section v-else-if="gone" class="main" :aria-label="tab === 'you' ? 'Question' : 'Result'">
      <header><a class="step up" :href="link()" :aria-label="`All ${word}s`"><Icon name="back" /></a><span class="grow small">{{ tab === 'you' ? 'Question' : 'Result' }}</span></header>
      <div class="nothing" role="status">
        <h1>{{ gone.heading }}</h1>
        <p v-if="gone.title">{{ gone.title }}<template v-if="gone.answer !== undefined"><br />You: {{ gone.answer }}</template></p>
        <template v-if="unsent">
          <p class="unsent">Your words were not sent to {{ unsent.to }}: “{{ unsent.typed.trim() }}”</p>
          <button v-if="gone.title" type="button" class="primary" @click="comment(unsent)">Write them as a comment</button>
        </template>
        <a class="ghost" :href="link(items[0]?.key)" @click.prevent="show(items[0]?.key)">{{ items.length ? `Go to the next ${word}` : 'Back to For you' }}</a>
      </div>
    </section>
    <section v-else class="main nothing">
      <p v-if="board.loaded.value === 'opening'" role="status">Opening your board…</p>
      <div v-else>
        <h1>{{ other ? `No ${word}s wait for you` : 'Nothing waits for you' }}</h1>
        <p>{{ working ? `${working} task${working === 1 ? ' is' : 's are'} being worked on. ` : '' }}You hear from an agent here when it needs you.</p>
        <a v-if="other" class="ghost" :href="`#/${other.id}`">See {{ other.count }} {{ other.id === 'you' ? 'question' : 'result' }}{{ other.count === 1 ? '' : 's' }}</a>
        <a v-else class="ghost" href="#/agents">See who is working</a>
      </div>
    </section>

    <aside v-if="now && task" class="context" aria-label="The task">
      <header><h2 class="grow">The task</h2><button type="button" class="open" @click="$emit('task', task.key)">Open</button></header>
      <div class="scroll"><TaskFacts class="facts-in" :board="board" :task="task" :holds="now.holds" :review="tab === 'review'" @open="$emit('task', $event)" /></div>
    </aside>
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
.list .segment { flex: none; display: flex; margin: 14px 24px; }
.list .segment a { flex: 1; justify-content: center; }
.list .segment span { margin-left: 5px; font-weight: 400; }
.list .segment + .scroll { border-top: 1px solid var(--line); }
h3:first-child { padding-top: 14px; }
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

.main header { padding: 0 48px; }
.in { padding: 36px 48px 48px; max-width: 960px; }
.step { width: 36px; height: 36px; display: grid; place-items: center; border: 1px solid #d8d3e4; border-radius: 10px; }
.step:hover { background: var(--tint); }
.step[aria-disabled] { opacity: 0.35; pointer-events: none; }
.up { display: none; }
.under { display: none; margin-top: 36px; }
.nothing { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: safe center; overflow-y: auto; text-align: center; padding: 24px; overflow-wrap: anywhere; }
.nothing > * { flex: none; max-width: 100%; }
.nothing h1 { margin: 0; }
.nothing p { margin: 8px auto 24px; max-width: 44ch; color: var(--muted); }
.nothing .primary { margin-bottom: 12px; }
.nothing .unsent { max-width: 56ch; white-space: pre-line; color: var(--fg); }
.nothing .ghost { height: 40px; border-radius: 10px; padding: 0 16px; font-weight: 600; text-decoration: none; }

.context { border-left: 1px solid var(--line); }
.open { border: 0; background: none; padding: 8px; margin-right: -8px; font-weight: 600; color: var(--muted); cursor: pointer; }
.open:hover { color: var(--fg); }
.facts-in { padding: 24px; }

@media (max-width: 1500px) {
  .desk, .desk.alone { grid-template-columns: 320px minmax(0, 1fr); }
  .context { display: none; }
  .under { display: block; }
  header, .item, h3 { padding-left: 20px; padding-right: 20px; }
  .list .segment { margin: 14px 20px; }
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
  .list .segment { margin: 14px 16px; }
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
