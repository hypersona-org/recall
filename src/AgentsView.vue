<script setup lang="ts">
// The agents of the board, by what they are doing now, and the page of one: what it has in hand, what waits for the
// person, its numbers and what it did. Under + stands how to add one.
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import AgentWork from './AgentWork.vue'
import Connect from './Connect.vue'
import Icon from './Icon.vue'
import RowList, { type Item } from './RowList.vue'
import type { Making } from './Compose.vue'
import { AGENT_GROUPS, agentInWords, agentsOf, deedsOf, lastWritten, numbersOf, whoCame } from './agents'
import { ADD_AGENT, SENTENCE } from './first'
import { runsOn } from './foryou'
import { taskNumber, type Kept } from './find'
import { splitQuestion } from './questions'
import { ago, CLIENT_ID, colour, moment, snapshot, type Board, type Task } from './store'
import { appName } from './writers'

const props = defineProps<{ board: Board, agent?: string }>()
defineEmits<{ make: [Making], task: [string] }>()
const rows = computed(() => snapshot(props.board))
const agents = computed(() => agentsOf(rows.value, props.board.waiting.value, props.board.toReview.value))
const groups = computed(() => AGENT_GROUPS.map((name) => ({ name, agents: agents.value.filter((a) => a.group === name) })).filter((g) => g.agents.length))
/** Without a name in the address, the first one of the list. */
const now = computed(() => (props.agent === undefined ? groups.value[0]?.agents[0] : agents.value.find((a) => a.name === props.agent)))
const link = (name: string) => `#/agents/${encodeURIComponent(name)}`

/** How often the steps look whether the board was read. */
const LOOK_MS = 250
const adding = computed(() => props.agent === '+')
const to = ref<string>()
const came = computed(() => whoCame(rows.value))
/** Who had come before the steps opened. The first one after that is the new agent, and the page goes on to it. A device
 * opens with the board as it last had it, so this waits until what agents did since is read too. */
const before = shallowRef<Set<string>>()
watch(adding, (open, _, stop) => {
  before.value = undefined
  if (!open) return
  const look = () => { if (props.board.caughtUp()) { before.value = came.value; clearInterval(timer) } }
  const timer = setInterval(look, LOOK_MS)
  stop(() => clearInterval(timer))
  look()
}, { immediate: true })
watch(came, (names) => {
  const agent = before.value && [...names].find((name) => !before.value!.has(name))
  if (agent) location.replace(link(agent))
})

const row = (task: Kept<Task>, side?: string, href?: string): Item => ({ key: task.key, name: task.data.name, number: taskNumber(task.data.number, props.board.prefix.value), task: { priority: task.data.priority }, side, href })
const working = computed(() => (now.value?.working ?? []).map((task) => {
  const run = runsOn(task.key, rows.value.runs).at(-1)
  return row(task, run?.data.outcome === 'Running' ? `since ${moment(run.data.started)}` : undefined)
}))
const waits = computed((): Item[] => [
  ...(now.value?.questions ?? []).map((q): Item => ({ key: q.key, name: splitQuestion(q.data.question).title, icon: 'chat', side: 'your answer', href: `#/you/${encodeURIComponent(q.key)}` })),
  ...(now.value?.results ?? []).map((task) => row(task, 'to review', `#/review/${encodeURIComponent(task.key)}`)),
])
const numbers = computed(() => {
  if (!now.value) return []
  const n = numbersOf(now.value.name, rows.value, new Date())
  return [
    [String(n.finished), `task${n.finished === 1 ? '' : 's'} finished this month`], [n.reviewed ? `${n.approved} of ${n.reviewed}` : 'None', n.reviewed ? 'approved the first time' : 'reviewed yet'],
    [String(n.questions), `question${n.questions === 1 ? '' : 's'} to you`], [String(n.memories), `memor${n.memories === 1 ? 'y' : 'ies'} saved`],
  ]
})
const FEW = 5
const every = ref(false)
watch(() => now.value?.name, () => { every.value = false })
const deeds = computed(() => (now.value ? deedsOf(now.value.name, rows.value) : []))

