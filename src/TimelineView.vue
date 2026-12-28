<script setup lang="ts">
// What happened on the board on one day: everyone on one clock, and below it what each did, the newest first. What to
// show is picked beside it.
import { computed, onUnmounted, ref, watch } from 'vue'
import Icon, { type IconName } from './Icon.vue'
import { taskNumber } from './find'
import { clock, colour, snapshot, type Board } from './store'
import { around, clockOf, dayOf, entriesOf, momentsOf, noonOf, passes, WHATS, type Entry, type Sort, type What } from './timeline'

const props = defineProps<{ board: Board, day?: string }>()
const emit = defineEmits<{ task: [string] }>()
const { rows } = props.board
const now = ref(new Date())
const minute = setInterval(() => { now.value = new Date() }, 60000)
onUnmounted(() => clearInterval(minute))

const today = computed(() => dayOf(now.value))
/** The day in the address, or today. */
const day = computed(() => (props.day && noonOf(props.day) ? props.day : today.value))
const inWords = (one: string) => { const at = noonOf(one)!; return `${at.toLocaleDateString('en-GB', { weekday: 'long' })} ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(one.slice(0, 4) === today.value.slice(0, 4) ? {} : { year: 'numeric' }) })}` }
const link = (one: string) => (one === today.value ? '#/timeline' : `#/timeline/${one}`)

const every = computed(() => momentsOf({ ...snapshot(props.board), answers: rows.answers.value, decisions: rows.decisions.value, projects: rows.projects.value }))
const beside = computed(() => around(day.value, today.value, every.value))
const ofDay = computed(() => every.value.filter((one) => dayOf(new Date(one.at)) === day.value))
const what = ref<What>('Everything')
const who = ref('')
const entries = computed(() => entriesOf(ofDay.value.filter((one) => passes(one, what.value, who.value))))
/** How wide the clock is. What stands on it has a fixed size, so a small one holds fewer signs and names of hours. */
const wide = ref<number>()
const grid = ref<HTMLElement>()
const size = new ResizeObserver(() => { wide.value = grid.value?.offsetWidth || undefined })
watch(grid, (now, before) => { if (before) size.unobserve(before); if (now) size.observe(now) })
onUnmounted(() => size.disconnect())
const oneClock = computed(() => clockOf(day.value, ofDay.value, rows.runs.value, now.value, (one) => passes(one, what.value, who.value), wide.value))
const lanes = computed(() => oneClock.value.lanes.filter((lane) => !who.value || lane.who === who.value))

const name = (one: string) => (one === 'you' ? 'You' : one)
const count = (kind: What, one: string) => ofDay.value.filter((moment) => passes(moment, kind, one)).length
const whats = computed(() => WHATS.map((one) => ({ value: one, name: one as string, count: count(one, who.value) })))
/** Everyone of the day, the busiest first after the person. */
const people = computed(() => [...new Set([...ofDay.value.map((one) => one.who), ...(who.value ? [who.value] : [])])]
  .map((one) => ({ value: one, name: name(one), count: count(what.value, one) })).sort((a, b) => Number(b.value === 'you') - Number(a.value === 'you') || b.count - a.count || a.name.localeCompare(b.name)))
const whos = computed(() => [{ value: '', name: 'Everyone', count: count(what.value, '') }, ...people.value])
const filtered = computed(() => what.value !== 'Everything' || !!who.value)
const showAll = () => { what.value = 'Everything'; who.value = '' }
/** On a narrow screen the choices open under the bar. */
const picking = ref(false)

const SIGNS: Record<Sort, [IconName, string]> = {
  ask: ['ask', 'amber'], answer: ['reply', 'violet'], decision: ['check', 'violet'], result: ['save', 'violet'], failed: ['close', 'rose'], approved: ['check', 'green'],
  back: ['reply', 'amber'], done: ['check', 'green'], comment: ['chat', 'sky'], memory: ['memory', 'rose'], added: ['plus', 'violet'],
}
const project = (key?: string) => rows.projects.value.find((one) => one.key === key)?.data.name
const number = (key?: string) => taskNumber(rows.tasks.value.find((one) => one.key === key)?.data.number, props.board.prefix.value)
/** What an entry opens: a question that still waits, a memory, or the task. */
const waits = (key?: string) => props.board.waiting.value.some((ask) => ask.key === key)
const href = (one: Entry) => {
  if (one.sort === 'memory') return `#/memory/${encodeURIComponent(one.opens!)}`
  return one.opens && (waits(one.opens) || !one.task) ? `#/you/${encodeURIComponent(one.opens)}` : undefined
}
/** A comment has no title of its own, so its task stands under it. */
const about = (one: Entry) => {
  if (one.tasks) return ''
  const task = one.task && (number(one.task) || (one.title ? '' : rows.tasks.value.find(({ key }) => key === one.task)?.data.name))
  return task ?? ''
}

