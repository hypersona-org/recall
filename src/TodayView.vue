<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Making } from './Compose.vue'
import FirstSteps from './FirstSteps.vue'
import ReviewCard from './ReviewCard.vue'
import { ago, clock, colour, isToday, lastRun, tone, type Board, memoryText } from './store'

const props = defineProps<{ board: Board }>()
defineEmits<{ make: [Making] }>()
const now = ref(new Date())
setInterval(() => { now.value = new Date() }, 60000)
const title = computed(() => `${now.value.toLocaleDateString('en-GB', { weekday: 'long' })}, ${now.value.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`)
const projectName = (key?: string) => props.board.rows.projects.value.find((p) => p.key === key)?.data.name

type Item = { at: string, end?: string, kind: 'Event' | 'Task', title: string, line: string, who?: string, key: string, done?: boolean }
const items = computed<Item[]>(() => {
  const events = props.board.rows.events.value.filter((e) => isToday(e.data.start, now.value)).map((e) => ({
    at: e.data.start, end: e.data.end, kind: 'Event' as const, key: e.key, title: e.data.summary,
    line: [e.data.end ? `${clock(e.data.start)} to ${clock(e.data.end)}` : clock(e.data.start), e.data.location].filter(Boolean).join(' · '),
  }))
  const tasks = props.board.rows.tasks.value
    .filter((t) => isToday(t.data.due, now.value) || (t.data.status === 'Done' && isToday(t.data.dateModified, now.value)))
    .map((t) => ({
      at: t.data.due ?? t.data.dateModified ?? t.data.dateCreated, kind: 'Task' as const, key: t.key, title: t.data.name,
      who: t.data.claimedBy, done: t.data.status === 'Done',
      line: [t.data.status === 'Done' ? `Done by ${t.data.claimedBy ?? 'you'}` : projectName(t.data.project), t.data.command, t.data.for && t.data.status !== 'Done' ? `next for ${t.data.for}` : undefined].filter(Boolean).join(' · '),
    }))
  // What agents finished in the same hour shows as one line, so a busy hour stays readable.
  const open = tasks.filter((t) => !t.done)
  const finished = new Map<number, typeof tasks>()
  for (const t of tasks.filter((t) => t.done)) {
    const hour = new Date(t.at).getHours()
    finished.set(hour, [...(finished.get(hour) ?? []), t])
  }
  const done = [...finished.values()].map((group) => (group.length === 1 ? group[0] : {
    ...group[0], key: `done-${group[0].key}`, title: `${group.length} tasks done`, who: undefined, done: false,
    line: group.map((t) => t.title).join(', '),
  }))
  return [...events, ...open, ...done].sort((a, b) => a.at.localeCompare(b.at))
})
/** Results waiting for the person's review, oldest first: the first is open, the rest open one at a time. */
const reviews = computed(() => props.board.rows.tasks.value
  .filter((t) => t.data.status === 'Review' && lastRun(props.board, t.key))
  .sort((a, b) => (a.data.dateModified ?? a.data.dateCreated).localeCompare(b.data.dateModified ?? b.data.dateCreated)))
const expanded = ref<string>()
const openKey = computed(() => (reviews.value.some((t) => t.key === expanded.value) ? expanded.value : reviews.value[0]?.key))
/** Asks are about now, not about the hour they were asked, so they wait above the day. */
const asks = computed(() => props.board.waiting.value.map((a) => ({
  ask: a, where: projectName(props.board.rows.tasks.value.find((t) => t.key === a.data.task)?.data.project),
})))

