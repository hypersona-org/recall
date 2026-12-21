<script setup lang="ts">
// One result waiting for the person's review, as Today shows it: where it comes from, what the agent did, the line's
// checks to tick, and the comments with the agent. Approve finishes the task; Send back posts the comment and gives the
// task back to the agent for its next run.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref, watch } from 'vue'
import { clock, colour, commentsOn, lastRun, lineOf, review, runsOf, safeLink, type Board, type Task } from './store'

const props = defineProps<{ board: Board, task: Row<Task>, open?: boolean }>()
const emit = defineEmits<{ expand: [] }>()
const run = computed(() => lastRun(props.board, props.task.key))
const link = computed(() => safeLink(run.value?.data.link))
const runs = computed(() => runsOf(props.board, props.task.key))
const line = computed(() => lineOf(props.board, props.task.data.line))
const project = computed(() => props.board.rows.projects.value.find((p) => p.key === props.task.data.project))
const checks = computed(() => line.value?.data.checks ?? [])
const said = computed(() => new Set(run.value?.data.checksPassed ?? []))
const ticked = ref<string[]>([])
watch(run, (r) => { ticked.value = [...(r?.data.checksPassed ?? [])].filter((c) => checks.value.includes(c)) }, { immediate: true })
const comments = computed(() => commentsOn(props.board, props.task.key))
const sentBack = computed(() => new Set(props.board.rows.reviews.value.filter((r) => r.data.verdict === 'SentBack' && r.data.comment).map((r) => r.data.comment!)))
const runAt = (iso: string) => runs.value.findIndex((r) => r.data.started <= iso && (!r.data.ended || r.data.ended >= iso)) + 1
const note = ref('')
const nth = computed(() => runs.value.length)
const passing = computed(() => checks.value.filter((c) => said.value.has(c)).length)
function decide(verdict: 'Approved' | 'SentBack') {
  if (!run.value) return
  review(props.board, props.task, run.value, verdict, ticked.value, note.value)
  note.value = ''
}
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }
const linkLabel = (url: string) => {
  const pr = /\/pull\/(\d+)/.exec(url)?.[1]
  return pr ? `#${pr}` : url.replace(/^https?:\/\//, '').slice(0, 48)
}
const openWithName = (url: string) => (host(url) === 'github.com' ? 'Open with GitHub' : `Open on ${host(url)}`)
</script>

<template>
  <article v-if="run" class="card result" :class="{ compact: !open }">
    <header class="top">
      <div class="crumbs">
        <a v-if="project" class="muted" :href="`#/project/${encodeURIComponent(project.key)}`">{{ project.data.name }}</a>
        <span v-if="project && line" class="chev" aria-hidden="true">›</span>
        <a v-if="line" class="line-chip" :href="`#/line/${encodeURIComponent(line.key)}`"><span aria-hidden="true">≡</span>{{ line.data.name }}</a>
        <span class="grow"></span>
        <span v-if="open" class="badge t-sky">Review</span>
        <span class="muted small">since {{ clock(run.data.ended ?? run.data.started) }}</span>
      </div>
      <div class="title-row">
        <span class="grow">
          <h3>{{ task.data.name }}</h3>
          <span class="who"><span class="face" :style="{ background: colour(run.data.agent) }"></span><span class="mono">{{ run.data.agent }}</span>
            <span class="muted">· run {{ nth }}{{ open && comments.some((c) => sentBack.has(c.key)) ? ', after your comment' : '' }}{{ !open && checks.length ? ` · ${passing} of ${checks.length} checks pass` : '' }}{{ !open ? ` · ${comments.length ? `${comments.length} comment${comments.length === 1 ? '' : 's'}` : 'no comments'}` : '' }}</span></span>
        </span>
        <button v-if="!open" class="ghost pillbtn" type="button" @click="emit('expand')">Review</button>
      </div>
    </header>
    <template v-if="open">
      <section class="part">
        <h4>What {{ run.data.agent }} did</h4>
        <p class="summary">{{ run.data.summary ?? 'The agent left no summary.' }}</p>
        <a v-if="link" class="result-link" :href="link" target="_blank" rel="noopener">
          <span class="mono">{{ linkLabel(link) }}</span><span class="open">{{ openWithName(link) }}</span>
        </a>
      </section>
      <section v-if="checks.length" class="part">
        <h4>Checks from the line <span>set on {{ line?.data.name }} · tick what you confirm</span></h4>
        <label v-for="c in checks" :key="c" class="check">
          <input v-model="ticked" type="checkbox" :value="c" />
          <span class="grow">{{ c }}</span>
          <small :class="said.has(c) ? 'muted' : 'warn'">{{ said.has(c) ? 'agent says it passes' : 'agent did not tick this' }}</small>
        </label>
      </section>
      <section class="part talk">
        <h4>Comments <span>{{ comments.length }} · the agent reads these on its next run</span></h4>
        <div v-for="c in comments" :key="c.key" class="comment">
          <span class="face" :class="{ me: c.data.from === 'you' }" :style="c.data.from === 'you' ? {} : { background: colour(c.data.from) }">{{ c.data.from === 'you' ? board.name[0] : '' }}</span>
          <span class="grow">
            <span class="meta"><b :class="{ mono: c.data.from !== 'you' }">{{ c.data.from === 'you' ? 'You' : c.data.from }}</b>
              <span class="muted">{{ clock(c.data.dateCreated) }}{{ sentBack.has(c.key) ? ` · sent back run ${runAt(c.data.dateCreated) || nth - 1}` : c.data.from !== 'you' && runAt(c.data.dateCreated) ? ` · run ${runAt(c.data.dateCreated)}` : '' }}</span></span>
            <p class="bubble" :class="{ mine: c.data.from === 'you' }">{{ c.data.text }}</p>
          </span>
        </div>
        <label class="composer">
          <span aria-hidden="true">💬</span>
          <input v-model="note" :placeholder="`Comment for ${run.data.agent}`" :aria-label="`Comment for ${run.data.agent}`" />
        </label>
        <div class="actions">
          <span class="muted small">Send back posts your comment and starts run {{ nth + 1 }}.</span>
          <span class="grow"></span>
          <button class="ghost pillbtn" type="button" @click="decide('SentBack')">Send back</button>
          <button class="primary pillbtn" type="button" @click="decide('Approved')">Approve</button>
        </div>
      </section>
    </template>
  </article>
</template>

<style scoped>
.result { overflow: hidden; }
.top { padding: 22px 28px 20px; display: grid; gap: 10px; }
.compact .top { padding: 18px 24px; gap: 8px; }
.crumbs { display: flex; gap: 8px; align-items: center; font-size: 12.5px; }
.crumbs a { text-decoration: none; }
.chev { color: #a39fb2; }
.line-chip { white-space: nowrap; display: inline-flex; gap: 5px; align-items: center; height: 20px; padding: 0 8px; border-radius: 999px; background: var(--sky-soft); color: var(--sky); font-size: 11.5px; font-weight: 500; }
.small { font-size: 12px; }
.title-row { display: flex; gap: 12px; align-items: center; }
h3 { font: 400 32px/1.15 var(--serif); margin: 0 0 8px; letter-spacing: -0.01em; }
.compact h3 { font-size: 22px; margin-bottom: 4px; }
.who { display: flex; gap: 8px; align-items: center; font-size: 12.5px; }
.who .face { width: 20px; height: 20px; }
.part { border-top: 1px solid #efedf3; padding: 22px 28px; display: grid; gap: 12px; }
h4 { margin: 0; font-size: 11.5px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }
h4 span { text-transform: none; letter-spacing: 0; font-weight: 400; color: var(--muted); margin-left: 6px; font-size: 12px; }
.summary { margin: 0; font-size: 14.5px; line-height: 1.6; }
.result-link { display: inline-flex; gap: 8px; align-items: center; width: fit-content; padding: 6px 10px; border: 1px solid var(--line); border-radius: 8px; text-decoration: none; }
.result-link .open { color: var(--sky); font-weight: 500; font-size: 12px; }
.check { display: flex; gap: 10px; align-items: center; font-size: 14px; cursor: pointer; }
.check input { width: 18px; height: 18px; accent-color: var(--primary); margin: 0; }
.check small { font-size: 12px; }
.warn { color: var(--amber); }
.talk { background: #fcfbfe; gap: 22px; padding: 24px 28px; }
.comment { display: flex; gap: 12px; align-items: flex-start; }
.comment .face { width: 26px; height: 26px; }
.face.me { background: #d9d3f2; color: var(--primary); font-size: 12px; font-weight: 600; }
.face.me::before, .face.me::after { display: none; }
.meta { display: flex; gap: 8px; align-items: baseline; font-size: 12.5px; margin-bottom: 8px; }
.meta b { font-weight: 600; }
.meta b.mono { font-weight: 400; }
.bubble { margin: 0; padding: 14px 16px; border-radius: 12px; background: var(--card); border: 1px solid #efedf3; line-height: 1.55; font-size: 13.5px; }
.bubble.mine { background: var(--violet-soft); border-color: transparent; }
.composer { display: flex; gap: 10px; align-items: center; padding: 10px 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--card); }
.composer span { filter: grayscale(1); opacity: 0.5; font-size: 13px; }
.composer input { flex: 1; border: 0; outline: 0; background: none; font-size: 13.5px; min-width: 0; }
.actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.actions .pillbtn { height: 38px; padding: 0 18px; }
@media (max-width: 760px) {
  .top, .part, .talk { padding-left: 18px; padding-right: 18px; }
  h3 { font-size: 26px; }
  .check small { display: none; }
  .crumbs { flex-wrap: wrap; }
  .crumbs .badge, .crumbs .grow { display: none; }
  .crumbs .small { width: 100%; }
  .crumbs a.muted { white-space: nowrap; }
  .actions .muted { width: 100%; }
  .actions .grow { display: none; }
  .actions .pillbtn { flex: 1; justify-content: center; }
}
</style>