/** The app an agent comes in through, as Hypersona keeps it for the last thing the agent wrote. */
const through = reactive(new Map<string, string | undefined>())
watch(() => now.value?.name, async (name) => {
  const resource = name && !through.has(name) ? lastWritten(name, rows.value) : undefined
  if (!name || !resource) return
  // Without a connection it stays unsaid, and is asked again the next time.
  const app = await props.board.writers(resource).then(({ created }) => created?.app, () => undefined)
  if (app && app !== CLIENT_ID) through.set(name, appName(app))
}, { immediate: true })
</script>

<template>
  <div class="desk" :class="{ named: agent !== undefined, clear: !agents.length, alone: !now }">
    <section class="list" aria-label="All agents">
      <h1 v-if="agents.length" class="sr-only on-phone">Agents</h1>
      <header><h2 class="grow">Agents</h2><a class="ghost" :href="ADD_AGENT" :aria-current="adding ? 'page' : undefined"><Icon name="plus" :size="16" />Add</a></header>
      <div class="scroll">
        <template v-for="g in groups" :key="g.name">
          <h3>{{ g.name }}</h3>
          <a v-for="a in g.agents" :key="a.name" class="item" :href="link(a.name)" :aria-current="now?.name === a.name ? 'true' : undefined">
            <span class="face" :style="{ background: colour(a.name) }"></span>
            <span class="from"><b class="cut">{{ a.name }}</b><span class="small">{{ ago(a.last) }}</span></span>
            <span class="small cut" :class="{ hot: a.group === 'Waiting on you' }">{{ agentInWords(a) }}</span>
          </a>
        </template>
        <a v-if="agents.length" class="add on-phone" :href="ADD_AGENT">How to connect another agent</a>
      </div>
    </section>

    <section v-if="adding" class="main adding" aria-label="New agent">
      <header><span class="grow small">New agent</span></header>
      <div class="scroll">
        <div class="in new">
          <h1>Which agent shall we add?</h1>
          <p class="muted">It gets the board through Hypersona, and stands in this list from the first thing it does.</p>
          <Connect :to="to" :words="SENTENCE" waits="to come on your board" @pick="to = $event" />
        </div>
      </div>
    </section>
    <section v-else-if="now" class="main" aria-label="Agent">
      <header>
        <span class="grow small">{{ now.group }}<template v-if="now.last"> · last seen {{ ago(now.last) }}</template></span>
        <button class="ghost" type="button" @click="$emit('make', { for: now.name })">Give it a task</button>
      </header>
      <div class="scroll">
        <div class="in">
          <div class="head">
            <span class="face big" :style="{ background: colour(now.name) }"></span>
            <div><h1>{{ now.name }}</h1><p v-if="through.get(now.name)" class="small">Comes in through {{ through.get(now.name) }}</p></div>
          </div>
          <dl class="numbers"><div v-for="[n, what] in numbers" :key="what"><dt class="small">{{ what }}</dt><dd>{{ n }}</dd></div></dl>
          <section v-if="working.length"><h2>Working on</h2><RowList :items="working" @open="$emit('task', $event)" /></section>
          <section v-if="waits.length"><h2>Waits for you</h2><RowList :items="waits" /></section>
          <section v-if="deeds.length">
            <h2>What it did</h2>
            <ol class="deeds">
              <li v-for="d in every ? deeds : deeds.slice(0, FEW)" :key="d.key">
                <span class="face" :style="{ background: colour(now.name) }"></span>
                <div>
                  <p class="small">{{ moment(d.at) }}</p>
                  <p class="deed">{{ d.before }}<button v-if="d.task" type="button" @click="$emit('task', d.task)">{{ d.name }}</button><b v-else-if="d.name">{{ d.name }}</b>{{ d.after }}</p>
                </div>
              </li>
            </ol>
            <button v-if="!every && deeds.length > FEW" class="all" type="button" @click="every = true">Show all {{ deeds.length }}</button>
          </section>
          <section class="below" aria-label="What it works with"><AgentWork :board="board" :name="now.name" :through="through.get(now.name)" /></section>
        </div>
      </div>
    </section>
    <section v-else class="main nothing">
      <p v-if="board.loaded.value === 'opening'" role="status">Opening your board…</p>
      <div v-else-if="agents.length"><h1>No agent has this name</h1><p>{{ agent }} left nothing on your board.</p><a class="ghost" href="#/agents">See your agents</a></div>
      <div v-else>
        <h1>No agents yet</h1>
        <p>Connect Claude, ChatGPT, Cursor or another agent to Hypersona, and ask it to claim a task on Recall. It stands here from the first thing it does.</p>
        <a class="ghost" :href="ADD_AGENT">How to connect one</a>
      </div>
    </section>

    <aside v-if="now" aria-label="What it works with">
      <header><h2>What it works with</h2></header>
      <div class="scroll"><AgentWork class="about" :board="board" :name="now.name" :through="through.get(now.name)" /></div>
    </aside>
  </div>
