<script setup lang="ts">
// The day at a glance: what waits for the person, first what holds up other work, the day by the hour, and what the
// agents did since yesterday evening and are doing now.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, onUnmounted, ref } from 'vue'
import type { Making } from './Compose.vue'
import FirstSteps from './FirstSteps.vue'
import Icon from './Icon.vue'
import { everyItem, holdsInWords, questionItems, resultItems, waitingInWords, type Item } from './foryou'
import { HOUR, allDay, canTick, didSince, dueAllDay, plannedToday, planner, yesterdayEvening } from './today'
import { ago, clock, colour, column, moment, type Board, type Task } from './store'

const props = defineProps<{ board: Board }>()
defineEmits<{ make: [Making], task: [string], start: [] }>()
const { rows } = props.board
const now = ref(new Date())
const minute = setInterval(() => { now.value = new Date() }, 60000)
onUnmounted(() => clearInterval(minute))
const title = computed(() => `${now.value.toLocaleDateString('en-GB', { weekday: 'long' })}, ${now.value.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`)

const items = computed(() => everyItem(
  questionItems(props.board.waiting.value, rows.tasks.value), resultItems(props.board.toReview.value, rows.tasks.value, rows.runs.value, rows.lines.value)))
/** What fits beside the day; the rest stands under For you. */
const FIRST = 9
const link = (item: Item) => `#/${item.kind === 'question' ? 'you' : 'review'}/${encodeURIComponent(item.key)}`
const under = (item: Item) => [item.from, item.kind === 'result' ? 'a result to review' : '', holdsInWords(item.holds)].filter(Boolean).join(' · ')

const planned = computed(() => plannedToday(rows.events.value, rows.tasks.value, now.value))
const day = computed(() => planner(planned.value, now.value))
const due = computed(() => dueAllDay(rows.tasks.value, now.value))
const whole = computed(() => allDay(rows.events.value, now.value))
const mine = (task: Row<Task>) => canTick(task.data, props.board.waiting.value.some((ask) => ask.data.task === task.key))
/** Why a task that is due has no box to tick. */
function state(task: Row<Task>) {
  const who = task.data.claimedBy
  switch (column(task, props.board.waiting.value)) {
    case 'Waiting on you': return 'Waits for your answer'
    case 'Review': return 'Waits for your review'
    case 'Done': return `Done by ${who}`
    case 'Working': return `${who} works on it`
    default: return `For ${who}`
  }
}
/** An hour's name makes place for the time it is now. */
const covered = (hour: number) => Math.abs((hour - day.value.hours[0]!) * HOUR + 10 - day.value.now) < 21
const toggle = ({ key, data }: Row<Task>) => props.board.tasks.update(key, { status: data.status !== 'Done' ? 'Done' : data.claimedBy ? 'Claimed' : 'Open', dateModified: new Date().toISOString() })

const SHOWN = 6
const did = computed(() => didSince(yesterdayEvening(now.value), { updates: rows.updates.value, tasks: rows.tasks.value, runs: rows.runs.value, memories: rows.memories.value }).slice(0, SHOWN))
const working = computed(() => rows.tasks.value
  .filter((t) => column(t, props.board.waiting.value) === 'Working' && t.data.claimedBy && t.data.claimedBy !== 'you')
  .sort((a, b) => (b.data.dateModified ?? b.data.dateCreated).localeCompare(a.data.dateModified ?? a.data.dateCreated)).slice(0, SHOWN))

/** Nothing on the board: a new person's first steps, or nothing to say yet while the board is still being read. */
const bare = computed(() => props.board.loaded.value !== 'some' && Object.values(rows).every((kind) => !kind.value.length))
const lede = computed(() => {
  if (!bare.value) return waitingInWords(items.value)
  return props.board.loaded.value === 'all' ? 'Your board is empty. Here is where to start.' : 'Opening your board…'
})
</script>

