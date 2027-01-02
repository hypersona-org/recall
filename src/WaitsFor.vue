<script setup lang="ts">
// What a task waits for, in one list: questions to the person, other tasks, a release or anything else in words, and a
// first day. The person adds to it and takes things off it here; the board shows the first of it under the card.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, nextTick, ref } from 'vue'
import Icon from './Icon.vue'
import { useDay } from './day'
import { byPriority, taskNumber } from './find'
import { dayIn } from './foryou'
import { STANDS, standOf } from './lanes'
import { splitQuestion } from './questions'
import { asksOf, type Ask, type Board, type Task } from './store'
import { wholeDay } from './text'
import { dayWords, weekdayWords } from './weeks'

const props = defineProps<{ board: Board, task: Row<Task> }>()
const emit = defineEmits<{ open: [string], answer: [string] }>()
const change = (patch: Partial<Task>) => props.board.tasks.update(props.task.key, { ...patch, dateModified: new Date().toISOString() })
const without = (all: string[] | undefined, one: string) => { const rest = (all ?? []).filter((key) => key !== one); return rest.length ? rest : undefined }

const numbered = ({ data }: Row<Ask>) => (data.number === undefined ? 'Your answer' : `Your answer to question ${data.number}`)
const waiting = computed(() => asksOf(props.task, props.board.waiting.value))
/** Questions the task names that have their answer. */
const answered = computed(() => props.board.rows.asks.value.filter(({ key }) => props.task.data.waitsForAnswers?.includes(key) && !waiting.value.some((ask) => ask.key === key)))
const others = computed(() => (props.task.data.blockedBy ?? []).flatMap((key) => props.board.rows.tasks.value.filter((task) => task.key === key)))
const over = ({ data }: Row<Task>) => data.status === 'Done' || data.status === 'Dropped'
const today = useDay()
const day = computed(() => props.task.data.notBefore?.slice(0, 10))
const nameOf = (task: Row<Task>) => [taskNumber(task.data.number, props.board.prefix.value), task.data.name].filter(Boolean).join(' ')

const adding = ref(false)
const words = ref('')
const field = ref<HTMLInputElement>()
const add = ref<HTMLButtonElement>()
async function start() { adding.value = true; await nextTick(); field.value?.focus() }
async function stop() { adding.value = false; words.value = ''; await nextTick(); add.value?.focus() }
const wanted = computed(() => words.value.trim().toLowerCase())
/** The task that is typed as its number, `HYP-12` or `12`, also when it is done already. */
const exact = computed(() => props.board.rows.tasks.value.find(({ data }) => data.number !== undefined && data.status !== 'Dropped' && [String(data.number), taskNumber(data.number, props.board.prefix.value).toLowerCase()].includes(wanted.value)))
/** The open questions and tasks that fit what is typed, a few of each. */
const found = computed(() => {
  const fits = (text: string) => wanted.value.split(/\s+/).every((part) => text.toLowerCase().includes(part))
  const { key: own, data } = props.task
  const asks = props.board.waiting.value.filter((ask) => !waiting.value.includes(ask) && fits(`question ${ask.data.number ?? ''} ${ask.data.question}`)).slice(0, 3)
  const tasks = props.board.rows.tasks.value.filter((task) => task.key !== own && (task === exact.value || !over(task)) && !data.blockedBy?.includes(task.key) && fits(nameOf(task)))
    .sort((a, b) => Number(b === exact.value) - Number(a === exact.value) || byPriority(a, b)).slice(0, 4)
  return { asks, tasks }
})
function put(patch: Partial<Task>) { change(patch); void stop() }
const putWords = () => { const text = words.value.trim(); if (text) put({ waitsFor: [...new Set([...(props.task.data.waitsFor ?? []), text])] }) }
/** Enter takes the task that is typed as its number, and else the words as they are. A number never stays as words: nothing
 * would ever end them. */
function enter() {
  const task = exact.value
  if (!task) putWords()
  else if (task.key !== props.task.key) put({ blockedBy: [...new Set([...(props.task.data.blockedBy ?? []), task.key])] })
}
const setDay = (event: Event) => { const picked = wholeDay((event.target as HTMLInputElement).value); if (picked) put({ notBefore: picked }) }
</script>

