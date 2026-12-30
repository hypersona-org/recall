<script setup lang="ts">
// The first visit, a page of its own: what the person wants done, which agent does it, and the first thing it asks.
// The page moves on by itself when the agent takes the task and when it asks.
import { computed, nextTick, ref, watch } from 'vue'
import Connect from './Connect.vue'
import Icon from './Icon.vue'
import Question from './Question.vue'
import Waits from './Waits.vue'
import type { Held } from './answering'
import { firstAsk, sentence, stepNumber, STEPS, whoTook, type Step, type Visit } from './first'
import mark from './mark.svg'
import type { Board } from './store'

const props = defineProps<{ board: Board, step: Step, visit: Visit }>()
const emit = defineEmits<{ keep: [Visit], over: [to: string], task: [string] }>()

const name = defineModel<string>('typed', { required: true })
const field = ref<HTMLTextAreaElement>()
const IDEAS = ['Plan a weekend in Ghent', 'Tidy my reading list', 'Draft a reply to my landlord']
const pick = (idea: string) => { name.value = idea; field.value?.focus() }
function add() {
  if (!name.value.trim()) { field.value?.focus(); return }
  emit('keep', { task: props.board.addTask({ name: name.value.trim().replace(/\s+/g, ' '), status: 'Open', from: 'you', dateCreated: new Date().toISOString() }) })
}

/** Enter puts it on the board. A name has no lines, and Enter can also pick a word in some languages. */
const enter = (event: KeyboardEvent) => { if (!event.isComposing) { event.preventDefault(); add() } }

const task = computed(() => props.board.rows.tasks.value.find(({ key }) => key === props.visit.task))
const ask = computed(() => firstAsk(props.visit.task, props.board.waiting.value))
/** The agent under its own name, at the start of a sentence. */
const agent = computed(() => {
  const who = ask.value?.data.from ?? (task.value && whoTook(task.value, props.board.rows.updates.value)) ?? 'Your agent'
  return who[0]!.toUpperCase() + who.slice(1)
})
const title = computed(() => ({ task: 'What would you like off your plate?', agent: 'Who should do it?', taken: `${agent.value} has your task.`, question: `${agent.value} is on it, and has a question.`, result: `${agent.value} is done.` })[props.step])
const words = computed(() => sentence(task.value?.data.name ?? ''))

function give(answer: Held) {
  props.board.answering.give(answer)
  emit('over', '#/today')
}

const heading = ref<HTMLElement>()
/** The next step is a new page to someone who listens to it. */
watch(() => props.step, async () => { await nextTick(); scrollTo(0, 0); heading.value?.focus({ preventScroll: true }) })
</script>

<template>
  <div class="first">
    <div class="glow" aria-hidden="true"></div>
    <header>
      <span class="brand"><img :src="mark" alt="" width="32" height="32" />Recall</span>
      <ol class="steps" aria-label="Your first visit">
        <li v-for="(s, i) in STEPS" :key="s" :aria-current="i === stepNumber(step) ? 'step' : undefined">
          <i aria-hidden="true"><Icon v-if="i < stepNumber(step)" name="check" :size="13" /><template v-else>{{ i + 1 }}</template></i><span class="long">{{ s }}</span><span class="short" aria-hidden="true">Step {{ i + 1 }} of {{ STEPS.length }}</span>
        </li>
      </ol>
      <button v-if="step !== 'taken'" class="leave wide" type="button" @click="$emit('over', '#/today')">Look around first</button>
    </header>

    <main>
      <h1 ref="heading" tabindex="-1">{{ title }}</h1>

      <template v-if="step === 'task'">
        <p class="muted lead">One small thing is enough. An agent can take it in a minute.</p>
        <form class="put" @submit.prevent="add"><textarea ref="field" v-model="name" rows="1" aria-label="Your first task" placeholder="Compare three quotes for new windows" enterkeyhint="done" @keydown.enter="enter"></textarea><button class="primary" type="submit">Put it on my board</button></form>
        <div class="ideas"><button v-for="i in IDEAS" :key="i" class="ghost" type="button" @click="pick(i)">{{ i }}</button></div>
      </template>

      <template v-else-if="step === 'agent'">
        <Connect :to="visit.to" :words="words" waits="to take the task" @pick="$emit('keep', { ...visit, to: $event })" />
      </template>

      <template v-else-if="step === 'taken'">
        <p class="muted lead">You hear from it here when it has a question or a result. You can leave this page open, or look at your board meanwhile.</p>
        <Waits class="card" :title="task?.data.name" note="Being worked on" />
        <button class="primary on" type="button" @click="$emit('over', '#/tasks')">Go to my board</button>
      </template>

      <template v-else-if="step === 'question' && ask">
        <p class="muted lead">This is how it goes from now on. Agents ask here, and only you answer.</p>
        <Question :key="ask.key" class="card asks" :board="board" :ask="ask" keys second @give="give" @task="$emit('task', $event)" />
      </template>

      <template v-else>
        <p class="muted lead">This is how it goes from now on. A result waits until you approve it or send it back.</p>
        <button class="primary on" type="button" @click="$emit('over', `#/review/${encodeURIComponent(visit.task!)}`)">See the result</button>
      </template>

      <button v-if="step !== 'taken'" class="leave narrow" type="button" @click="$emit('over', '#/today')">Look around first</button>
    </main>
  </div>