<template>
  <div>
    <div class="glow" aria-hidden="true"></div>
    <div class="inner today">
      <h1>{{ title }}</h1>
      <p class="lede">{{ lede }}</p>
      <FirstSteps v-if="bare && board.loaded.value === 'all'" @make="$emit('make', $event)" @start="$emit('start')" />
      <div v-else-if="!bare" class="columns">
        <section class="card waits" aria-labelledby="waits">
          <header><h2 id="waits">Waiting on you</h2><a v-if="items.length" class="all" :href="items.some((i) => i.kind === 'question') ? '#/you' : '#/review'">See all {{ items.length }}</a></header>
          <a v-for="i in items.slice(0, FIRST)" :key="i.key" class="line" :href="link(i)">
            <span class="face" :style="{ background: colour(i.from) }"></span>
            <span class="grow"><span class="name">{{ i.title }}</span><small>{{ under(i) }}</small></span>
            <span class="ghost" aria-hidden="true">{{ i.kind === 'question' ? 'Answer' : 'Review' }}</span><Icon class="next" name="next" :size="18" />
          </a>
          <p v-if="!items.length" class="none">You hear from an agent here when it needs you.</p>
        </section>

        <section class="card day" aria-labelledby="day">
          <header><h2 id="day">Your day</h2></header>
          <p v-for="e in whole" :key="e.key" class="due whole"><span class="grow">{{ e.data.summary }}</span><small>{{ e.data.location ? `All day · ${e.data.location}` : 'All day' }}</small></p>
          <template v-for="t in due" :key="t.key">
            <label v-if="mine(t)" class="due">
              <input type="checkbox" :checked="t.data.status === 'Done'" @change="toggle(t)" />
              <span class="grow" :class="{ done: t.data.status === 'Done' }">{{ t.data.name }}</span><small>Due today</small>
            </label>
            <button v-else type="button" class="due" @click="$emit('task', t.key)">
              <span class="face" :style="{ background: colour(t.data.claimedBy ?? t.data.from) }"></span>
              <span class="grow"><span :class="{ done: t.data.status === 'Done' }">{{ t.data.name }}</span> <small>{{ state(t) }}</small></span>
            </button>
          </template>
          <div v-if="planned.length" class="plan" :style="{ height: `${day.height}px` }">
            <div v-for="h in day.hours" :key="h" class="hour" :style="{ top: `${(h - day.hours[0]!) * HOUR}px` }"><span v-if="!covered(h)">{{ h }}:00</span></div>
            <div class="boxes">
              <component :is="b.item.kind === 'task' ? 'button' : 'div'" v-for="b in day.placed" :key="b.item.key" class="box" :class="b.item.kind" :type="b.item.kind === 'task' ? 'button' : undefined"
                :style="{ top: `${b.top}px`, height: `${b.height}px`, left: `calc(${(b.lane / b.lanes) * 100}% + ${b.lane ? 4 : 0}px)`, width: `calc(${100 / b.lanes}% - ${b.lane ? 4 : 0}px)` }"
                @click="b.item.kind === 'task' && $emit('task', b.item.key)"><span class="cut">{{ b.item.title }}</span><small class="cut">{{ b.item.line }}</small></component>
            </div>
            <div class="now" :style="{ top: `${day.now}px` }"><b>{{ clock(now.toISOString()) }}</b></div>
          </div>
          <div v-else-if="!due.length && !whole.length" class="free">
            <p><b>A free day</b><br />Events and tasks with a time today show here.</p>
            <button class="ghost" type="button" @click="$emit('make', 'task')">Add a task</button>
          </div>
        </section>

        <section class="card agents" aria-labelledby="did">
          <h2 id="did">Since yesterday evening</h2>
          <ol v-if="did.length">
            <li v-for="d in did" :key="d.key">
              <span class="face" :style="{ background: colour(d.who) }"></span>
              <div><p><small><b>{{ d.who }}</b> · {{ moment(d.at, now) }}</small></p>
                <button v-if="d.task" type="button" class="said" @click="$emit('task', d.task)">{{ d.text }}</button><p v-else class="said">{{ d.text }}</p></div>
            </li>
          </ol>
          <p v-else class="none">Your agents did nothing new.</p>
          <template v-if="working.length">
            <h2>Working now</h2>
            <button v-for="t in working" :key="t.key" type="button" class="line" @click="$emit('task', t.key)">
              <span class="face" :style="{ background: colour(t.data.claimedBy!) }"></span>
              <span class="grow"><span class="name">{{ t.data.name }}</span><small>{{ t.data.claimedBy }} · {{ ago(t.data.dateModified ?? t.data.dateCreated) }}</small></span>
            </button>
          </template>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.today { position: relative; padding-top: 44px; }
