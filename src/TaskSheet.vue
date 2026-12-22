<script setup lang="ts">
// A card opened beside its project's board: the task's line, agent, context and result, then its activity in order
// (runs, comments and reviews), and the review at the bottom while a result waits for one.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue'
import { MOVES, canMoveTo, moved, type MoveTo } from './moves'
import { clock, colour, column, commentsOn, lineOf, passes, review, runsOf, safeLink, type Attachment, type Board, type Task, memoryText } from './store'

const props = defineProps<{ board: Board, task: Row<Task> }>()
const emit = defineEmits<{ close: [] }>()
const project = computed(() => props.board.rows.projects.value.find((p) => p.key === props.task.data.project))
const line = computed(() => lineOf(props.board, props.task.data.line))
const runs = computed(() => runsOf(props.board, props.task.key))
const run = computed(() => runs.value.at(-1))
const link = computed(() => safeLink(run.value?.data.link))
const agent = computed(() => run.value?.data.agent ?? props.task.data.claimedBy ?? props.task.data.for)
const where = computed(() => column(props.task, props.board.waiting.value))
/** The same moves as dragging a card, for touch and the keyboard. An ask or a result waits for its own answer instead. */
const move = (to: MoveTo) => { if (to !== where.value) props.board.tasks.update(props.task.key, moved(to)) }
const checks = computed(() => line.value?.data.checks ?? [])
const tab = ref<'activity' | 'how' | 'attached'>('activity')

// Context: the line's references and the project's spec, described by a HEAD request each.
const context = ref<Attachment[]>([])
watchEffect(async () => {
  const iris = [...new Set([project.value?.data.spec, ...(line.value?.data.context ?? [])].filter((i): i is string => !!i))]
  context.value = await Promise.all(iris.map((iri) => props.board.describe(iri)))
})
const attached = ref<Attachment[]>([])
watchEffect(async () => { attached.value = await Promise.all((props.task.data.attachments ?? []).map((iri) => props.board.describe(iri))) })
const memoryTitle = (a: Attachment) => {
  const m = props.board.rows.memories.value.find((r) => r.key === a.iri)
  return m ? memoryText(m.data.body).title.slice(0, 32) : a.title
}

type Entry = { at: string, kind: 'event' | 'run' | 'comment', who: string, text: string, key: string, tag?: [string, string], extra?: { passed: number, total: number }, link?: string }
const sentBack = computed(() => new Map(props.board.rows.reviews.value.filter((r) => r.data.task === props.task.key).map((r) => [r.data.comment ?? r.key, r])))
const activity = computed<Entry[]>(() => {
  const t = props.task.data
  const out: Entry[] = [{ at: t.dateCreated, kind: 'event', who: t.from, key: 'made', text: t.from === 'you' ? `You added this${t.description ? `: ${t.description}` : ''}` : `${t.from} added this` }]
  runs.value.forEach((r, i) => {
    if (i === 0) out.push({ at: r.data.started, kind: 'event', who: r.data.agent, key: `took-${r.key}`, text: `${r.data.agent} took it${line.value ? ' from the line' : ''}` })
    if (r.data.outcome !== 'Running' || r.data.summary) {
      out.push({ at: r.data.ended ?? r.data.started, kind: 'run', who: r.data.agent, key: r.key, text: r.data.summary ?? 'Working on it.',
        tag: [`Run ${i + 1}`, r.data.outcome === 'Failed' ? 'rose' : 'amber'], extra: checks.value.length ? passes(r, line.value) : undefined, link: safeLink(r.data.link) })
    }
  })
  for (const c of commentsOn(props.board, props.task.key)) {
    const verdict = sentBack.value.get(c.key)?.data.verdict
    out.push({ at: c.data.dateCreated, kind: 'comment', who: c.data.from, key: c.key, text: c.data.text, tag: verdict === 'SentBack' ? ['Sent back', 'rose'] : undefined })
  }
  for (const r of props.board.rows.reviews.value.filter((r) => r.data.task === props.task.key && r.data.verdict === 'Approved')) {
    out.push({ at: r.data.dateCreated, kind: 'event', who: 'you', key: r.key, text: 'You approved the result' })
  }
  return out.sort((a, b) => a.at.localeCompare(b.at))
})

