<script setup lang="ts">
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, onUnmounted, ref, watchEffect } from 'vue'
import AskCard from './AskCard.vue'
import Compose, { type Making } from './Compose.vue'
import TaskBoard from './TaskBoard.vue'
import { ago, clock, colour, column, isToday, openWith, safeLink, type Attachment, type Board, type Task } from './store'

const props = defineProps<{ board: Board, projectKey: string }>()
const project = computed(() => props.board.rows.projects.value.find((p) => p.key === props.board.projects.currentKey(props.projectKey)))
// The key the project has now: its address once it is stored, also when the link still names the key from before.
const here = computed(() => project.value?.key ?? props.projectKey)
const tasks = computed(() => props.board.rows.tasks.value
  .filter((t) => t.data.project === here.value && t.data.status !== 'Dropped')
  .sort((a, b) => Number(a.data.status === 'Done') - Number(b.data.status === 'Done') || a.data.dateCreated.localeCompare(b.data.dateCreated)))
const done = computed(() => tasks.value.filter((t) => t.data.status === 'Done').length)
const percent = computed(() => (tasks.value.length ? Math.round((done.value / tasks.value.length) * 100) : 0))
const inProject = (task?: string) => !!task && tasks.value.some((t) => t.key === task)
const asks = computed(() => props.board.waiting.value.filter((a) => inProject(a.data.task)))
const decisions = computed(() => props.board.rows.decisions.value
  .filter((d) => d.data.project === here.value || inProject(d.data.task))
  .sort((a, b) => b.data.dateCreated.localeCompare(a.data.dateCreated)))
const updates = computed(() => props.board.rows.updates.value
  .filter((u) => u.data.project === here.value || inProject(u.data.task))
  .sort((a, b) => a.data.dateCreated.localeCompare(b.data.dateCreated)))

const STATUS = { Open: ['To do', 'slate'], Working: ['Working', 'sky'], 'Waiting on you': ['Asks you', 'amber'], Review: ['Review', 'violet'], Done: ['Done', 'green'] } as const
const status = (t: Row<Task>) => STATUS[column(t, props.board.waiting.value)]
const STAGE_TONE = { Idea: 'slate', Planning: 'amber', Building: 'rose', Finished: 'green' } as const

const agents = computed(() => {
  const seen = new Map<string, { name: string, last: string, doing?: string, mentions: number }>()
  const note = (name: string | undefined, when: string, doing?: string) => {
    if (!name || name === 'you') return
    const known = seen.get(name) ?? { name, last: when, mentions: 0 }
    seen.set(name, { ...known, last: known.last > when ? known.last : when, doing: doing ?? known.doing })
  }
  tasks.value.forEach((t) => note(t.data.claimedBy ?? (t.data.for !== 'you' ? t.data.for : undefined), t.data.dateModified ?? t.data.dateCreated,
    t.data.status === 'Claimed' ? t.data.name : t.data.status === 'Open' ? `Next: ${t.data.name}` : undefined))
  updates.value.forEach((u) => note(u.data.from, u.data.dateCreated))
  updates.value.filter((u) => u.data.to && !u.data.readAt).forEach((u) => { const a = seen.get(u.data.to!); if (a) a.mentions++ })
  return [...seen.values()].sort((a, b) => b.last.localeCompare(a.last))
})
const isLive = (last: string) => Date.now() - new Date(last).getTime() < 15 * 60000