const FEW = 5
const opened = ref(new Set<string>())
const list = ref<HTMLElement>()
const pane = ref<HTMLElement>()
watch(day, () => { opened.value = new Set(); pane.value?.scrollTo(0, 0) })
/** A sign on the clock leads to its entry, also when that holds more tasks. */
function find(key: string) {
  const at = entries.value.findIndex((one) => one.key === key || one.tasks?.some((task) => key === `${task.key} ${one.sort}`))
  const entry = list.value?.children[at] as HTMLElement | undefined
  entry?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  entry?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="desk time">
    <section class="main" aria-labelledby="timeline">
      <header>
        <h1 id="timeline">Timeline</h1>
        <p class="grow cut muted" aria-live="polite">{{ inWords(day) }}</p>
        <button class="ghost square narrow" type="button" :class="{ on: filtered }" :aria-expanded="picking" aria-label="What to show" @click="picking = !picking"><Icon name="filter" /></button>
        <a v-if="day !== today" class="ghost" :href="link(today)">Today</a>
        <span v-else class="ghost off wide">Today</span>
        <component :is="beside[side] ? 'a' : 'span'" v-for="side in (['before', 'after'] as const)" :key="side" class="ghost square" :class="{ off: !beside[side] }" :href="beside[side] && link(beside[side])"
          :aria-label="beside[side] && inWords(beside[side])" :aria-hidden="!beside[side] || undefined"><Icon :name="side === 'before' ? 'back' : 'next'" /></component>
      </header>
      <div v-if="picking" class="picks narrow">
        <select v-model="what" class="ghost" aria-label="What"><option v-for="o in whats" :key="o.value" :value="o.value">{{ o.name }} ({{ o.count }})</option></select>
        <select v-model="who" class="ghost" aria-label="Who"><option v-for="o in whos" :key="o.value" :value="o.value">{{ o.name }} ({{ o.count }})</option></select>
      </div>

      <div ref="pane" class="scroll">
        <div v-if="ofDay.length || lanes.length" class="page">
          <!-- The list below says the same in words, and in the same order. -->
          <div v-if="lanes.length" class="clock" aria-hidden="true">
            <div ref="grid" class="grid"><i v-for="h in oneClock.hours" :key="h.hour" :style="{ left: `${h.at * 100}%` }"></i><i v-if="oneClock.now !== undefined" class="now" :style="{ left: `${oneClock.now * 100}%` }"></i></div>
            <div v-for="lane in lanes" :key="lane.who" class="lane">
              <span class="name"><span v-if="lane.who === 'you'" class="initial">{{ board.name[0]?.toUpperCase() }}</span><span v-else class="face" :style="{ background: colour(lane.who) }"></span><span class="cut">{{ name(lane.who) }}</span></span>
              <div class="track">
                <u v-for="bar in lane.bars" :key="bar.from" :style="{ left: `${bar.from * 100}%`, width: `${(bar.to - bar.from) * 100}%`, background: colour(lane.who) }"></u>
                <button v-for="m in lane.marks" :key="m.key" type="button" tabindex="-1" class="sign" :class="SIGNS[m.sort][1]" :style="{ left: `${m.at * 100}%` }" :title="m.says" @click="find(m.key)"><b v-if="m.count > 1">{{ m.count }}</b><Icon v-else :name="SIGNS[m.sort][0]" :size="14" /></button>
              </div>
            </div>
            <div class="hours"><span v-for="h in oneClock.hours" :key="h.hour" :style="{ left: `${h.at * 100}%` }">{{ h.hour }}:00</span></div>
          </div>

          <ol v-if="entries.length" ref="list" class="feed" aria-label="What happened">
            <li v-for="e in entries" :key="e.key" tabindex="-1">
              <time class="muted" :datetime="e.at">{{ clock(e.at) }}</time>
              <span class="sign" :class="SIGNS[e.sort][1]"><Icon :name="SIGNS[e.sort][0]" :size="15" /></span>
              <div class="said">
                <p class="who"><b>{{ name(e.who) }}</b> <span class="muted">{{ e.verb }}<span class="then"> · {{ clock(e.at) }}</span></span></p>
                <template v-if="e.tasks">
                  <button v-for="t in opened.has(e.key) ? e.tasks : e.tasks.slice(0, FEW)" :key="t.key" class="title" type="button" @click="emit('task', t.key)">{{ t.name }}</button>
                  <button v-if="!opened.has(e.key) && e.tasks.length > FEW" class="all" type="button" @click="opened.add(e.key)">Show all {{ e.tasks.length }}</button>
                </template>
                <template v-else-if="e.title">
                  <a v-if="href(e)" class="title" :href="href(e)">{{ e.title }}</a>
                  <button v-else-if="e.task" class="title" type="button" @click="emit('task', e.task)">{{ e.title }}</button>
                  <p v-else class="title">{{ e.title }}</p>
                </template>
                <p v-if="e.text" class="text">{{ e.text }}</p>
                <p v-if="about(e) || project(e.project)" class="small under">
                  <button v-if="about(e) && !e.title" type="button" @click="emit('task', e.task!)">{{ about(e) }}</button><template v-else>{{ about(e) }}</template>
                  <span v-if="about(e) && project(e.project)" class="dot"> · </span>{{ project(e.project) }}
                </p>
              </div>
            </li>
          </ol>
          <!-- An agent can be at work all day before it writes anything. -->
          <div v-else-if="!ofDay.length" class="none"><h2>{{ day === today ? 'Nothing to read yet today' : 'Nothing else happened on this day' }}</h2></div>
          <div v-else class="none"><h2>Nothing like that on this day</h2><button class="ghost" type="button" @click="showAll">Show everything</button></div>
          <a v-if="beside.before" class="ghost earlier" :href="link(beside.before)"><Icon name="back" :size="16" />{{ inWords(beside.before) }}</a>
        </div>
        <div v-else-if="board.loaded.value === 'opening'" class="none"><p role="status">Opening your board…</p></div>
        <div v-else class="none">
          <h2>{{ day === today ? 'Nothing happened yet today' : 'Nothing happened on this day' }}</h2>
          <p class="muted">What you and your agents ask, answer, finish and write stands here, by the hour.</p>
          <a v-if="beside.before" class="ghost" :href="link(beside.before)">See {{ inWords(beside.before) }}</a>
        </div>
      </div>
    </section>

    <aside aria-label="Show">
      <header><h2>Show</h2></header>
      <div class="scroll options">
        <template v-for="group in [{ id: 'what', name: 'What', options: whats }, { id: 'who', name: 'Who', options: whos }]" :key="group.id">
          <h3 :id="group.id" class="label-over">{{ group.name }}</h3>
          <div role="group" :aria-labelledby="group.id">
            <button v-for="o in group.options" :key="o.value" type="button" class="option" :aria-pressed="(group.id === 'what' ? what : who) === o.value" @click="group.id === 'what' ? what = o.value as What : who = o.value">
              <template v-if="group.id === 'who' && o.value"><span v-if="o.value === 'you'" class="initial" aria-hidden="true">{{ board.name[0]?.toUpperCase() }}</span><span v-else class="face" :style="{ background: colour(o.value) }"></span></template>
              <span class="grow cut">{{ o.name }}</span><span class="muted">{{ o.count }}</span>
            </button>
          </div>
        </template>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.time { grid-template-columns: minmax(0, 1fr) 376px; }
.time > .main > header { padding: 0 32px; }
h1 { font: 600 18px/26px var(--sans); letter-spacing: -0.012em; }
p { margin: 0; }
.square { flex: none; width: 40px; padding: 0; }
.off { color: var(--muted); opacity: 0.5; pointer-events: none; }
.narrow { display: none; }
.page { padding: 24px 32px 40px; }

.initial, .face { width: 20px; height: 20px; font-size: 10px; }
.clock { position: relative; margin-bottom: 34px; --names: 156px; }
.grid { position: absolute; inset: 0 0 28px var(--names); }
.grid i { position: absolute; top: 0; bottom: 0; border-left: 1px solid var(--line); }
.grid .now { border-left: 2px solid #d8374b; }
.lane { display: grid; grid-template-columns: var(--names) minmax(0, 1fr); align-items: center; }
.name { display: flex; gap: 8px; align-items: center; min-width: 0; padding-right: 12px; }
.track { position: relative; height: 44px; border-bottom: 1px solid var(--line); }
.track u { position: absolute; top: 20px; height: 4px; border-radius: 4px; opacity: 0.3; }
.sign { display: grid; place-items: center; border-radius: 50%; width: 28px; height: 28px; }
.track .sign { position: absolute; top: 8px; margin-left: -14px; padding: 0; border: 2px solid var(--card); cursor: pointer; }
.track .sign:hover { z-index: 1; border-color: currentColor; }
.track b { font: 600 12px/1 var(--sans); }
.amber { background: var(--amber-soft); color: var(--amber); }
.green { background: var(--green-soft); color: var(--green); }
.violet { background: var(--violet-soft); color: var(--violet); }
.rose { background: var(--rose-soft); color: var(--rose); }
.sky { background: var(--sky-soft); color: var(--sky); }
.hours { position: relative; height: 28px; margin-left: var(--names); }
.hours span { position: absolute; top: 6px; font-size: 13.5px; line-height: 20px; color: var(--muted); }

.feed { margin: 0; padding: 0; list-style: none; }
.feed li { position: relative; display: grid; grid-template-columns: 44px 28px minmax(0, 1fr); gap: 0 16px; padding-bottom: 28px; border-radius: 10px; }
.feed li:not(:last-child)::after { content: ''; position: absolute; left: 73.5px; top: 34px; bottom: 6px; border-left: 1px solid var(--line); }
.feed li:focus { outline: none; }
.feed li:focus .sign { box-shadow: 0 0 0 3px var(--card), 0 0 0 5px currentColor; }
time { font-size: 13.5px; line-height: 28px; }
.then { display: none; }
.said { overflow-wrap: anywhere; max-width: 90ch; }
.who { line-height: 28px; }
.who b { margin-right: 4px; font-weight: 600; }
.title { display: block; border: 0; padding: 0; background: none; color: inherit; font: inherit; font-weight: 500; text-align: left; text-decoration: none; }
a.title, button.title { cursor: pointer; }
a.title:hover, button.title:hover, .under button:hover { text-decoration: underline; text-underline-offset: 3px; }
.text { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
.under { margin-top: 4px; }
.under button { border: 0; padding: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.dot { margin: 0 4px; }
.all { border: 0; padding: 8px 0; background: none; font-weight: 600; color: var(--primary); cursor: pointer; }
.earlier { margin-left: 104px; }
.none { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 96px 24px; text-align: center; }
.none .ghost { margin-top: 12px; }

.options { padding: 20px 24px; }
.options > div + h3 { margin-top: 24px; }
.label-over { padding: 0 12px; }
.option { display: flex; align-items: center; gap: 10px; width: 100%; height: 40px; padding: 0 12px; border: 0; border-radius: 10px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.option:hover { background: var(--wash); }
.option[aria-pressed=true] { background: var(--tint); font-weight: 600; }

@media (max-width: 1500px) {
  .time { grid-template-columns: minmax(0, 1fr) 264px; }
  .time > aside { display: flex; }
  .time > .main > header { padding: 0 24px; }
  .page { padding: 20px 24px 32px; }
  .options { padding: 20px 12px; }
  .clock { --names: 148px; }
  .track { height: 38px; }
  .track u { top: 17px; }
  .track .sign { top: 5px; }
}
@media (max-width: 1000px) {
  .time { grid-template-columns: minmax(0, 1fr); }
  .time > aside { display: none; }
  .narrow.ghost { display: inline-flex; }
  .narrow.on { background: var(--tint); border-color: var(--primary); }
  .picks { display: flex; gap: 10px; padding: 14px 24px; border-bottom: 1px solid var(--line); }
  .picks select { flex: 1; min-width: 0; }
}
@media (max-width: 760px) {
  .clock, .wide, time { display: none; }
  h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .time > .main > header { height: auto; gap: 8px; padding: 14px 16px 0; border: 0; }
  .picks { padding: 12px 16px 0; border: 0; }
  .page { padding: 20px 16px 24px; }
  .feed li { grid-template-columns: 28px minmax(0, 1fr); gap: 0 14px; }
  .feed li:not(:last-child)::after { left: 13.5px; }
  .then { display: inline; }
  .earlier { margin-left: 42px; }
}
</style>
