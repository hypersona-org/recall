<script setup lang="ts">
// The first visit, a page of its own: what the person wants done, which agent does it, and the first thing it asks.
// The page moves on by itself when the agent takes the task and when it asks.
import { computed, nextTick, ref, watch } from 'vue'
import Icon from './Icon.vue'
import Question from './Question.vue'
import type { Held } from './answering'
import { firstAsk, HELPERS, sentence, stepNumber, STEPS, whoTook, type Step, type Visit } from './first'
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
const helper = computed(() => HELPERS.find((one) => one.name === props.visit.to) ?? HELPERS[0]!)
const ask = computed(() => firstAsk(props.visit.task, props.board.waiting.value))
/** The agent under its own name, at the start of a sentence. */
const agent = computed(() => {
  const who = ask.value?.data.from ?? (task.value && whoTook(task.value, props.board.rows.updates.value)) ?? 'Your agent'
  return who[0]!.toUpperCase() + who.slice(1)
})
const title = computed(() => ({ task: 'What would you like off your plate?', agent: 'Who should do it?', taken: `${agent.value} has your task.`, question: `${agent.value} is on it, and has a question.`, result: `${agent.value} is done.` })[props.step])
const words = computed(() => sentence(task.value?.data.name ?? ''))
const thing = computed(() => (helper.value.name === 'Another' ? 'your agent' : helper.value.name))

const copied = ref('')
async function copy(text: string, what: string) {
  copied.value = await navigator.clipboard.writeText(text).then(() => what, () => 'failed')
  if (copied.value !== 'failed') setTimeout(() => { copied.value = '' }, 2500)
}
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
        <div class="picks" role="group" aria-label="Who should do it?"><button v-for="h in HELPERS" :key="h.name" type="button" :aria-pressed="helper.name === h.name" @click="$emit('keep', { ...visit, to: h.name })">{{ h.name }}</button></div>
        <ol class="card do">
          <li>
            <i aria-hidden="true">1</i>
            <div>
              <h2>Add Hypersona to {{ thing }}</h2>
              <p class="muted">{{ helper.how }}</p>
              <p v-if="helper.setting" class="setting"><code>{{ helper.setting }}</code></p>
              <div class="buttons">
                <a class="primary" :href="helper.href" target="_blank" rel="noopener">{{ helper.button }}<Icon name="out" :size="16" /></a>
                <button v-if="helper.setting" class="ghost" type="button" @click="copy(helper.setting, 'setting')"><Icon :name="copied === 'setting' ? 'check' : 'copy'" :size="16" />{{ copied === 'setting' ? 'Copied' : helper.name === 'Cursor' ? 'Copy the lines' : 'Copy the address' }}</button>
              </div>
            </div>
          </li>
          <li>
            <i aria-hidden="true">2</i>
            <div>
              <h2>Say this to {{ thing }}</h2>
              <p class="setting">{{ words }}</p>
              <div class="buttons"><button class="ghost" type="button" @click="copy(words, 'words')"><Icon :name="copied === 'words' ? 'check' : 'copy'" :size="16" />{{ copied === 'words' ? 'Copied' : 'Copy' }}</button></div>
              <p v-if="copied === 'failed'" class="muted" role="status">Your browser does not let Recall copy. Select the text instead.</p>
            </div>
          </li>
          <li class="waits"><span class="pulse" aria-hidden="true"></span><div><h2>Waiting for {{ thing }} to take the task</h2><p class="muted">This page moves on by itself.</p></div></li>
        </ol>
      </template>

      <template v-else-if="step === 'taken'">
        <p class="muted lead">You hear from it here when it has a question or a result. You can leave this page open, or look at your board meanwhile.</p>
        <div class="card do"><div class="waits"><span class="pulse" aria-hidden="true"></span><div><h2>{{ task?.data.name }}</h2><p class="muted">Being worked on</p></div></div></div>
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
h2 { font: 600 15px/24px var(--sans); letter-spacing: 0; overflow-wrap: anywhere; }
p { margin: 0; }
.lead { margin: 12px 0 28px; }
.put { display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 10px 10px 10px 20px; border: 1.5px solid var(--primary); border-radius: 14px; background: var(--card); box-shadow: 0 20px 50px -24px rgb(42 30 97 / 0.4); }
.put:focus-within { box-shadow: 0 0 0 3px rgb(42 30 97 / 0.16), 0 20px 50px -24px rgb(42 30 97 / 0.4); }
.put textarea { flex: 1; min-width: 0; max-height: 40vh; field-sizing: content; padding: 0; border: 0; background: none; font-size: 18px; line-height: 26px; resize: none; outline: 0; }
.put textarea::placeholder { color: var(--muted); opacity: 1; }
.ideas { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }

.picks { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 24px 0 16px; }
.picks button { height: 56px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); font-weight: 600; cursor: pointer; }
.picks button:hover { background: var(--wash); }
.picks [aria-pressed=true] { border-color: var(--primary); box-shadow: 0 0 0 1px var(--primary); background: var(--card); }
.do { margin: 0; padding: 0; list-style: none; border-radius: 16px; }
.do > * { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 0 14px; padding: 20px 22px; }
.do > * + * { border-top: 1px solid var(--line); }
.do i { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; background: var(--tint); color: var(--primary); font: 600 13.5px/1 var(--sans); }
.setting { margin-top: 12px; padding: 14px 16px; border-radius: 10px; background: var(--wash); overflow-wrap: anywhere; user-select: text; }
code { font: 13.5px/20px var(--mono); }
.buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
/* A name that is too long for a small phone goes on a second line. */
.buttons > * { max-width: 100%; height: auto; min-height: 40px; padding-block: 8px; line-height: 20px; white-space: normal; }
.buttons svg { flex: none; }
.buttons + p { margin-top: 8px; }
.primary { text-decoration: none; }
.waits { align-items: center; }
.pulse { width: 10px; height: 10px; margin-left: 9px; border-radius: 50%; background: var(--violet); box-shadow: 0 0 0 5px rgb(100 64 214 / 0.18); }
.on { margin-top: 24px; }
.lead + .on { margin-top: 0; }
.asks { padding: 28px; border-radius: 16px; }

@media (prefers-reduced-motion: no-preference) {
  .pulse { animation: breathe 2.4s ease-in-out infinite; }
  @keyframes breathe { 50% { box-shadow: 0 0 0 9px rgb(100 64 214 / 0.08); } }
}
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
  .picks { grid-template-columns: 1fr 1fr; }
  .do > * { padding: 18px 16px; }
  .asks { padding: 18px; }
}
@media (max-width: 360px) { .do > * { gap: 0 10px; padding-inline: 12px; } }
</style>