h1 { font: 400 64px/68px var(--serif); letter-spacing: -0.015em; margin-bottom: 8px; }
.columns { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr) minmax(0, 1fr); gap: 20px; margin-top: 32px; }
.columns > section { padding: 22px 24px 24px; min-width: 0; }
header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
small { font-size: 13.5px; line-height: 20px; color: var(--muted); }
.all { padding: 2px 10px; font-weight: 500; color: var(--muted); text-decoration: none; }
.all:hover { color: var(--fg); }
.none { margin: 0; color: var(--muted); }

.line { position: relative; width: 100%; display: flex; gap: 14px; align-items: flex-start; padding: 15px 0; border: 0; border-top: 1px solid var(--line); background: none; color: inherit; font: inherit; line-height: 24px; text-align: left; text-decoration: none; cursor: pointer; }
.line .face, li .face { flex: none; width: 28px; height: 28px; }
.line .grow { min-width: 0; }
.name { display: block; font-weight: 500; overflow-wrap: anywhere; }
.line small { display: block; }
.line:hover .name { color: var(--primary); }
.line .ghost { flex: none; pointer-events: none; }
.line:hover .ghost { background: var(--wash); }
.next { display: none; flex: none; margin-top: 3px; }

.due { display: flex; gap: 12px; align-items: center; min-height: 44px; border-top: 1px solid var(--line); }
button.due { width: 100%; padding: 8px 0; border-width: 1px 0 0; background: none; color: inherit; font: inherit; line-height: 24px; text-align: left; cursor: pointer; }
button.due:hover .grow { color: var(--primary); }
.whole { margin: 0; }
.whole .grow { font-weight: 500; }
.due .face { flex: none; width: 18px; height: 18px; }
.due > small { max-width: 50%; text-align: right; overflow-wrap: anywhere; }
button.due small { display: block; }
.due + .plan { margin-top: 12px; }
.due input { flex: none; width: 18px; height: 18px; margin: 0; accent-color: var(--primary); }
.due .grow { min-width: 0; overflow-wrap: anywhere; }
.done { color: var(--muted); text-decoration: line-through; }
.plan { position: relative; }
.hour { position: absolute; left: 0; right: 0; border-top: 1px solid var(--line); color: var(--muted); font-size: 13.5px; line-height: 20px; padding-top: 4px; }
.boxes { position: absolute; inset: 0 0 0 60px; }
.box { position: absolute; display: block; padding: 8px 14px; border: 0; border-radius: 10px; overflow: hidden; color: inherit; font: inherit; line-height: 22px; font-weight: 500; text-align: left; }
.box > * { display: block; }
.box small { font-weight: 400; color: inherit; opacity: 0.75; }
.event { background: #e6edfd; }
.task { background: #efe9fd; cursor: pointer; }
.now { position: absolute; left: 0; right: 0; height: 2px; background: #d6304a; pointer-events: none; transform: translateY(-1px); }
.now b { position: absolute; top: -9px; left: 0; padding: 0 6px; border-radius: 6px; background: #d6304a; color: #fff; font-size: 13.5px; line-height: 20px; font-weight: 600; }
.free { display: grid; gap: 14px; justify-items: start; color: var(--muted); }
.free p { margin: 0; }
.free b { font-weight: 500; color: var(--fg); }

.agents h2 { margin-bottom: 16px; }
.agents h2:not(:first-child) { margin: 32px 0 14px; }
ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 18px; }
li { position: relative; display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 0 12px; }
li:not(:last-child)::after { content: ''; position: absolute; left: 13.5px; top: 34px; bottom: -12px; border-left: 1px solid var(--line); }
li p { margin: 0; line-height: 28px; }
li b { font-weight: 600; color: var(--fg); }
li .said { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; padding: 0; border: 0; background: none; color: inherit; font: inherit; line-height: 24px; text-align: left; overflow-wrap: anywhere; }
button.said { cursor: pointer; }
button.said:hover { color: var(--primary); }

@media (max-width: 1500px) { h1 { font-size: 52px; line-height: 56px; } .today { padding-top: 32px; } .columns { gap: 14px; margin-top: 24px; } .columns > section { padding: 18px 16px 20px; } }
@media (max-width: 1200px) { .columns { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .waits { grid-column: 1 / -1; } }
@media (max-width: 760px) {
  h1 { font-size: 44px; line-height: 46px; }
  .today { padding-top: 26px; }
  .columns { grid-template-columns: minmax(0, 1fr); }
  .line .ghost { display: none; }
  .next { display: block; }
}
</style>