</template>

<style scoped>
.first { position: relative; min-height: 100dvh; line-height: 24px; }
.glow { height: min(100%, 760px); }
header { position: relative; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 16px; height: 72px; padding: 0 40px; }
.brand { display: flex; align-items: center; gap: 10px; font-weight: 600; font-size: 18px; letter-spacing: -0.012em; }
.leave { border: 0; padding: 8px 0; background: none; font-weight: 600; color: var(--muted); cursor: pointer; }
.leave:hover { color: var(--fg); }
.wide { justify-self: end; }
.narrow { display: none; }
.steps { display: flex; align-items: center; margin: 0; padding: 0; list-style: none; color: var(--muted); }
.steps li { display: flex; gap: 8px; align-items: center; white-space: nowrap; }
.steps li + li::before { content: ''; width: 32px; margin: 0 2px 0 10px; border-top: 1.5px solid #dcd6ea; }
.steps i { width: 22px; height: 22px; display: grid; place-items: center; border: 1.5px solid #c9c2dc; border-radius: 50%; font: 600 13.5px/1 var(--sans); }
.steps [aria-current] { color: var(--fg); font-weight: 600; }
.steps [aria-current] i { border-color: var(--primary); background: var(--primary); color: #fff; }
.short { display: none; }

main { position: relative; max-width: 760px; margin: 0 auto; padding: 72px 0 64px; }
h1 { font: 400 64px/68px var(--serif); letter-spacing: -0.015em; outline: 0; overflow-wrap: anywhere; }
p { margin: 0; }
.lead { margin: 12px 0 28px; }
.put { display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 10px 10px 10px 20px; border: 1.5px solid var(--primary); border-radius: 14px; background: var(--card); box-shadow: 0 20px 50px -24px rgb(42 30 97 / 0.4); }
.put:focus-within { box-shadow: 0 0 0 3px rgb(42 30 97 / 0.16), 0 20px 50px -24px rgb(42 30 97 / 0.4); }
.put textarea { flex: 1; min-width: 0; max-height: 40vh; field-sizing: content; padding: 0; border: 0; background: none; font-size: 18px; line-height: 26px; resize: none; outline: 0; }
.put textarea::placeholder { color: var(--muted); opacity: 1; }
.ideas { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }

.waits { border-radius: 16px; }
.on { margin-top: 24px; }
.lead + .on { margin-top: 0; }
.asks { padding: 28px; border-radius: 16px; }

@media (max-width: 1500px) { main { padding-top: 44px; } h1 { font-size: 52px; line-height: 56px; } }
@media (max-width: 1000px) { .steps li + li::before { width: 16px; } header { padding: 0 24px; } main { padding-inline: 24px; } }
@media (max-width: 760px) {
  header { display: flex; justify-content: space-between; height: calc(env(safe-area-inset-top) + 72px); padding: env(safe-area-inset-top) 16px 0; }
  .steps li:not([aria-current]), .long, .wide { display: none; }
  .steps li::before { display: none; }
  .short { display: inline; }
  .narrow { display: block; margin: 20px auto 0; }
  main { padding: 36px 16px calc(env(safe-area-inset-bottom) + 40px); }
  h1 { font-size: 44px; line-height: 46px; }
  .put { display: block; padding: 12px; }
  .put textarea { display: block; width: 100%; padding: 4px; }
  .put .primary { width: 100%; margin-top: 10px; }
  .asks { padding: 18px; }
}
</style>
