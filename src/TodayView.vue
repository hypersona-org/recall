<script setup lang="ts">
import { computed, ref } from 'vue'
import { ago, clock, colour, isToday, tone, type Board } from './store'

const props = defineProps<{ board: Board }>()
const now = ref(new Date())
setInterval(() => { now.value = new Date() }, 60000)
const title = computed(() => `${now.value.toLocaleDateString('en-GB', { weekday: 'long' })}, ${now.value.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`)
const projectName = (key?: string) => props.board.rows.projects.value.find((p) => p.key === key)?.data.name

type Item = { at: string, kind: 'Event' | 'Task' | 'Ask', title: string, line: string, who?: string, key: string, done?: boolean }
const items = computed<Item[]>(() => {
  const events = props.board.rows.events.value.filter((e) => isToday(e.data.start, now.value)).map((e) => ({
    at: e.data.start, kind: 'Event' as const, key: e.key, title: e.data.summary,
    line: [e.data.end ? `${clock(e.data.start)} to ${clock(e.data.end)}` : clock(e.data.start), e.data.location].filter(Boolean).join(' · '),
  }))
  const tasks = props.board.rows.tasks.value
    .filter((t) => isToday(t.data.due, now.value) || (t.data.status === 'Done' && isToday(t.data.dateModified, now.value)))
    .map((t) => ({
      at: t.data.due ?? t.data.dateModified ?? t.data.dateCreated, kind: 'Task' as const, key: t.key, title: t.data.name,
      who: t.data.claimedBy, done: t.data.status === 'Done',
      line: [t.data.status === 'Done' ? `Done by ${t.data.claimedBy ?? 'you'}` : projectName(t.data.project), t.data.command, t.data.for && t.data.status !== 'Done' ? `next for ${t.data.for}` : undefined].filter(Boolean).join(' · '),
    }))
  const asks = props.board.waiting.value.filter((a) => isToday(a.data.dateCreated, now.value)).map((a) => ({
    at: a.data.dateCreated, kind: 'Ask' as const, key: a.key, title: `${a.data.from} asks: ${a.data.question}`, who: a.data.from, line: [projectName(props.board.rows.tasks.value.find((t) => t.key === a.data.task)?.data.project), clock(a.data.dateCreated)].filter(Boolean).join(' · '),
  }))
  return [...events, ...tasks, ...asks].sort((a, b) => a.at.localeCompare(b.at))
})

const hours = computed(() => {
  const all = items.value.map((i) => new Date(i.at).getHours())
  const from = Math.min(9, ...all)
  const to = Math.max(17, ...all, now.value.getHours())
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
})
const at = (hour: number) => items.value.filter((i) => new Date(i.at).getHours() === hour)

