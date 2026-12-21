<script setup lang="ts">
import { computed } from 'vue'
import { ago, BASE, colour, type Board } from './store'

const props = defineProps<{ board: Board }>()
/** Everyone that left a trace on the board: claimed or was handed a task, posted an update, asked or saved a memory. */
const agents = computed(() => {
  const seen = new Map<string, { name: string, last: string, doing?: string, open: number, done: number, asks: number, memories: number, mentions: number }>()
  const of = (name: string | undefined, when: string) => {
    if (!name || name === 'you') return undefined
    const a = seen.get(name) ?? { name, last: when, open: 0, done: 0, asks: 0, memories: 0, mentions: 0 }
    if (a.last < when) a.last = when
    seen.set(name, a)
    return a
  }
  const b = props.board.rows
  b.tasks.value.forEach((t) => {
    const a = of(t.data.claimedBy ?? t.data.for, t.data.dateModified ?? t.data.dateCreated)
    if (!a) return
    if (t.data.status === 'Done') a.done++
    else if (t.data.status !== 'Dropped') a.open++
    if (t.data.status === 'Claimed') a.doing = t.data.name
  })
  b.updates.value.forEach((u) => { of(u.data.from, u.data.dateCreated); if (u.data.to && !u.data.readAt) { const a = of(u.data.to, ''); if (a) a.mentions++ } })
  b.asks.value.forEach((q) => { const a = of(q.data.from, q.data.dateCreated); if (a && props.board.waiting.value.includes(q)) a.asks++ })
  b.memories.value.forEach((m) => { const a = of(m.data.writer, m.data.learned ?? ''); if (a) a.memories++ })
  return [...seen.values()].sort((x, y) => y.last.localeCompare(x.last))
})
const live = (last: string) => !!last && Date.now() - new Date(last).getTime() < 15 * 60000
const ACCESS = `${BASE}/admin/apps`
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
</script>

<template>
  <div class="agents">
    <div class="above"><span class="eyebrow"><span class="live" :class="{ off: !agents.some((a) => live(a.last)) }"></span>{{ agents.filter((a) => live(a.last)).length }} working now</span></div>
    <h1>Agents</h1>
    <p class="lede">Every agent that works on your board. They read the same tasks, asks and memories as this page. On Hypersona you decide what each one may see.</p>
    <div class="grid">
      <section v-for="a in agents" :key="a.name" class="card glass acard">
        <header>
          <span class="face big" :style="{ background: colour(a.name) }"></span>
          <span class="grow"><span class="mono name">{{ a.name }}</span><small class="muted">{{ a.doing ? `Working on ${a.doing}` : a.last ? `Seen ${ago(a.last)}` : 'Not seen yet' }}</small></span>
          <span class="badge" :class="live(a.last) ? 't-green' : 't-slate'">{{ live(a.last) ? 'Live' : 'Idle' }}</span>
        </header>
        <dl>
          <div><dt>Open</dt><dd>{{ a.open }}</dd></div>
          <div><dt>Done</dt><dd>{{ a.done }}</dd></div>
          <div><dt>Asks you</dt><dd>{{ a.asks }}</dd></div>
          <div><dt>Memories</dt><dd>{{ a.memories }}</dd></div>
        </dl>
        <small v-if="a.mentions" class="muted">{{ plural(a.mentions, 'mention') }} waiting until it next checks in</small>
      </section>
      <section class="card acard add">
        <h2>Add an agent</h2>
        <p class="muted">Connect Claude, ChatGPT, Cursor or another agent to Hypersona and let it use your board. Then ask it to claim a task on Recall.</p>
        <a class="ghost pillbtn" href="https://developer.hypersona.org/agents/mcp/" target="_blank" rel="noopener">How to connect one</a>
      </section>
    </div>
    <p class="muted note">To turn an agent off, disconnect it under <a :href="ACCESS" target="_blank" rel="noopener">Apps &amp; assistants</a> on Hypersona. Its past work stays on the board.</p>
  </div>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.acard { padding: 18px; display: grid; gap: 14px; align-content: start; }
.acard header { display: flex; gap: 12px; align-items: center; }
.acard small { display: block; font-size: 12.5px; }
.name { display: block; font-size: 14px; }
.face.big { width: 36px; height: 36px; }
.face.big::before, .face.big::after { width: 4px; height: 7px; }
dl { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 0; }
dt { color: var(--muted); font-size: 12px; }
dd { margin: 0; font-size: 20px; font-weight: 500; }
.add p { margin: 0; }
.add a { justify-self: start; display: inline-flex; align-items: center; text-decoration: none; color: var(--fg); height: 34px; }
.note { font-size: 13px; margin-top: 18px; }
@media (max-width: 1100px) { .grid { grid-template-columns: 1fr 1fr; } }
@media (max-width: 760px) { .grid { grid-template-columns: 1fr; } }
</style>