const ticked = ref<string[]>([])
watch(run, (r) => { ticked.value = (r?.data.checksPassed ?? []).filter((c) => checks.value.includes(c)) }, { immediate: true })
const note = ref('')
function decide(verdict: 'Approved' | 'SentBack') {
  if (!run.value) return
  review(props.board, props.task, run.value, verdict, ticked.value, note.value)
  note.value = ''
}
const linkLabel = (url: string) => { const pr = /\/pull\/(\d+)/.exec(url)?.[1]; return pr ? `#${pr}` : url.replace(/^https?:\/\//, '').slice(0, 40) }
const isGitHub = (url: string) => /^https:\/\/(www\.)?github\.com\//.test(url)
const key = (e: KeyboardEvent) => { if (e.key === 'Escape') emit('close') }
// The card opens at the end of the page, so the focus moves into it: Tab reaches its status next.
const closeButton = ref<HTMLButtonElement>()
onMounted(() => { addEventListener('keydown', key); closeButton.value?.focus({ preventScroll: true }) })
onUnmounted(() => removeEventListener('keydown', key))
const KIND_ICON: Record<string, string> = { Document: '▤', Deck: '▭', Photo: '◐' }
</script>

<template>
  <aside class="sheet" role="dialog" aria-modal="false" :aria-label="task.data.name">
    <header class="head">
      <div class="crumbs">
        <span class="muted">{{ project?.data.name ?? 'No project' }}</span><span class="chev" aria-hidden="true">›</span>
        <span :class="where === 'Review' ? 'review' : 'muted'">{{ where === 'Open' ? 'To do' : where }}</span>
        <span class="grow"></span>
        <button ref="closeButton" class="close" type="button" aria-label="Close" @click="emit('close')">✕</button>
      </div>
      <h2>{{ task.data.name }}</h2>
      <dl class="props">
        <template v-if="canMoveTo(where)">
          <dt class="status-label">Status</dt>
          <dd class="status-row">
            <fieldset class="segment light status">
              <legend class="sr-only">Status</legend>
              <button v-for="m in MOVES" :key="m.to" type="button" :aria-pressed="where === m.to" @click="move(m.to)"><i :style="{ background: m.dot }"></i>{{ m.label }}</button>
            </fieldset>
          </dd>
        </template>
        <template v-if="line"><dt>Line</dt><dd><a class="line-chip" :href="`#/line/${encodeURIComponent(line.key)}`">≡ {{ line.data.name }}</a><span class="muted">version {{ line.data.revision ?? 1 }}</span></dd></template>
        <template v-if="agent"><dt>Agent</dt><dd><span class="face" :style="{ background: colour(agent) }"></span><span class="mono">{{ agent }}</span></dd></template>
        <template v-if="task.data.description"><dt>About</dt><dd>{{ task.data.description }}</dd></template>
        <template v-if="context.length"><dt>Context</dt><dd class="wrap"><span v-for="c in context" :key="c.iri" class="ref"><span aria-hidden="true">{{ KIND_ICON[c.kind ?? ''] ?? '◇' }}</span>{{ memoryTitle(c) }}</span></dd></template>
        <template v-if="link"><dt>Result</dt><dd><a class="result-link" :href="link" target="_blank" rel="noopener"><span class="mono">{{ linkLabel(link) }}</span><span class="open">{{ isGitHub(link) ? 'Open with GitHub' : 'Open' }}</span></a></dd></template>
      </dl>
    </header>
    <nav class="tabs-row" aria-label="Card">
      <button type="button" :aria-pressed="tab === 'activity'" @click="tab = 'activity'">Activity</button>
      <button v-if="line" type="button" :aria-pressed="tab === 'how'" @click="tab = 'how'">How it is done</button>
      <button type="button" :aria-pressed="tab === 'attached'" @click="tab = 'attached'">Attachments {{ attached.length || '' }}</button>
    </nav>
    <div class="body">
      <template v-if="tab === 'activity'">
        <div v-for="e in activity" :key="e.key" :class="e.kind === 'event' ? 'event' : 'entry'">
          <template v-if="e.kind === 'event'">
            <span class="face small" :class="{ me: e.who === 'you' }" :style="e.who === 'you' ? {} : { background: colour(e.who) }">{{ e.who === 'you' ? board.name[0] : '' }}</span>
            <span class="grow muted">{{ e.text }}</span><span class="time">{{ clock(e.at) }}</span>
          </template>
          <template v-else>
            <span class="face" :class="{ me: e.who === 'you' }" :style="e.who === 'you' ? {} : { background: colour(e.who) }">{{ e.who === 'you' ? board.name[0] : '' }}</span>
            <span class="grow">
              <span class="meta"><b :class="{ mono: e.who !== 'you' }">{{ e.who === 'you' ? 'You' : e.who }}</b><span v-if="e.tag" class="badge" :class="`t-${e.tag[1]}`">{{ e.tag[0] }}</span><span class="grow"></span><span class="time">{{ clock(e.at) }}</span></span>
              <span class="bubble" :class="{ mine: e.who === 'you' }">
                <span>{{ e.text }}</span>
                <small v-if="e.extra" :class="e.extra.passed === e.extra.total ? 'ok' : 'bad'">{{ e.extra.passed === e.extra.total ? '✓' : '✕' }} {{ e.extra.passed }} of {{ e.extra.total }} checks from the line pass</small>
              </span>
            </span>
          </template>
        </div>
      </template>
      <div v-else-if="tab === 'how' && line" class="how">
        <p v-if="line.data.purpose" class="muted">{{ line.data.purpose }}</p>
        <pre>{{ line.data.instructions ?? 'No steps written yet.' }}</pre>
      </div>
      <div v-else class="how">
        <p v-for="a in attached" :key="a.iri">{{ a.title }} <span class="muted">· {{ a.kind ?? 'File' }}</span></p>
        <p v-if="!attached.length" class="muted">Nothing attached to this task.</p>
      </div>
    </div>
    <footer v-if="task.data.status === 'Review' && run" class="dock">
      <div class="dock-head"><b>Your review</b><span class="muted">the line asks you to confirm</span></div>
      <div v-if="checks.length" class="ticks"><span class="muted">Checks from the line</span>
        <label v-for="c in checks" :key="c"><input v-model="ticked" type="checkbox" :value="c" />{{ c }}</label>
      </div>
      <div class="composer">
        <input v-model="note" :placeholder="`Comment for ${run.data.agent}…`" :aria-label="`Comment for ${run.data.agent}`" />
        <button class="ghost pillbtn" type="button" @click="decide('SentBack')">Send back</button>
        <button class="primary pillbtn" type="button" @click="decide('Approved')">Approve</button>
      </div>
    </footer>
  </aside>
</template>

<style scoped>
.sheet { position: fixed; z-index: 30; top: 88px; right: 24px; bottom: 24px; width: min(580px, calc(100vw - 48px)); display: flex; flex-direction: column;
  background: var(--card); border: 1px solid var(--line); border-radius: 22px; box-shadow: 0 18px 48px rgb(41 31 97 / 0.16); overflow: hidden; }
.head { padding: 20px 28px 16px; display: grid; gap: 12px; }
.crumbs { display: flex; gap: 6px; align-items: center; font-size: 12.5px; font-weight: 500; }
.chev { color: #a39fb2; }
.review { color: var(--sky); }
.status { margin: 0; min-width: 0; background: var(--soft); border: 0; padding: 3px; border-radius: 12px; }
.status button { font-size: 12.5px; height: 28px; gap: 7px; justify-content: center; }
.status i { width: 7px; height: 7px; border-radius: 50%; opacity: 0.45; }
.status [aria-pressed='true'] i { opacity: 1; }
.close { border: 0; background: none; font-size: 15px; color: var(--muted); cursor: pointer; padding: 2px 4px; }
h2 { font: 400 30px/1.15 var(--serif); margin: 0; }
.props { display: grid; grid-template-columns: 84px 1fr; gap: 10px 10px; margin: 4px 0 0; font-size: 12.5px; align-items: center; }
.props dt { color: var(--muted); }
.props dd { margin: 0; display: flex; gap: 6px; align-items: center; min-width: 0; }
.props .wrap { flex-wrap: wrap; }
.props .face { width: 18px; height: 18px; }
.line-chip { display: inline-flex; gap: 5px; align-items: center; height: 20px; padding: 0 8px; border-radius: 999px; background: var(--sky-soft); color: var(--sky); font-size: 11.5px; font-weight: 500; text-decoration: none; }
.ref { display: inline-flex; gap: 5px; align-items: center; height: 20px; padding: 0 8px; border-radius: 999px; background: var(--soft); font-size: 11.5px; font-weight: 500; white-space: nowrap; }
.ref span { color: var(--muted); }
.result-link { display: inline-flex; gap: 8px; align-items: center; padding: 3px 8px; border: 1px solid var(--line); border-radius: 8px; text-decoration: none; }
.result-link .open { color: var(--sky); font-weight: 500; font-size: 11.5px; }
.tabs-row { display: flex; gap: 18px; padding: 0 28px; border-bottom: 1px solid #efedf3; }
.tabs-row button { border: 0; background: none; padding: 8px 0 9px; color: var(--muted); font-size: 13px; cursor: pointer; border-bottom: 2px solid transparent; }
.tabs-row [aria-pressed='true'] { color: var(--fg); font-weight: 600; border-color: var(--primary); }
.body { flex: 1; overflow: auto; padding: 28px; display: grid; gap: 30px; align-content: start; }
.event { display: flex; gap: 8px; align-items: center; font-size: 12.5px; }
.entry { display: flex; gap: 10px; align-items: flex-start; }
.face.small { width: 20px; height: 20px; }
.entry .face { width: 26px; height: 26px; }
.face.me { background: #d9d3f2; color: var(--primary); font-size: 11px; font-weight: 600; }
.face.me::before, .face.me::after { display: none; }
.time { color: var(--muted); font-size: 12px; }
.meta { display: flex; gap: 6px; align-items: center; font-size: 12.5px; margin-bottom: 8px; }
.meta b { font-weight: 600; }
.meta b.mono { font-weight: 400; }
.bubble { display: grid; gap: 10px; padding: 14px 16px; border-radius: 12px; background: #f8f7fa; font-size: 13.5px; line-height: 1.55; }
.bubble.mine { background: var(--violet-soft); }
.bubble small { font-size: 12px; font-weight: 500; }
.ok { color: var(--green); } .bad { color: #c92a2a; }
.how pre { white-space: pre-wrap; font: 13.5px/1.6 var(--sans); margin: 0; }
.how p { margin: 0; }
.dock { border-top: 1px solid #efedf3; background: #fcfbfe; padding: 16px 28px 20px; display: grid; gap: 12px; }
.dock-head { display: flex; gap: 8px; align-items: baseline; font-size: 12.5px; }
.dock-head b { font-size: 14px; }
.ticks { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; font-size: 12.5px; }
.ticks label { display: inline-flex; gap: 6px; align-items: center; cursor: pointer; }
.ticks input { accent-color: var(--primary); margin: 0; }
.composer { display: flex; gap: 8px; align-items: center; padding: 6px 6px 6px 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--card); }
.composer input { flex: 1; border: 0; outline: 0; background: none; font-size: 13.5px; min-width: 0; }
@media (max-width: 760px) {
  /* On a phone the whole card scrolls as one page, the review last, so the activity is not squeezed. */
  .sheet { inset: 0; width: auto; border-radius: 0; top: 0; padding-top: env(safe-area-inset-top); z-index: 40; display: block; overflow-y: auto; }
  .body { overflow: visible; }
  .dock { padding-bottom: calc(env(safe-area-inset-bottom) + 24px); }
  .ticks { flex-direction: column; align-items: flex-start; gap: 10px; }
  .head, .body, .dock { padding-left: 18px; padding-right: 18px; }
  .tabs-row { padding: 0 18px; }
  /* The three states fill the row, each wide enough for a thumb. */
  .status-label { display: none; }
  .status-row { grid-column: 1 / -1; }
  .status { flex: 1; }
  .status button { flex: 1; height: 44px; font-size: 14px; }
  .composer { flex-wrap: wrap; }
  .composer input { width: 100%; flex-basis: 100%; padding: 6px 0; }
  .composer .pillbtn { flex: 1; justify-content: center; height: 40px; }
}
</style>