</template>

<style scoped>
.alone { grid-template-columns: 392px minmax(0, 1fr); }
.hot { color: var(--amber); }
.new { max-width: 760px; }
.new > p { margin: 6px 0 0; }
.head { display: flex; gap: 18px; align-items: center; overflow-wrap: anywhere; }
.head p { margin: 0; }
.face.big { width: 48px; height: 48px; }
.face.big::before, .face.big::after { width: 5px; height: 9px; }
.numbers { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 28px 0 0; border: 1px solid var(--line); border-radius: 12px; }
.numbers div { display: flex; flex-direction: column-reverse; justify-content: flex-end; padding: 16px 20px; }
.numbers div + div { border-left: 1px solid var(--line); }
.numbers dd { margin: 0; font: 600 18px/26px var(--sans); }
.in > section { margin-top: 36px; }
.in > section > h2 { margin-bottom: 14px; }
.deeds { list-style: none; margin: 0; padding: 0; display: grid; gap: 20px; }
.deeds li { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 0 12px; position: relative; }
.deeds li:not(:last-child)::after { content: ''; position: absolute; left: 13.5px; top: 34px; bottom: -14px; border-left: 1px solid var(--line); }
.deeds .face { width: 28px; height: 28px; }
.deeds p { margin: 0; overflow-wrap: anywhere; }
.deed { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
.deed button { display: inline; border: 0; padding: 0; background: none; color: inherit; font: inherit; font-weight: 600; text-align: left; cursor: pointer; }
.deed button:hover { text-decoration: underline; text-underline-offset: 3px; }
.all { margin-top: 16px; border: 0; padding: 8px 0; background: none; font-weight: 600; color: var(--primary); cursor: pointer; }
.in > .below { display: none; padding-top: 32px; border-top: 1px solid var(--line); }

@media (max-width: 1500px) { .alone { grid-template-columns: 320px minmax(0, 1fr); } .in > .below { display: block; } }
@media (max-width: 1000px) { .alone { grid-template-columns: 260px minmax(0, 1fr); } }
@media (max-width: 760px) {
  .desk:not(.named):not(.clear) .main { display: none; }
  .desk > .main > header { height: auto; padding: 14px 16px 0; border: 0; }
  .desk > .adding > header { display: none; }
  .numbers { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .numbers div { padding: 14px 16px; }
  .numbers div:nth-child(3) { border-left: 0; }
  .numbers div:nth-child(n + 3) { border-top: 1px solid var(--line); }
  .add { padding: 18px 16px; font-weight: 600; color: var(--primary); }
}
</style>