const due = computed(() => props.board.rows.tasks.value.filter((t) => isToday(t.data.due, now.value)))
const away = computed(() => {
  const since = new Date(now.value.getTime() - 8 * 3600000).toISOString()
  return [
    ...props.board.rows.updates.value.filter((u) => u.data.from !== 'you' && u.data.dateCreated > since)
      .map((u) => ({ key: u.key, who: u.data.from, text: u.data.text, where: projectName(u.data.project), at: u.data.dateCreated })),
    ...props.board.rows.memories.value.filter((m) => m.data.writer && m.data.writer !== 'you' && (m.data.learned ?? '') > since)
      .map((m) => ({ key: m.key, who: m.data.writer!, text: `Saved a memory: ${m.data.body}`, where: 'Memory', at: m.data.learned! })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5)
})
const summary = computed(() => {
  const n = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`
  const events = items.value.filter((i) => i.kind === 'Event').length
  return `${n(events, 'event')}, ${n(due.value.length, 'task')} due and ${n(props.board.waiting.value.length, 'ask')} waiting for you.`
})

const asking = ref('')
/** A question about the day goes on the board as a task any agent may pick up. */
function ask() {
  if (!asking.value.trim()) return
  props.board.tasks.insert({ name: asking.value.trim(), status: 'Open', from: 'you', dateCreated: new Date().toISOString() })
  asking.value = ''
}
const toggle = (key: string, done: boolean) => props.board.tasks.update(key, { status: done ? 'Open' : 'Done', dateModified: new Date().toISOString() })
const optionsOf = (key: string) => {
  const options = props.board.waiting.value.find((a) => a.key === key)?.data.options
  return options?.length ? options : ['Yes', 'No']
}
/** Only the person answers an ask: the answer is its own kind. */
const answer = (ask: string, text: string) => props.board.answers.insert({ ask, text, dateCreated: new Date().toISOString() })
const KIND_TONE = { Event: 'sky', Task: 'green', Ask: 'rose' }
</script>

<template>
  <div class="today">
    <section>
      <div style="margin-top: 34px"><span class="eyebrow"><span class="live"></span>{{ board.live.value ? 'Live with your Hypersona' : 'Your day' }}</span></div>
      <h1>{{ title }}</h1>
      <p class="lede">{{ summary }}</p>
      <form class="askbar glass" @submit.prevent="ask">
        <span aria-hidden="true">✦</span>
        <input v-model="asking" placeholder='Ask about your day, such as "Move the dentist call to after lunch"' aria-label="Ask your agents" />
        <button class="primary pillbtn" type="submit">Ask</button>
      </form>
      <div class="card timeline glass">
        <div v-for="h in hours" :key="h" class="hour">
          <span class="mono muted">{{ String(h).padStart(2, '0') }}:00</span>
          <div class="slot">
            <div v-if="h === now.getHours()" class="now"><span></span><b class="mono">{{ clock(now.toISOString()) }}</b></div>
            <div v-for="i in at(h)" :key="i.key" class="item" :class="`k-${i.kind}`">
              <span v-if="i.who" class="face" :style="{ background: colour(i.who) }"></span>
              <span class="grow"><b :style="i.done ? 'text-decoration: line-through; color: var(--muted)' : ''">{{ i.title }}</b><small class="muted">{{ i.line }}</small></span>
              <span class="badge" :class="`t-${KIND_TONE[i.kind]}`">{{ i.kind }}</span>
              <template v-if="i.kind === 'Ask'">
                <button v-for="(o, n) in optionsOf(i.key)" :key="o" class="pillbtn" :class="n === 0 ? 'primary' : 'ghost'" type="button" @click="answer(i.key, o)">{{ o }}</button>
              </template>
            </div>
          </div>
        </div>
      </div>
    </section>
    <aside>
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
.today { display: grid; grid-template-columns: 1fr 474px; gap: 24px; align-items: start; }
aside { display: grid; gap: 16px; margin-top: 30px; }
.askbar { display: flex; gap: 10px; align-items: center; height: 50px; padding: 0 8px 0 16px; border-radius: 16px; margin-bottom: 14px; }
.askbar input { flex: 1; border: 0; outline: 0; background: none; font-size: 14.5px; }
.timeline { padding: 16px 18px; border-radius: 18px; }
.hour { display: grid; grid-template-columns: 64px 1fr; min-height: 44px; }
.slot { display: grid; gap: 8px; padding-bottom: 8px; }
.item { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 9px 14px; border-radius: 12px; border-left: 3px solid; }
.item b { display: block; font-weight: 500; }
.item small { display: block; font-size: 12.5px; }
.k-Event { background: var(--sky-soft); border-color: var(--sky); }
.k-Task { background: var(--green-soft); border-color: var(--green); }
.k-Ask { background: var(--rose-soft); border-color: var(--rose); }
.item .badge { background: rgba(255, 255, 255, 0.75); }
.item .pillbtn { height: 28px; }
.now { display: flex; align-items: center; gap: 8px; color: #f03e3e; }
.now span { flex: 1; height: 2px; background: #ffa8a8; position: relative; }
.now span::before { content: ''; position: absolute; left: -4px; top: -3px; width: 8px; height: 8px; border-radius: 50%; background: #f03e3e; }
@media (max-width: 1100px) { .today { grid-template-columns: 1fr; } }
</style>
