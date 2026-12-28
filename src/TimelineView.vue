<script setup lang="ts">
import { computed, ref } from 'vue'
import PageBar from './PageBar.vue'
import { splitQuestion } from './questions'
import { clock, colour, type Board, memoryText } from './store'

const props = defineProps<{ board: Board }>()
type Entry = { key: string, at: string, who: string, text: string, where?: string, tone: string, kind: string }
const projectName = (key?: string) => props.board.rows.projects.value.find((p) => p.key === key)?.data.name
const taskProject = (key?: string) => projectName(props.board.rows.tasks.value.find((t) => t.key === key)?.data.project)
/** Everything that happened on the board, newest first: updates, tasks made and finished, asks, answers, decisions, memories. */
const entries = computed<Entry[]>(() => {
  const b = props.board.rows
  return [
    ...b.updates.value.map((u) => ({ key: u.key, at: u.data.dateCreated, who: u.data.from, text: u.data.text, where: projectName(u.data.project) ?? taskProject(u.data.task), tone: 'sky', kind: 'Update' })),
    ...b.tasks.value.map((t) => ({ key: `${t.key}#new`, at: t.data.dateCreated, who: t.data.from, text: `Added "${t.data.name}"${t.data.for ? ` for ${t.data.for}` : ''}`, where: projectName(t.data.project), tone: 'slate', kind: 'Task' })),
    ...b.tasks.value.filter((t) => t.data.status === 'Done' && t.data.dateModified).map((t) => ({ key: `${t.key}#done`, at: t.data.dateModified!, who: t.data.claimedBy ?? 'you', text: `Finished "${t.data.name}"${t.data.result ? `: ${t.data.result}` : ''}`, where: projectName(t.data.project), tone: 'green', kind: 'Done' })),
    ...b.asks.value.map((a) => ({ key: a.key, at: a.data.dateCreated, who: a.data.from, text: `Asked: ${splitQuestion(a.data.question).title}`, where: taskProject(a.data.task), tone: 'amber', kind: 'Ask' })),
    ...b.answers.value.map((a) => ({ key: a.key, at: a.data.dateCreated, who: 'you', text: `Answered: ${a.data.text}`, tone: 'violet', kind: 'Answer' })),
    ...b.decisions.value.map((d) => ({ key: d.key, at: d.data.dateCreated, who: d.data.decidedBy, text: `Decided: ${d.data.text}`, where: projectName(d.data.project), tone: 'green', kind: 'Decision' })),
    ...b.memories.value.filter((m) => m.data.learned).map((m) => ({ key: m.key, at: m.data.learned!, who: m.data.writer ?? 'you', text: `Remembered: ${memoryText(m.data.body).title}`, where: 'Memory', tone: 'rose', kind: 'Memory' })),
  ].sort((x, y) => y.at.localeCompare(x.at))
})
const who = ref('')
const people = computed(() => [...new Set(entries.value.map((e) => e.who))])
const shown = computed(() => entries.value.filter((e) => !who.value || e.who === who.value).slice(0, 200))
const days = computed(() => {
  const groups = new Map<string, Entry[]>()
  for (const e of shown.value) {
    const day = new Date(e.at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    groups.set(day, [...(groups.get(day) ?? []), e])
  }
  return [...groups]
})
</script>

<template>
  <div>
    <PageBar title="Timeline"><span class="grow"></span><select v-model="who" class="ghost who" aria-label="Who"><option value="">Everyone</option><option v-for="p in people" :key="p" :value="p">{{ p === 'you' ? 'You' : p }}</option></select></PageBar>
    <div class="inner timeline">
    <section v-for="[day, list] in days" :key="day" class="card day">
      <header class="section"><h2>{{ day }}</h2></header>
      <div class="rows">
        <div v-for="e in list" :key="e.key" class="row entry">
          <span class="muted when">{{ clock(e.at) }}</span>
          <span class="face" :style="{ background: colour(e.who) }"></span>
          <span class="grow"><b>{{ e.who === 'you' ? 'You' : e.who }}</b> {{ e.text }}<small v-if="e.where" class="muted"> · {{ e.where }}</small></span>
          <span class="badge" :class="`t-${e.tone}`">{{ e.kind }}</span>
        </div>
      </div>
    </section>
    <p v-if="!days.length" class="card empty">Nothing on the board yet.</p>
    </div>
  </div>
</template>

<style scoped>
.timeline { max-width: 1120px; }
.who { max-width: 220px; }
b { font-weight: 600; }
.day { margin-bottom: 16px; }
.day > .section { padding-bottom: 6px; }
.entry { align-items: flex-start; }
.entry + .entry { border-top: 1px solid var(--line); }
.when { width: 44px; padding-top: 3px; }
@media (max-width: 760px) { .day > .section { padding-inline: 16px; } .entry { gap: 10px; padding-inline: 16px; } .when { width: 38px; } }
</style>
