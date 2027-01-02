<script setup lang="ts">
// Everything that waits for the person: questions to answer, in the order and the groups the person picked, and results
// to review, each in a list with the open one beside it. After an answer the next one opens by itself. On a phone the
// list and the open one are two pages.
import { computed, nextTick, reactive, ref, watch } from 'vue'
import Acts, { type Act } from './Acts.vue'
import Choose, { type Part } from './Choose.vue'
import Icon from './Icon.vue'
import mark from './mark.svg'
import LinkRows from './LinkRows.vue'
import Priority from './Priority.vue'
import Question from './Question.vue'
import Result from './Result.vue'
import TaskFacts from './TaskFacts.vue'
import type { Held } from './answering'
import { drafts, joined } from './drafts'
import { taskNumber, whoHas } from './find'
import { KINDS, closedSince, holdsInWords, pressing, questionItems, resultItems, shelvesOf, shortDay, type Group, type Item, type Order, type Shelf } from './foryou'
import type { AskAnswerKind } from './kinds/ask'
import { splitQuestion } from './questions'
import { sorterIn } from './sorting'
import { colour, column, isToday, keyNow, moment, sayTime, type Board } from './store'
import { yesterdayEvening } from './today'

const props = defineProps<{ board: Board, tab: 'you' | 'review', itemKey?: string }>()
const emit = defineEmits<{ task: [string] }>()
const rows = props.board.rows
const questions = computed(() => questionItems(props.board.waiting.value, rows.tasks.value))
const results = computed(() => resultItems(props.board.toReview.value, rows.tasks.value, rows.runs.value, rows.lines.value))
const TABS = computed(() => [{ id: 'you', name: 'Questions', count: questions.value.length }, { id: 'review', name: 'Reviews', count: results.value.length }])
const word = computed(() => (props.tab === 'you' ? 'question' : 'result'))
/** A task made on this device gets another key once it is stored. */
const wanted = computed(() => (props.tab === 'review' && props.itemKey ? keyNow(props.board, 'tasks', props.itemKey) : props.itemKey))
/** What is open on each tab stays open until the person answers it or picks another one, so nothing they type or press lands
 * on something they have not read: a new one can go before it in the list, and another device can answer this one. */
const shown = reactive<{ you?: string, review?: string }>({ [props.tab]: wanted.value })
const open = computed(() => (props.tab === 'review' && shown.review ? keyNow(props.board, 'tasks', shown.review) : shown[props.tab]))