// The planner is a time grid: an item sits at its minute, an event is as tall as it lasts, and items that would
// overlap share the width in lanes.
const HOUR = 80
const MIN_HEIGHT = 50
const minuteOf = (iso: string) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes() }
const range = computed(() => {
  const starts = items.value.map((i) => minuteOf(i.at))
  const ends = items.value.map((i) => (i.end ? minuteOf(i.end) : minuteOf(i.at) + 30))
  const nowMinute = minuteOf(now.value.toISOString())
  // From the hour of the first thing on the day to the hour after the last, and never less than six hours.
  // Late in the day the six hours reach back, as the day ends at midnight.
  const first = Math.floor(Math.min(...starts, nowMinute) / 60)
  const to = Math.min(24, Math.max(first + 6, Math.ceil(Math.max(...ends, nowMinute + 30) / 60)))
  const from = Math.min(first, to - 6)
  return { from, to }
})
const hours = computed(() => Array.from({ length: range.value.to - range.value.from }, (_, i) => range.value.from + i))
const y = (minute: number) => ((minute - range.value.from * 60) / 60) * HOUR
const placed = computed(() => {
  const boxes = items.value.map((i) => {
    const top = y(minuteOf(i.at))
    const height = Math.max(MIN_HEIGHT, i.end ? y(minuteOf(i.end)) - top : 0)
    return { item: i, top, height, lane: 0, lanes: 1 }
  }).sort((a, b) => a.top - b.top)
  // Group boxes that overlap on screen, then give each its first free lane in the group.
  let group: typeof boxes = []
  let bottom = -1
  const close = () => { const lanes = Math.max(...group.map((b) => b.lane)) + 1; group.forEach((b) => { b.lanes = lanes }); group = [] }
  for (const box of boxes) {
    if (group.length && box.top >= bottom) close()
    const taken = group.filter((b) => b.top + b.height > box.top).map((b) => b.lane)
    while (taken.includes(box.lane)) box.lane++
    group.push(box)
    bottom = Math.max(bottom, box.top + box.height)
  }
  if (group.length) close()
  return boxes
})
const nowTop = computed(() => y(minuteOf(now.value.toISOString())))
const gridHeight = computed(() => hours.value.length * HOUR)