<template>
  <section aria-label="Waits for">
    <h3>Waits for</h3>
    <ul class="list">
      <li v-for="a in waiting" :key="a.key">
        <button type="button" class="go" @click="emit('answer', a.key)"><Icon name="decide" class="you" /><span class="grow">{{ numbered(a) }}</span><small v-if="dayIn(a.data.neededBy)">{{ dayWords(a.data.neededBy!) }}</small></button>
      </li>
      <li v-for="a in answered" :key="a.key">
        <a class="go" :href="`#/you/${encodeURIComponent(a.key)}`"><Icon name="check" class="done" /><span class="grow">{{ numbered(a) }}</span><small>answered</small></a>
      </li>
      <li v-for="t in others" :key="t.key">
        <button type="button" class="go" @click="emit('open', t.key)">
          <Icon v-if="over(t)" name="check" class="done" /><i v-else class="dot" :style="{ background: STANDS.find((s) => s.stand === standOf(t.data))!.dot }"></i>
          <span class="grow">{{ nameOf(t) }}</span><small>{{ STANDS.find((s) => s.stand === standOf(t.data))!.label }}</small>
        </button>
        <button type="button" class="off" :aria-label="`Don't wait for ${nameOf(t)}`" @click="change({ blockedBy: without(task.data.blockedBy, t.key) })"><Icon name="close" :size="15" /></button>
      </li>
      <li v-for="w in task.data.waitsFor" :key="w">
        <span class="go"><Icon name="wait" /><span class="grow">{{ w }}</span></span>
        <button type="button" class="off" :aria-label="`Don't wait for ${w}`" @click="change({ waitsFor: without(task.data.waitsFor, w) })"><Icon name="close" :size="15" /></button>
      </li>
      <li v-if="day">
        <span class="go"><Icon :name="day > today ? 'today' : 'check'" :class="{ done: day <= today }" /><span class="grow">Not before {{ weekdayWords(day) }}</span></span>
        <button type="button" class="off" aria-label="Don't wait for a day" @click="change({ notBefore: undefined })"><Icon name="close" :size="15" /></button>
      </li>
      <li v-if="!adding"><button ref="add" type="button" class="go new" @click="start"><Icon name="plus" /><span class="grow">Add a question, task, release or date</span></button></li>
      <li v-else class="adding" @keydown.esc.stop.prevent="stop">
        <span class="line"><input ref="field" v-model="words" aria-label="What it waits for" placeholder="A task, a question or “release 2.1”" autocomplete="off" @keydown.enter.prevent="enter" /><button type="button" class="off" aria-label="Stop adding" @click="stop"><Icon name="close" :size="15" /></button></span>
        <button v-for="a in found.asks" :key="a.key" type="button" class="go" @click="put({ waitsForAnswers: [...(task.data.waitsForAnswers ?? []), a.key] })"><Icon name="decide" class="you" /><span class="grow cut">{{ a.data.number === undefined ? '' : `Question ${a.data.number}: ` }}{{ splitQuestion(a.data.question).title }}</span></button>
        <button v-for="t in found.tasks" :key="t.key" type="button" class="go" @click="put({ blockedBy: [...(task.data.blockedBy ?? []), t.key] })"><i class="dot" :style="{ background: STANDS.find((s) => s.stand === standOf(t.data))!.dot }"></i><span class="grow cut">{{ nameOf(t) }}</span></button>
        <button v-if="wanted" type="button" class="go" @click="putWords"><Icon name="wait" /><span class="grow">Wait for “{{ words.trim() }}”</span></button>
        <label class="go"><Icon name="today" /><span class="grow">Not before</span><input type="date" :min="today" max="2999-12-31" aria-label="Not before" @change="setDay" /></label>
      </li>
    </ul>
  </section>
</template>

<style scoped>
h3 { margin: 0 0 14px; font: 600 18px/26px var(--sans); letter-spacing: -0.012em; }
.list { list-style: none; margin: 0; padding: 0; border: 1px solid var(--line); border-radius: 12px; }
li { display: flex; align-items: center; font-size: 15px; line-height: 22px; }
li + li { border-top: 1px solid var(--line); }
.go { flex: 1; min-width: 0; display: flex; gap: 14px; align-items: center; box-sizing: border-box; min-height: 52px; padding: 10px 16px; border: 0; background: none; color: inherit; font: inherit; font-weight: 500; text-align: left; text-decoration: none; overflow-wrap: anywhere; }
button.go, a.go { cursor: pointer; }
li:first-child > .go { border-radius: 11px 11px 0 0; }
li:last-child > .go { border-radius: 0 0 11px 11px; }
button.go:hover, a.go:hover { background: var(--tint); }
.go > svg { flex: none; color: var(--muted); }
.go > .you { color: var(--amber); }
.go > .done { color: var(--green); }
.new { color: var(--muted); font-weight: 400; }
small { flex: none; color: var(--muted); font-size: 13.5px; font-weight: 400; }
.dot { width: 8px; height: 8px; margin: 0 5px; border-radius: 50%; flex: none; }
.off { flex: none; width: 36px; height: 36px; margin-right: 8px; display: grid; place-items: center; border: 0; border-radius: 10px; background: none; color: var(--muted); cursor: pointer; }
.off:hover { background: var(--tint); color: var(--fg); }
.adding { display: block; padding: 8px 0; }
.adding .line { display: flex; align-items: center; padding-left: 16px; }
.adding .go { width: 100%; min-height: 40px; padding: 8px 16px; font-weight: 400; }
.adding .line input { flex: 1; min-width: 0; height: 36px; border: 0; outline: 0; background: none; font: inherit; }
.adding label input { border: 1px solid var(--line); border-radius: 9px; background: none; padding: 4px 8px; font: inherit; font-size: 13.5px; }
@media (max-width: 760px) { .off { width: 44px; height: 44px; margin-right: 4px; } .adding .go { min-height: 48px; } }
</style>