// Attached: what the project and its tasks point to, described by a HEAD request each.
const attached = ref<Attachment[]>([])
watchEffect(async () => {
  const iris = [...new Set([...(project.value?.data.attachments ?? []), ...tasks.value.flatMap((t) => t.data.attachments ?? []),
    ...decisions.value.flatMap((d) => d.data.attachments ?? [])])]
  attached.value = await Promise.all(iris.map((iri) => props.board.describe(iri)))
})
const KIND_TONE = { Deck: 'rose', Document: 'sky', Photo: 'amber' } as const
const menuFor = ref<string>()
const attaching = ref(false)
const link = ref('')
function attach() {
  const iri = link.value.trim()
  if (!project.value || !/^https?:\/\//.test(iri)) return
  props.board.projects.update(project.value.key, {
    attachments: [...new Set([...(project.value.data.attachments ?? []), iri])], dateModified: new Date().toISOString(),
  })
  link.value = ''
  attaching.value = false
}
const detach = (iri: string) => project.value && props.board.projects.update(project.value.key, {
  attachments: (project.value.data.attachments ?? []).filter((a) => a !== iri), dateModified: new Date().toISOString(),
})
const download = async (a: Attachment) => { menuFor.value = undefined; await props.board.download(a).catch(() => undefined) }

// Updates: a line from you, and an @name mentions that agent so it sees it next time it checks in.
const writing = ref('')
function send() {
  const text = writing.value.trim()
  if (!text) return
  const to = /@([\w.-]+)/.exec(text)?.[1]
  props.board.updates.insert({ text, from: 'you', project: here.value, dateCreated: new Date().toISOString(), ...(to ? { to } : {}) })
  writing.value = ''
}

const making = ref<Making>()
const handing = ref(false)
const agentNames = computed(() => [...new Set(props.board.rows.tasks.value.flatMap((t) => [t.data.claimedBy, t.data.for]).filter((a): a is string => !!a && a !== 'you'))])
/** Hands an open task of yours to an agent, or to any agent that claims it. */
function hand(task: string, to: string) {
  props.board.tasks.update(task, { for: to || undefined, status: 'Open', claimedBy: undefined, dateModified: new Date().toISOString() })
  handing.value = false
}
const mine = computed(() => tasks.value.filter((t) => t.data.status === 'Open' && (!t.data.for || t.data.for === 'you')))
const since = computed(() => project.value && new Date(project.value.data.dateCreated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))
const when = (iso: string) => (isToday(iso) ? `today ${clock(iso)}` : ago(iso))
const outside = (event: MouseEvent) => {
  if (!(event.target as HTMLElement).closest('[data-menu]')) { menuFor.value = undefined; handing.value = false; lining.value = false }
}
addEventListener('click', outside)
onUnmounted(() => removeEventListener('click', outside))
// The board is the project's main view; the list keeps progress, decisions, attachments and updates together.
const view = ref<'board' | 'list'>('board')
// Lines this project uses: each is the persona's, so the same line can work on several projects.
const lines = computed(() => (project.value?.data.lines ?? []).map((k) => props.board.rows.lines.value.find((l) => l.key === k)).filter((l) => !!l))
const otherLines = computed(() => props.board.rows.lines.value.filter((l) => !project.value?.data.lines?.includes(l.key)))
const lining = ref(false)
function useLine(key: string) {
  if (!project.value) return
  props.board.projects.update(project.value.key, { lines: [...new Set([...(project.value.data.lines ?? []), key])], dateModified: new Date().toISOString() })
  lining.value = false
}
const speccing = ref(false)
const specLink = ref('')
function setSpec() {
  const iri = specLink.value.trim()
  if (!project.value || !/^https?:\/\//.test(iri)) return
  props.board.projects.update(project.value.key, { spec: iri, dateModified: new Date().toISOString() })
  speccing.value = false
}
const specTitle = ref('')
watchEffect(async () => { const s = project.value?.data.spec; specTitle.value = s ? (await props.board.describe(s)).title : '' })
const settles = (ask?: string) => props.board.rows.asks.value.find((a) => a.key === ask)
</script>

<template>
  <div v-if="project" class="project">
    <a class="ghost pillbtn back" href="#/projects" aria-label="Back to projects"><span class="arrow" aria-hidden="true">←</span><span class="word">Projects</span></a>
    <div class="meta">
      <span class="badge" :class="`t-${STAGE_TONE[project.data.stage ?? 'Idea']}`">{{ project.data.stage ?? 'Idea' }}</span>
      <span class="muted">{{ project.data.name }} · since {{ since }}</span>
    </div>
    <h1>{{ project.data.name }}</h1>
    <p v-if="project.data.description" class="lede">{{ project.data.description }}</p>

    <div class="toolbar">
      <nav class="segment" aria-label="View">
        <button type="button" :aria-pressed="view === 'board'" @click="view = 'board'">Board</button>
        <button type="button" :aria-pressed="view === 'list'" @click="view = 'list'">List</button>
      </nav>
      <span class="lines-label muted">Lines</span>
      <a v-for="l in lines" :key="l.key" class="line-chip" :href="`#/line/${encodeURIComponent(l.key)}`"><span aria-hidden="true">≡</span>{{ l.data.name }}</a>
      <div style="position: relative" data-menu>
        <button class="ghost pillbtn" type="button" :aria-expanded="lining" @click.stop="lining = !lining">＋ Use a line</button>
        <div v-if="lining" class="menu glass" role="menu" style="left: 0; right: auto">
          <p class="label">Your lines. The same line can work on several projects.</p>
          <button v-for="l in otherLines" :key="l.key" role="menuitem" type="button" @click="useLine(l.key)"><span class="grow"><b>{{ l.data.name }}</b><small>{{ l.data.purpose }}</small></span></button>
          <a role="menuitem" href="#/lines/new"><span class="grow"><b>＋ Start a line</b><small>Name the work, how it is done and how you check it</small></span></a>
        </div>
      </div>
      <span class="grow"></span>
      <span class="spec">
        <span class="muted">Spec</span>
         <a v-if="safeLink(project.data.spec) && !speccing" :href="safeLink(project.data.spec)" target="_blank" rel="noopener">{{ specTitle || 'Open' }}</a>
        <form v-if="speccing" class="spec-form" @submit.prevent="setSpec"><input v-model="specLink" class="field" type="url" required placeholder="Address of the spec document" aria-label="Spec address" /><button class="primary pillbtn" type="submit">Set</button></form>
        <button v-else class="link muted" type="button" @click="speccing = true; specLink = project.data.spec ?? ''">{{ project.data.spec ? 'Change' : 'Add the spec' }}</button>
      </span>
    </div>
    <p v-if="view === 'board'" class="hint muted">Every task here is done through one line. Agents read the spec and the line's context first.</p>
    <TaskBoard v-if="view === 'board'" :board="board" :tasks="tasks" @add="making = { task: project.key }" />

    <div v-else class="split">
      <div class="main">
        <section class="card glass progress">
          <span><b>Progress</b><small class="muted">{{ done }} of {{ tasks.length }} tasks done</small></span>
          <span class="bar-track"><span :style="{ width: `${percent}%`, background: 'var(--primary)' }"></span></span>
          <span class="percent">{{ percent }}%</span>
        </section>

        <section v-if="asks.length" class="card">
          <header class="section"><h2>Asks for you</h2></header>
          <div class="rows"><div v-for="a in asks" :key="a.key" class="row"><AskCard class="grow" :board="board" :ask="a" compact /></div></div>
        </section>

        <section class="card">
          <header class="section head">
            <h2>Tasks</h2>
            <div style="position: relative" data-menu>
              <button class="primary pillbtn" type="button" :aria-expanded="handing" @click.stop="handing = !handing">✦ Hand to an agent</button>
              <div v-if="handing" class="menu glass" role="menu">
                <p class="label">{{ mine.length ? 'Pick a task, then who takes it' : 'Add a task first, then hand it on' }}</p>
                <template v-for="t in mine" :key="t.key">
                  <button role="menuitem" type="button" @click="hand(t.key, '')"><span class="grow"><b>{{ t.data.name }}</b><small>Any agent can claim it</small></span></button>
                  <button v-for="a in agentNames" :key="a" role="menuitem" type="button" class="sub" @click="hand(t.key, a)">
                    <span class="face" :style="{ background: colour(a) }"></span><span class="grow"><small>For <span class="mono">{{ a }}</span></small></span>
                  </button>
                </template>
                <button role="menuitem" type="button" @click="handing = false; making = { task: project.key }"><span class="grow"><b>＋ New task</b><small>In {{ project.data.name }}</small></span></button>
              </div>
            </div>
          </header>
          <div class="rows">
            <div v-for="t in tasks" :key="t.key" class="row line">
              <span class="face" :style="{ background: colour(t.data.claimedBy ?? t.data.for ?? 'you') }"></span>
              <span class="grow" :class="{ muted: t.data.status === 'Done' }">{{ t.data.name }}</span>
              <span v-if="t.data.command" class="cmd">{{ t.data.command }}</span>
              <span class="badge" :class="`t-${status(t)[1]}`">{{ status(t)[0] }}</span>
            </div>
            <p v-if="!tasks.length" class="empty">No tasks yet. Add one for you, or hand it to an agent.</p>
          </div>
        </section>

        <section class="card">
          <header class="section head"><h2>Decisions</h2><button class="ghost pillbtn" type="button" @click="making = { decision: project.key }">Record a decision</button></header>
          <div class="rows">
            <div v-for="d in decisions" :key="d.key" class="row" style="align-items: flex-start">
              <span class="check">✓</span>
              <span class="grow">
                <span>{{ d.data.text }}</span>
                <small v-if="d.data.because" class="block muted-fg">{{ d.data.because }}</small>
                <small class="block muted">{{ [d.data.decidedBy, settles(d.data.ask) && `settles ${settles(d.data.ask)!.data.from}'s ask`, when(d.data.dateCreated)].filter(Boolean).join(' · ') }}</small>
              </span>
            </div>
            <p v-if="!decisions.length" class="empty">What you decide here is kept with the project, so every agent works from it.</p>
          </div>
        </section>

        <section class="card">
          <header class="section head"><h2>Attached</h2><button class="ghost pillbtn" type="button" @click="attaching = !attaching">Attach</button></header>
          <form v-if="attaching" class="row" @submit.prevent="attach">
            <input v-model="link" class="field grow" type="url" required placeholder="Address of a deck, document or photo in your Hypersona" aria-label="Address to attach" />
            <button class="primary" type="submit">Attach</button>
          </form>
          <div class="rows">
            <div v-for="a in attached" :key="a.iri" class="row">
              <span class="icon" :class="`t-${a.kind ? KIND_TONE[a.kind] : 'slate'}`">{{ (a.kind ?? 'File')[0] }}</span>
              <span class="grow"><span>{{ a.title }}</span><small class="block muted">{{ a.kind ?? 'File' }}{{ openWith(a)[0] ? ` · in ${openWith(a)[0].name}` : '' }}</small></span>
              <div style="position: relative" data-menu>
                <button class="primary pillbtn" type="button" :aria-expanded="menuFor === a.iri" @click.stop="menuFor = menuFor === a.iri ? undefined : a.iri">Open ▾</button>
                <div v-if="menuFor === a.iri" class="menu glass" role="menu">
                  <p class="label">Open with</p>
                  <a v-for="(app, i) in openWith(a)" :key="app.name" role="menuitem" :href="app.href" target="_blank" rel="noopener">
                    <span class="grow"><b>{{ app.name }}</b><small>{{ app.line }}</small></span><span v-if="i === 0" aria-label="default">✓</span>
                  </a>
                  <button role="menuitem" type="button" @click="download(a)"><span class="grow"><b>Download</b><small>The file itself</small></span></button>
                  <button v-if="project.data.attachments?.includes(a.iri)" role="menuitem" type="button" @click="detach(a.iri); menuFor = undefined"><span class="grow"><b>Take off the project</b><small>The file stays in your Hypersona</small></span></button>
                </div>
              </div>
            </div>
            <p class="note muted">Attached things stay where they are in your Hypersona. Any app you allowed for their kind can open them.</p>
          </div>
        </section>
      </div>

      <aside>
        <section class="card glass">
          <header class="section"><h2>Agents on this project</h2></header>
          <div class="rows">
            <div v-for="a in agents" :key="a.name" class="row">
              <span class="face" :style="{ background: colour(a.name) }"></span>
              <span class="grow"><span class="mono" style="font-size: 13px">{{ a.name }}</span><small class="block muted">{{ [a.doing, a.mentions ? `${a.mentions} unread mention${a.mentions === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') || `Last seen ${ago(a.last)}` }}</small></span>
              <span class="badge" :class="isLive(a.last) ? 't-green' : 't-slate'">{{ isLive(a.last) ? 'Live' : 'Idle' }}</span>
            </div>
            <p v-if="!agents.length" class="empty">No agent has picked up work here yet.</p>
          </div>
        </section>
        <section class="card">
          <header class="section"><h2>Updates</h2></header>
          <div class="rows updates">
            <div v-for="u in updates" :key="u.key" class="update">
              <span class="face" :style="{ background: colour(u.data.from) }"></span>
              <span class="grow"><span class="mono">{{ u.data.from }}</span> <span class="muted mono">{{ isToday(u.data.dateCreated) ? clock(u.data.dateCreated) : ago(u.data.dateCreated) }}</span><br />{{ u.data.text }}</span>
            </div>
            <p v-if="!updates.length" class="empty">Agents post here as they work.</p>
          </div>
          <form class="sendbox" @submit.prevent="send">
            <input v-model="writing" placeholder="Write an update or @ an agent" aria-label="Write an update" />
            <button class="primary pillbtn" type="submit">Send</button>
          </form>
          <p class="note muted">A mention waits in that agent's queue until it next checks in.</p>
        </section>
      </aside>
    </div>
    <Compose v-if="making" :board="board" :what="making" @close="making = undefined" />
  </div>
  <div v-else class="empty" style="margin-top: 80px">
    <p>This project is not in this persona.</p>
    <a class="ghost pillbtn" href="#/projects">Back to projects</a>
  </div>
</template>

<style scoped>
.project { max-width: 1320px; margin: 0 auto; }
.split { max-width: 1040px; }
.back { display: inline-flex; align-items: center; margin-top: 30px; text-decoration: none; color: var(--fg); height: 34px; }
.meta { display: flex; gap: 10px; align-items: center; margin: 22px 0 4px; font-size: 13.5px; }
.toolbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }
.lines-label { font-size: 12.5px; margin-left: 10px; }
.line-chip { display: inline-flex; gap: 5px; align-items: center; height: 26px; padding: 0 10px; border-radius: 999px; background: var(--sky-soft); color: var(--sky); font-size: 12.5px; font-weight: 500; text-decoration: none; }
.spec { display: inline-flex; gap: 8px; align-items: center; font-size: 13px; }
.spec a { color: var(--fg); font-size: 12.5px; }
.spec-form { display: flex; gap: 6px; }
.spec-form .field { height: 30px; width: 260px; }
.hint { font-size: 13px; margin: 0 0 20px; }
.split { display: grid; grid-template-columns: minmax(0, 1fr) 380px; gap: 32px; align-items: start; }
.main, aside { display: grid; gap: 24px; }
.head { display: flex; justify-content: space-between; align-items: center; }
.progress { display: grid; grid-template-columns: 180px 1fr auto; gap: 28px; align-items: center; padding: 22px 24px; }
.progress b { display: block; font-weight: 500; }
.progress small { font-size: 12.5px; }
.percent { font-size: 30px; font-weight: 500; letter-spacing: -0.02em; }
.line + .line, .rows > .row + .row { border-top: 1px solid var(--line); }
.block { display: block; font-size: 12.5px; }
.muted-fg { color: var(--fg); opacity: 0.75; }
.check { width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; background: var(--green-soft); color: var(--green); flex: none; }
.note { font-size: 12.5px; margin: 0; padding: 12px 24px 18px; }
.updates { padding: 0 24px; gap: 18px; display: grid; }
.update { display: flex; gap: 10px; align-items: flex-start; font-size: 14px; }
.update .face { margin-top: 2px; }
.sendbox { display: flex; gap: 8px; align-items: center; margin: 18px 24px 0; padding: 6px 6px 6px 14px; border: 1px solid var(--line); border-radius: 16px; background: var(--card); }
.sendbox input { flex: 1; border: 0; outline: 0; background: none; font-size: 14px; min-width: 0; }
.menu .sub { padding-left: 28px; }
.menu a { display: flex; gap: 10px; align-items: center; text-decoration: none; color: inherit; }
@media (max-width: 1100px) { .split { grid-template-columns: 1fr; } }
@media (max-width: 760px) {
  .back { width: 34px; padding: 0; justify-content: center; background: var(--primary); color: var(--on-primary); border: 0; border-radius: 10px; }
  .back .word { display: none; }
}
.back .arrow { display: none; }
@media (max-width: 760px) { .back .arrow { display: inline; } }
@media (max-width: 760px) { .progress { grid-template-columns: 1fr auto; } .progress .bar-track { grid-column: 1 / -1; grid-row: 2; } }
</style>