// How the questions stand in the list. The kind of answer that is picked is only for now, the rest stays on this device.
const sorter = sorterIn(localStorage, props.board.storage)
const sorting = ref(sorter.read())
const aside = ref(sorter.aside())
const kind = ref<AskAnswerKind>()
const ORDER: { value: Order, name: string, note?: string }[] = [
  { value: 'needed', name: 'Needed first', note: 'The date, then what waits' }, { value: 'priority', name: 'Priority', note: 'Urgent first' },
  { value: 'waits', name: 'Most work waits', note: 'What frees the most tasks' }, { value: 'newest', name: 'Newest first' },
]
const GROUP: { value: Group, name: string }[] = [{ value: 'date', name: 'By date' }, { value: 'project', name: 'By project' }, { value: 'kind', name: 'By kind of answer' }]
const orders = computed((): Part[] => [{ id: 'order', name: 'Order', on: sorting.value.order, choices: ORDER }, { id: 'group', name: 'Group', on: sorting.value.group, choices: GROUP }])
const kinds = computed((): Part[] => [{ id: 'kind', on: kind.value ?? '', choices: [
  { name: 'Every kind', value: '', side: questions.value.length },
  ...Object.entries(KINDS).map(([value, { name }]) => ({ name, value, side: questions.value.filter((one) => one.answerKind === value).length })),
] }])
function sort(part: string, value: string) {
  sorting.value = { ...sorting.value, [part]: value }
  sorter.keep(sorting.value)
}
/** The groups the person opened or closed, by name. */
const turned = reactive(new Map<string, boolean>())
const shelves = computed((): (Shelf & { shut: boolean })[] => {
  if (props.tab === 'review') {
    const first = results.value.filter((i) => i.holds.length)
    const rest = results.value.filter((i) => !i.holds.length)
    return [{ name: first.length ? 'Other work waits for these' : '', items: first }, { name: first.length && rest.length ? 'The rest' : '', items: rest }].filter((g) => g.items.length).map((g) => ({ ...g, shut: false }))
  }
  // With the last question of a kind answered, the list is not empty but shows every kind again.
  const some = questions.value.filter((one) => one.answerKind === kind.value)
  return shelvesOf(kind.value && some.length ? some : questions.value, sorting.value, aside.value, { projects: rows.projects.value, tasks: rows.tasks.value })
    .map((shelf) => ({ ...shelf, shut: !!shelf.folded && !(turned.get(shelf.name) ?? shelf.items.some((one) => one.key === shown.you)) }))
})
const items = computed(() => shelves.value.flatMap((shelf) => shelf.items))
const at = computed(() => items.value.findIndex((i) => i.key === open.value))
const now = computed((): Item | undefined => items.value[at.value])
watch([() => props.tab, wanted], ([tab, key]) => { if (key || !now.value) shown[tab] = key ?? items.value[0]?.key })
watch(items, ([first]) => { shown[props.tab] ??= first?.key }, { immediate: true })
const ask = computed(() => (props.tab === 'you' ? props.board.waiting.value.find((a) => a.key === now.value?.key) : undefined))
/** A phone shows what the address names, and otherwise the list. */
const named = computed(() => !!props.itemKey)
/** When a question closed, in words. A time that has yet to come is a mistake, so it is left out. */
const closedAt = (iso: string) => (new Date(iso) > new Date() ? '' : ` ${sayTime(iso)}`)
/** What was open and does not wait any more: a question with the answer it got, or a result. */
const gone = computed((): { heading: string, title?: string, answer?: string, why?: string } | undefined => {
  if (now.value || !open.value || props.board.loaded.value === 'opening') return undefined
  if (props.tab === 'review') return { heading: 'This result does not wait any more', title: rows.tasks.value.find((t) => t.key === open.value)?.data.name }
  const answer = [...rows.answers.value.map(({ data }) => ({ key: data.ask, text: data.text })), ...props.board.answering.held.value].find((a) => a.key === open.value)?.text
  const asked = rows.asks.value.find((a) => a.key === open.value)
  if (answer === undefined && asked?.data.closed) return { heading: 'This question needs no answer any more', title: splitQuestion(asked.data.question).title, why: `Closed${closedAt(asked.data.closed)}${asked.data.closedBecause ? `: ${asked.data.closedBecause}` : ''}` }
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
/** What the person was writing on a question when it closed or got its answer elsewhere. */
const left = ref('')
watch(() => (gone.value && props.tab === 'you' ? open.value : undefined), (key) => { left.value = (key && drafts.get(key)?.trim()) ?? '' }, { immediate: true })
const leftTask = computed(() => rows.tasks.value.find(({ key }) => key === rows.asks.value.find((a) => a.key === open.value)?.data.task)?.key)
/** Opens the task of that question with those words as a comment. */
function commentLeft(about: string) {
  drafts.set(about, joined(left.value, drafts.get(about)))
  drafts.delete(open.value!)
  left.value = ''
  emit('task', about)
}
const link = (key?: string) => (key ? `#/${props.tab}/${encodeURIComponent(key)}` : `#/${props.tab}`)
const beside = (step: number) => items.value[at.value + step]?.key

const task = computed(() => rows.tasks.value.find((t) => t.key === now.value?.task))
const projectOf = (key?: string) => rows.projects.value.find((p) => p.key === rows.tasks.value.find((t) => t.key === key)?.data.project)?.data.name
const project = computed(() => projectOf(now.value?.task))
const number = (key: number | undefined) => taskNumber(key, props.board.prefix.value)
/** The questions that make sense once this one has its answer. */
const next = computed(() => questions.value.filter((one) => props.board.waiting.value.some((a) => a.key === one.key && a.data.after === ask.value?.key)))
/** What stands on its task and not in the question itself, such as a drawing or a pull request. */
const taskLinks = computed(() => {
  const { attachments = [], pullRequests = [] } = task.value?.data ?? {}
  return [...new Set([...attachments, ...pullRequests])].filter((href) => !ask.value?.data.attachments?.includes(href) && !ask.value?.data.question.includes(href)).map((href) => ({ href }))
})
const closesItself = (key: string) => !!props.board.waiting.value.find((a) => a.key === key)?.data.closesWith?.length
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
/** Sets the question aside until tomorrow, on this device, or takes it back. */
function later() {
  const { key } = now.value!
  const after = beside(1) ?? beside(-1)
  if (aside.value.has(key)) sorter.takeBack(key)
  else sorter.setAside(key)
  aside.value = sorter.aside()
  if (aside.value.has(key)) void show(after)
}
const acts = computed((): Act[] => [
  ...(beside(1) ? [{ id: 'next', name: `Next ${word.value}`, icon: 'next' as const }] : []), ...(beside(-1) ? [{ id: 'back', name: `Previous ${word.value}`, icon: 'back' as const }] : []),
  ...(ask.value ? [aside.value.has(ask.value.key) ? { id: 'later', name: 'Not later, but now', icon: 'moon' as const } : { id: 'later', name: 'Later', icon: 'moon' as const, note: 'Set aside until tomorrow' }] : []),
  ...(task.value ? [{ id: 'task', name: 'Open the task', icon: 'task' as const }] : []),
])
function act(id: string) {
  if (id === 'later') later()
  else if (id === 'task') emit('task', task.value!.key)
  else void show(beside(id === 'next' ? 1 : -1))
}
watch(() => now.value?.key, () => page.value?.querySelector('.main .scroll')?.scrollTo(0, 0))

const today = computed(() => rows.answers.value.filter((a) => isToday(a.data.dateCreated))
  .sort((a, b) => b.data.dateCreated.localeCompare(a.data.dateCreated))
  .flatMap((a) => { const asked = rows.asks.value.find((q) => q.key === a.data.ask); return asked ? [{ key: a.key, from: asked.data.from, at: a.data.dateCreated, title: splitQuestion(asked.data.question).title, said: `You: ${a.data.text}` }] : [] }))
/** The questions that needed no answer any more, with why, the last one first. */
const closed = computed(() => closedSince(rows.asks.value, new Set(rows.answers.value.map((a) => a.data.ask)), yesterdayEvening(new Date()))
  .map(({ key, data }) => ({ key, title: splitQuestion(data.question).title.replace(/[?.!]$/, ''), why: `${data.closedBecause ?? 'closed'}${closedAt(data.closed!)}` })))
const everyClosed = ref(false)
const reviewed = computed(() => rows.reviews.value.filter((r) => isToday(r.data.dateCreated))
  .sort((a, b) => b.data.dateCreated.localeCompare(a.data.dateCreated))
  .flatMap((r) => { const about = rows.tasks.value.find((t) => t.key === r.data.task); return about ? [{ key: r.key, from: rows.runs.value.find((one) => one.key === r.data.run)?.data.agent ?? 'An agent', at: r.data.dateCreated, title: about.data.name, said: r.data.verdict === 'Approved' ? 'You approved it' : 'You sent it back' }] : [] }))
const earlier = computed(() => (props.tab === 'you' ? today.value : reviewed.value))
const working = computed(() => rows.tasks.value.filter((t) => column(t, props.board.waiting.value) === 'Working').length)
/** What waits under the other tab, for when this one is empty. */
const other = computed(() => TABS.value.find((t) => t.id !== props.tab && t.count))
</script>

<template>
  <div ref="page" class="desk" :class="{ named, clear: !items.length, alone: !task || tab === 'you', asks: tab === 'you' }">
    <section class="list" :aria-label="tab === 'you' ? 'Questions' : 'Reviews'">
      <!-- A phone shows the list and the open one apart, and its top row has no heading of its own. -->
      <h1 v-if="items.length" class="sr-only on-phone">For you</h1>
      <header><h2>For you</h2></header>
      <nav class="segment" aria-label="What waits"><a v-for="t in TABS" :key="t.id" :href="`#/${t.id}`" :aria-current="tab === t.id ? 'page' : undefined">{{ t.name }} <span>{{ t.count || '' }}</span></a></nav>
      <div v-if="tab === 'you' && items.length" class="sorts">
        <Choose class="grow" label="Order and group" :now="ORDER.find((o) => o.value === sorting.order)!.name" icon="sort" :parts="orders" left @pick="sort" />
        <Choose label="Kind of answer" :now="kind ? KINDS[kind].name : 'Every kind'" :parts="kinds" :picked="!!kind" @pick="(_, value) => { kind = (value || undefined) as AskAnswerKind }" />
      </div>
      <div class="scroll">
        <template v-for="g in shelves" :key="g.name">
          <h3 v-if="g.name" :class="{ folds: g.folded }">
            <button v-if="g.folded" type="button" :aria-expanded="!g.shut" @click="turned.set(g.name, g.shut)"><Icon :name="g.shut ? 'next' : 'down'" :size="14" />{{ g.name }}</button><template v-else>{{ g.name }}</template>
            <span v-if="tab === 'you'">{{ g.items.length }}</span>
          </h3>
          <template v-if="!g.shut && tab === 'you'">
            <a v-for="i in g.items" :key="i.key" class="item question" :href="link(i.key)" :aria-current="now?.key === i.key ? 'true' : undefined">
              <Priority :priority="i.priority" />
              <span class="what">{{ i.title }}</span>
              <span v-if="i.neededBy" class="day" :class="{ hot: pressing(i.neededBy, new Date()) }">{{ shortDay(i.neededBy) }}</span><span v-else class="day old">{{ moment(i.at) }}</span>
              <span class="small of"><template v-if="i.answerKind"><Icon :name="KINDS[i.answerKind].icon" :size="14" :style="{ color: `var(--${KINDS[i.answerKind].tone})` }" />{{ KINDS[i.answerKind].name }}</template><template v-else>{{ i.from }}</template>{{ i.holds.length ? ` · ${holdsInWords(i.holds)}` : '' }}</span>
            </a>
          </template>
          <template v-else-if="!g.shut">
            <a v-for="i in g.items" :key="i.key" class="item" :href="link(i.key)" :aria-current="now?.key === i.key ? 'true' : undefined">
              <span class="face" :style="{ background: colour(i.from) }"></span>
              <span class="small from"><span class="cut">{{ i.from }}</span><span>{{ moment(i.at) }}</span></span>
              <span class="what">{{ i.title }}</span>
              <span v-if="under(i)" class="small">{{ under(i) }}</span>
            </a>
          </template>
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
        <section v-if="tab === 'you' && closed.length" class="closed" aria-label="Closed by itself">
          <h3><button type="button" :aria-expanded="everyClosed || closed.length === 1" @click="everyClosed = !everyClosed"><Icon name="check" :size="15" />Closed by itself</button><span>{{ closed.length }}</span></h3>
          <p v-for="c in everyClosed ? closed : closed.slice(0, 1)" :key="c.key" class="small"><a :href="link(c.key)">{{ c.title }}</a>, {{ c.why }}</p>
        </section>
      </div>
    </section>

    <section v-if="now" :aria-label="tab === 'you' ? 'Question' : 'Result'" class="main">
      <header>
        <p class="grow small"><span class="wide">{{ tab === 'you' ? 'Question' : 'Result' }}{{ now.number ? ` ${now.number}` : '' }} · </span>{{ now.from }}{{ project ? ` · ${project}` : '' }}<span class="narrow"> · {{ at + 1 }} of {{ items.length }}</span></p>
        <span class="small wide">{{ at + 1 }} of {{ items.length }}</span>
        <a class="step wide" :href="beside(-1) && link(beside(-1))" :aria-disabled="!beside(-1) || undefined" :aria-label="`Previous ${word}`"><Icon name="back" /></a>
        <a class="step wide" :href="beside(1) && link(beside(1))" :aria-disabled="!beside(1) || undefined" :aria-label="`Next ${word}`"><Icon name="next" /></a>
        <Acts label="More" :acts="acts" @act="act">{{ now.from }} {{ tab === 'you' ? 'asked' : 'handed it in' }} {{ sayTime(now.at) }}</Acts>
      </header>
      <div class="scroll">
        <Question v-if="ask" :key="ask.key" class="in" :board="board" :ask="ask" :holds="now.holds" keys history named later @give="give" @later="later" @task="$emit('task', $event)">
          <section v-if="now.holds.length" class="beside" aria-labelledby="holds">
            <h2 id="holds">What waits for this</h2>
            <ul class="line-rows"><li v-for="t in now.holds" :key="t.key"><button type="button" class="line-row" @click="$emit('task', t.key)">
              <Priority :priority="t.data.priority" /><span v-if="number(t.data.number)" class="small number">{{ number(t.data.number) }}</span><span class="name">{{ t.data.name }}</span>
              <span v-if="whoHas(t.data) && whoHas(t.data) !== 'you'" class="face" role="img" :aria-label="whoHas(t.data)" :style="{ background: colour(whoHas(t.data)!) }"></span>
            </button></li></ul>
          </section>
          <section v-if="taskLinks.length" class="beside" aria-labelledby="task-links">
            <h2 id="task-links">Links of the task</h2>
            <LinkRows class="links" :board="board" :links="taskLinks" @task="$emit('task', $event)" />
          </section>
          <section v-if="next.length" class="beside" aria-labelledby="after">
            <h2 id="after">After your answer</h2>
            <ul class="line-rows"><li v-for="n in next" :key="n.key"><a class="line-row" :href="link(n.key)">
              <Icon :name="n.answerKind ? KINDS[n.answerKind].icon : 'decide'" :style="{ color: `var(--${n.answerKind ? KINDS[n.answerKind].tone : 'violet'})` }" /><span class="name">{{ n.number ? `Question ${n.number}, ` : '' }}{{ n.title }}</span>
              <span v-if="n.neededBy" class="small">{{ shortDay(n.neededBy) }}</span>
            </a></li></ul>
            <p v-if="next.some((n) => closesItself(n.key))" class="small">{{ next.length === 1 ? 'That one closes' : 'Some of these close' }} by itself as soon as it is done.</p>
          </section>
        </Question>
        <Result v-else-if="task" :key="now.key" class="in" :board="board" :task="task" keys @give="give" @task="$emit('task', $event)">
          <section class="under"><TaskFacts :board="board" :task="task" :holds="now.holds" @open="$emit('task', $event)" /></section>
        </Result>
      </div>
    </section>
    <section v-else-if="gone" class="main" :aria-label="tab === 'you' ? 'Question' : 'Result'">
      <header class="wide"><span class="grow small">{{ tab === 'you' ? 'Question' : 'Result' }}</span></header>
      <div class="nothing" role="status">
        <h1>{{ gone.heading }}</h1>
        <p v-if="gone.title">{{ gone.title }}<template v-if="gone.answer !== undefined"><br />You: {{ gone.answer }}</template><template v-if="gone.why"><br />{{ gone.why }}</template></p>
        <template v-if="unsent">
          <p class="unsent">Your words were not sent to {{ unsent.to }}: “{{ unsent.typed.trim() }}”</p>
          <button v-if="gone.title" type="button" class="primary" @click="comment(unsent)">Write them as a comment</button>
        </template>
        <template v-if="left">
          <p class="unsent">Your words were not sent: “{{ left }}”</p>
          <button v-if="leftTask" type="button" class="primary" @click="commentLeft(leftTask)">Write them as a comment</button>
        </template>
        <a class="ghost" :href="link(items[0]?.key)" @click.prevent="show(items[0]?.key)">{{ items.length ? `Go to the next ${word}` : 'Back to For you' }}</a>
      </div>
    </section>
    <section v-else class="main nothing">
      <p v-if="board.loaded.value === 'opening'" role="status">Opening your board…</p>
      <div v-else>
        <img v-if="!other" :src="mark" alt="" width="112" height="112" />
        <h1>{{ other ? `No ${word}s wait for you` : 'Nothing waits for you' }}</h1>
        <p>{{ working ? `${working} task${working === 1 ? ' is' : 's are'} being worked on. ` : '' }}You hear from an agent here when it needs you.</p>
        <a v-if="other" class="ghost" :href="`#/${other.id}`">See {{ other.count }} {{ other.id === 'you' ? 'question' : 'result' }}{{ other.count === 1 ? '' : 's' }}</a>
        <a v-else class="ghost" href="#/agents">See who is working</a>
      </div>
    </section>

    <aside v-if="now && task && tab === 'review'" class="context" aria-label="The task">
      <header><h2 class="grow">The task</h2><button type="button" class="open" @click="$emit('task', task.key)">Open</button></header>
      <div class="scroll"><TaskFacts class="about" :board="board" :task="task" :holds="now.holds" @open="$emit('task', $event)" /></div>
    </aside>
  </div>
</template>

<style scoped>
.desk.alone { grid-template-columns: 392px minmax(0, 1fr); }
.desk.asks { grid-template-columns: 432px minmax(0, 1fr); }
.list .segment { flex: none; display: flex; margin: 14px 24px; }
.list .segment a { flex: 1; justify-content: center; }
.list .segment span { margin-left: 5px; font-weight: 400; }
.list .segment + .scroll, .sorts + .scroll { border-top: 1px solid var(--line); }
.list h3:first-child { padding-top: 14px; }
.sorts { flex: none; display: flex; gap: 8px; padding: 0 20px 12px; margin-top: -2px; }
.asks .list > header { background: var(--card); }
.asks .segment { margin: 14px 20px 12px; }
.asks .list h3 { display: flex; justify-content: space-between; gap: 12px; padding: 16px 20px 7px; border-bottom: 1px solid var(--line); }
.asks .list h3 + .item { border-top: 0; }
.list h3 button { display: inline-flex; gap: 6px; align-items: center; margin: -7px -8px; padding: 7px 8px; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
.asks .list .closed h3 { border-bottom: 0; color: var(--green); }
.closed h3 span { color: var(--muted); }
.closed p { margin: 0; padding: 0 20px 6px 42px; overflow-wrap: anywhere; }
.closed a { color: inherit; text-decoration: none; }
.closed a:hover { color: var(--fg); text-decoration: underline; text-underline-offset: 3px; }
.closed p:last-child { padding-bottom: 18px; }
.item.question { grid-template-columns: 18px minmax(0, 1fr) auto; gap: 2px 10px; padding: 13px 20px; }
.item.question > * { grid-column: auto; }
.item.question .priority { margin-top: 4px; }
.day { font-size: 13.5px; font-weight: 500; white-space: nowrap; }
.day.hot { color: var(--rose); }
.day.old { font-weight: 400; color: var(--muted); }
.item.question .of { grid-column: 2 / -1; display: flex; gap: 6px; align-items: center; }
.of svg { flex: none; }

.main > header > p { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.narrow { display: none; }
.beside { margin-top: 36px; }
.beside h2 { margin-bottom: 14px; }
.beside .number { flex: none; min-width: 56px; }
.beside .small { white-space: nowrap; }
.beside > .small { margin: 10px 0 0; white-space: normal; }
.beside .name { overflow-wrap: anywhere; }
.asks .in { max-width: 940px; }
.step { width: 36px; height: 36px; display: grid; place-items: center; border: 1px solid #d8d3e4; border-radius: 10px; }
.step:hover { background: var(--tint); }
.step[aria-disabled] { opacity: 0.35; pointer-events: none; }
.under { display: none; margin-top: 36px; }
.nothing .primary { margin-bottom: 12px; }
.nothing .unsent { max-width: 56ch; white-space: pre-line; color: var(--fg); }
.open { border: 0; background: none; padding: 8px; margin-right: -8px; font-weight: 600; color: var(--muted); cursor: pointer; }
.open:hover { color: var(--fg); }

@media (max-width: 1500px) {
  .desk.alone:not(.asks) { grid-template-columns: 320px minmax(0, 1fr); }
  .asks .main > header, .asks .in { padding-left: 40px; padding-right: 40px; }
  .under { display: block; }
  .list .segment { margin: 14px 20px; }
}
@media (max-width: 1180px) { .desk.asks { grid-template-columns: 340px minmax(0, 1fr); } .asks .main > header, .asks .in { padding-left: 24px; padding-right: 24px; } }
@media (max-width: 1000px) { .desk.alone, .desk.asks { grid-template-columns: 290px minmax(0, 1fr); } }
@media (max-width: 760px) {
  .list .segment { margin: 14px 16px 12px; }
  .sorts { padding: 0 16px 12px; }
  .asks .list h3 { background: var(--wash); padding: 16px 16px 7px; }
  .item.question { padding: 13px 16px; }
  .asks .list .closed { background: var(--wash); border-bottom: 1px solid var(--line); }
  .closed p { padding: 0 16px 6px 38px; }
  .desk:not(.named):not(.clear) .main { display: none; }
  .desk > .main > header { height: auto; padding: 8px 16px 0; border: 0; }
  .wide, .step.wide { display: none; }
  .narrow { display: inline; }
  .desk .in { padding: 8px 16px calc(env(safe-area-inset-bottom) + var(--answer, 160px) + 24px); }
  .in :deep(.box) { position: fixed; z-index: 11; left: 0; right: 0; bottom: 0; margin: 0; border-width: 1px 0 0; border-radius: 18px 18px 0 0; padding-bottom: env(safe-area-inset-bottom); max-height: 60dvh; overflow-y: auto; }
}
</style>