const due = computed(() => props.board.rows.tasks.value.filter((t) => isToday(t.data.due, now.value)))
const away = computed(() => {
  const since = new Date(now.value.getTime() - 8 * 3600000).toISOString()
  return [
    ...props.board.rows.updates.value.filter((u) => u.data.from !== 'you' && u.data.dateCreated > since)
      .map((u) => ({ key: u.key, who: u.data.from, text: u.data.text, where: projectName(u.data.project), at: u.data.dateCreated })),
    ...props.board.rows.memories.value.filter((m) => m.data.writer && m.data.writer !== 'you' && (m.data.learned ?? '') > since)
      .map((m) => ({ key: m.key, who: m.data.writer!, text: `Saved a memory: ${memoryText(m.data.body).title}`, where: 'Memory', at: m.data.learned! })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5)
})
const summary = computed(() => {
  const n = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`
  const events = items.value.filter((i) => i.kind === 'Event').length
  const parts = [
    reviews.value.length ? `${n(reviews.value.length, 'result')} to review` : '',
    props.board.waiting.value.length ? `${n(props.board.waiting.value.length, 'ask')} waiting on you` : '',
    events ? n(events, 'event') : '',
    due.value.length ? `${n(due.value.length, 'task')} due` : '',
  ].filter(Boolean)
  return parts.length ? `${parts.join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : 'Nothing is waiting for you today.'
})

/** Nothing on the board: a new person's first steps, or nothing to say yet while the board is still being read. */
const bare = computed(() => props.board.loaded.value !== 'some' && Object.values(props.board.rows).every((rows) => !rows.value.length))
const lede = computed(() => {
  if (!bare.value) return summary.value
  return props.board.loaded.value === 'all' ? 'Your board is empty. Here is where to start.' : 'Opening your board…'
})
const asking = ref('')
const asked = ref(false)
/** A question about the day goes on the board as a task any agent may pick up. */
function ask() {
  if (!asking.value.trim()) return
  props.board.tasks.insert({ name: asking.value.trim(), status: 'Open', from: 'you', dateCreated: new Date().toISOString() })
  asking.value = ''
  asked.value = true
}
const toggle = (key: string, done: boolean) => props.board.tasks.update(key, { status: done ? 'Open' : 'Done', dateModified: new Date().toISOString() })
const optionsOf = (key: string) => {
  const options = props.board.waiting.value.find((a) => a.key === key)?.data.options
  return options?.length ? options : ['Yes', 'No']
}
/** Only the person answers an ask: the answer is its own kind. */
const answer = (ask: string, text: string) => props.board.answers.insert({ ask, text, dateCreated: new Date().toISOString() })
const KIND_TONE = { Event: 'sky', Task: 'green' }
</script>

<template>
  <div class="today" :class="{ bare }">
    <section>
      <div class="above"><span class="eyebrow"><span class="live" :class="{ off: !board.live.value }"></span>{{ board.live.value ? 'Live with your Hypersona' : 'Your day' }}</span></div>
      <h1>{{ title }}</h1>
      <p class="lede">{{ lede }}</p>
      <FirstSteps v-if="bare && board.loaded.value === 'all'" @make="$emit('make', $event)" />
      <form v-if="!bare" class="askbar glass" @submit.prevent="ask">
        <span aria-hidden="true">✦</span>
        <input v-model="asking" placeholder='Ask about your day, such as "Move the dentist call to after lunch"' aria-label="Ask your agents" @input="asked = false" />
        <button class="primary pillbtn" type="submit">Ask</button>
      </form>
      <p v-if="asked" class="asked muted" role="status">Added to your board, for any agent to pick up. <a href="#/board">See the board</a></p>
      <section v-if="reviews.length" class="reviews">
        <header class="review-head"><h2>Ready for your review</h2><span class="muted">{{ reviews.length }} result{{ reviews.length === 1 ? '' : 's' }} · checks come from each line</span></header>
        <ReviewCard v-for="t in reviews" :key="t.key" :board="board" :task="t" :open="t.key === openKey" @expand="expanded = t.key" />
      </section>
      <h2 v-if="!bare" class="day-head">Your day</h2>
      <div v-if="!items.length && board.loaded.value === 'all' && !bare" class="card glass free">
        <span class="sun" aria-hidden="true"></span>
        <span class="grow"><b>A free day</b><small class="muted">Events and tasks with a time today show here.</small></span>
        <button class="ghost pillbtn" type="button" @click="$emit('make', 'task')">＋ Add a task</button>
      </div>
      <div v-else-if="items.length || board.loaded.value === 'some'" class="card timeline glass">
        <div class="grid" :style="{ height: `${gridHeight}px` }">
          <div v-for="h in hours" :key="h" class="hour" :style="{ top: `${y(h * 60)}px` }"><span class="mono muted">{{ String(h).padStart(2, '0') }}:00</span></div>
          <div v-for="b in placed" :key="b.item.key" class="item" :class="[`k-${b.item.kind}`, { short: b.height <= MIN_HEIGHT }]"
            :style="{ top: `${b.top}px`, height: `${b.height - 6}px`, left: `calc(${(b.lane / b.lanes) * 100}% + ${b.lane ? 4 : 0}px)`, width: `calc(${100 / b.lanes}% - ${b.lane || b.lanes > 1 ? 4 : 0}px)` }">
            <span v-if="b.item.who" class="face" :style="{ background: colour(b.item.who) }"></span>
            <span class="grow text"><b :class="{ done: b.item.done }">{{ b.item.title }}</b><small class="muted">{{ b.item.line }}</small></span>
            <span class="badge" :class="`t-${KIND_TONE[b.item.kind]}`">{{ b.item.kind }}</span>
          </div>
          <div class="now" :style="{ top: `${nowTop}px` }"><span></span><b class="mono">{{ clock(now.toISOString()) }}</b></div>
        </div>
      </div>
    </section>
    <aside v-if="!bare">
      <section v-if="asks.length" class="card glass asks">
        <header class="section asks-head"><h2>Waiting on you</h2><span class="muted">Agents may ask. Only you answer.</span></header>
        <div v-for="{ ask: a, where } in asks" :key="a.key" class="ask-row">
          <span class="who"><span class="face" :style="{ background: colour(a.data.from) }"></span><small class="muted"><span class="mono">{{ a.data.from }}</span>{{ where ? ` · ${where}` : '' }} · {{ clock(a.data.dateCreated) }}</small></span>
          <b>{{ a.data.question }}</b>
          <span class="choices"><button v-for="(o, n) in optionsOf(a.key)" :key="o" class="pillbtn" :class="n === 0 ? 'primary' : 'ghost'" type="button" @click="answer(a.key, o)">{{ o }}</button></span>
        </div>
      </section>
      <section class="card glass">
        <header class="section" style="display: flex; justify-content: space-between"><h2>Due today</h2><span class="muted">{{ due.length }}</span></header>
        <div class="rows">
          <label v-for="t in due" :key="t.key" class="row">
            <input type="checkbox" :checked="t.data.status === 'Done'" @change="toggle(t.key, t.data.status === 'Done')" />
            <span class="grow" :style="t.data.status === 'Done' ? 'color: var(--muted)' : ''">{{ t.data.name }}</span>
            <span v-if="projectName(t.data.project)" class="badge" :class="`t-${tone(projectName(t.data.project))}`">{{ projectName(t.data.project) }}</span>
          </label>
          <p v-if="!due.length" class="row muted">Nothing due today.</p>
        </div>
      </section>
      <section class="card">
        <header class="section" style="display: flex; justify-content: space-between"><h2>While you were away</h2></header>
        <div class="rows">
          <div v-for="a in away" :key="a.key" class="row" style="align-items: flex-start">
            <span class="face" :style="{ background: colour(a.who) }"></span>
            <span class="grow"><span class="mono">{{ a.who }}</span><br />{{ a.text }}<br /><small class="muted">{{ [a.where, ago(a.at)].filter(Boolean).join(' · ') }}</small></span>
          </div>
          <p v-if="!away.length" class="row muted">Your agents did nothing new in the last eight hours.</p>
        </div>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.today { display: grid; grid-template-columns: minmax(0, 1fr) 420px; gap: 48px; align-items: start; }
aside { display: grid; gap: 24px; margin-top: 34px; }
.askbar { display: flex; gap: 10px; align-items: center; height: 50px; padding: 0 8px 0 16px; border-radius: 16px; margin-bottom: 24px; }
.asked { margin: -12px 0 24px; font-size: 13px; }
.askbar input { flex: 1; border: 0; outline: 0; background: none; font-size: 14.5px; }
.timeline { padding: 22px 24px 22px 18px; border-radius: 22px; }
.grid { position: relative; margin-left: 64px; }
.hour { position: absolute; left: -64px; right: 0; height: 0; border-top: 1px solid var(--line); }
.hour span { position: absolute; top: -8px; left: 0; font-size: 11.5px; background: var(--card); padding-right: 8px; }
.item { position: absolute; display: flex; gap: 10px; align-items: flex-start; padding: 10px 14px; border-radius: 12px; overflow: hidden; box-sizing: border-box; }
.item::before { content: ''; position: absolute; left: 6px; top: 10px; bottom: 10px; width: 3px; border-radius: 2px; background: var(--bar); }
.item { padding-left: 18px; }
.item.short { align-items: center; padding-top: 0; padding-bottom: 0; }
.item.short::before { top: 12px; bottom: 12px; }
.item .text { min-width: 0; }
.item b { display: block; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.item b.done { text-decoration: line-through; color: var(--muted); }
.item small { display: block; font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.item .badge { background: rgba(255, 255, 255, 0.75); flex: none; }
.item .pillbtn { height: 28px; flex: none; }
.k-Event { background: var(--sky-soft); --bar: var(--sky); }
.k-Task { background: var(--green-soft); --bar: var(--green); }
.k-Ask { background: var(--rose-soft); --bar: var(--rose); }
.now { position: absolute; left: -64px; right: 0; display: flex; align-items: center; gap: 6px; color: #f03e3e; z-index: 0; pointer-events: none; transform: translateY(-50%); }
.item { z-index: 1; }
.now span { flex: 1; height: 2px; background: #ffa8a8; position: relative; }
.now span::before { content: ''; position: absolute; left: -4px; top: -3px; width: 8px; height: 8px; border-radius: 50%; background: #f03e3e; }
.now b { order: -1; width: 52px; background: var(--card); font-size: 11.5px; }
aside .section { padding-bottom: 6px; }
aside p.row { margin: 0; }
.asks .asks-head { display: flex; align-items: baseline; gap: 12px; padding-bottom: 14px; flex-wrap: wrap; }
aside input[type=checkbox] { width: 18px; height: 18px; margin: 0; accent-color: var(--primary); }
.asks-head span { font-size: 12.5px; }
.ask-row { border-top: 1px solid var(--line); padding: 16px 24px 18px; display: grid; gap: 8px; }
.ask-row .who { display: flex; gap: 8px; align-items: center; }
.ask-row b { font-weight: 500; line-height: 1.45; }
.ask-row small { font-size: 12.5px; }
.ask-row .choices { margin-top: 2px; }
.reviews { display: grid; gap: 16px; margin-bottom: 40px; }
.review-head, .day-head { display: flex; align-items: baseline; gap: 12px; }
.review-head span { font-size: 12.5px; }
.day-head { margin-bottom: 14px; }
@media (max-width: 760px) { .review-head { flex-direction: column; gap: 4px; } }
.free { display: flex; align-items: center; gap: 18px; padding: 24px; }
.free b { display: block; font: 400 24px/1.2 var(--serif); }
.free small { font-size: 13.5px; }
.sun { flex: none; width: 44px; height: 44px; border-radius: 50%; background: linear-gradient(135deg, #ff8f85, #ad78ff 60%, #669eff); }
@media (max-width: 760px) {
  .free { padding: 18px; gap: 14px; }
  .free .pillbtn { flex: none; height: 44px; }
}
.today.bare { grid-template-columns: minmax(0, 1fr); }
@media (max-width: 1100px) { .today { grid-template-columns: 1fr; } }
</style>
