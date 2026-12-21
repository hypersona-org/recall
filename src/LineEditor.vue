<script setup lang="ts">
// A new line, or a line to change. Saving a change makes a new version, so each run says which version it followed.
import { computed, ref, watchEffect } from 'vue'
import { colour, projectsUsing, type Attachment, type Board, type LineReview, memoryText } from './store'

const props = defineProps<{ board: Board, lineKey?: string, example?: boolean }>()
const line = computed(() => (props.lineKey ? props.board.rows.lines.value.find((l) => l.key === props.board.lines.currentKey(props.lineKey!)) : undefined))
const EXAMPLE = {
  name: 'Fix reported bugs',
  purpose: 'An agent reproduces a reported bug, fixes it with a test, and opens a pull request for you to review.',
  instructions: '1. Read the bug report and reproduce it.\n2. Write a test that fails because of the bug.\n3. Fix it with the smallest change that makes the test pass.\n4. Open a pull request that says what was wrong and how you checked the fix.',
  checks: ['A test reproduces the bug', 'All tests pass', 'The pull request says what changed and why'],
}
const name = ref('')
const purpose = ref('')
const instructions = ref('')
const checks = ref<string[]>([])
const context = ref<string[]>([])
const agents = ref<string[]>([])
const review = ref<LineReview>('EveryResult')
const used = ref<string[]>([])
watchEffect(() => {
  const d = line.value?.data
  const from = d ?? (props.example ? EXAMPLE : undefined)
  name.value = from?.name ?? ''
  purpose.value = from?.purpose ?? ''
  instructions.value = from?.instructions ?? ''
  checks.value = [...(from?.checks ?? [])]
  context.value = [...(d?.context ?? [])]
  agents.value = [...(d?.agents ?? [])]
  review.value = d?.review ?? 'EveryResult'
  used.value = line.value ? projectsUsing(props.board, line.value.key).map((p) => p.key) : []
})

const known = computed(() => [...new Set([
  ...props.board.rows.tasks.value.flatMap((t) => [t.data.claimedBy, t.data.for]),
  ...props.board.rows.runs.value.map((r) => r.data.agent), ...agents.value,
].filter((a): a is string => !!a && a !== 'you'))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
const newAgent = ref('')
function addAgent() { const a = newAgent.value.trim(); if (a && !agents.value.includes(a)) agents.value = [...agents.value, a]; newAgent.value = '' }
const newCheck = ref('')
function addCheck() { const c = newCheck.value.trim(); if (c && !checks.value.includes(c)) checks.value = [...checks.value, c]; newCheck.value = '' }

// Context: what agents read before they start. The project's spec always comes first; the line adds its own.
const described = ref<Attachment[]>([])
watchEffect(async () => { described.value = await Promise.all(context.value.map((iri) => props.board.describe(iri))) })
const memory = (iri: string) => props.board.rows.memories.value.find((m) => m.key === iri)
const adding = ref<'' | 'memory' | 'link'>('')
const link = ref('')
function addLink() { const iri = link.value.trim(); if (/^https?:\/\//.test(iri) && !context.value.includes(iri)) context.value = [...context.value, iri]; link.value = ''; adding.value = '' }
function addMemory(iri: string) { if (iri && !context.value.includes(iri)) context.value = [...context.value, iri]; adding.value = '' }

const REVIEWS: [LineReview, string, string][] = [
  ['EveryResult', 'Every result', 'You check each result before it is done'],
  ['FirstResults', 'First 5 results', 'Results go straight to done after you approved five'],
  ['NoReview', 'Never', 'Agents finish on their own'],
]
const saved = ref(false)
function save() {
  const now = new Date().toISOString()
  const data = {
    name: name.value.trim(), review: review.value,
    purpose: purpose.value.trim() || undefined, instructions: instructions.value.trim() || undefined,
    checks: checks.value.length ? checks.value : undefined, context: context.value.length ? context.value : undefined,
    agents: agents.value.length ? agents.value : undefined,
  }
  let key = line.value?.key
  if (line.value) props.board.lines.update(line.value.key, { ...data, revision: (line.value.data.revision ?? 1) + 1, dateModified: now })
  else key = props.board.lines.insert({ ...data, revision: 1, from: 'you', dateCreated: now }).key
  for (const p of props.board.rows.projects.value) {
    const has = p.data.lines?.includes(key!) ?? false
    const wants = used.value.includes(p.key)
    if (has !== wants) props.board.projects.update(p.key, { lines: wants ? [...(p.data.lines ?? []), key!] : (p.data.lines ?? []).filter((l) => l !== key), dateModified: now })
  }
  saved.value = true
  location.hash = `#/line/${encodeURIComponent(key!)}`
}
</script>

<template>
  <form class="editor" @submit.prevent="save">
    <a class="ghost pillbtn back" href="#/lines"><span aria-hidden="true">←</span> Lines</a>
    <div class="head">
      <span class="grow">
        <span class="muted small">{{ line ? `Version ${line.data.revision ?? 1} · a change makes version ${(line.data.revision ?? 1) + 1}` : example ? 'From the example. Change anything.' : 'A new line' }}</span>
        <input v-model="name" class="title" required placeholder="Name the work, such as Fix reported bugs" aria-label="Name" />
        <textarea v-model="purpose" class="purpose" rows="1" placeholder="What it is for, in one sentence" aria-label="What it is for" @keydown.enter.prevent></textarea>
      </span>
      <button class="primary big" type="submit">{{ line ? 'Save changes' : 'Start the line' }}</button>
    </div>
    <p v-if="saved && line" class="saved muted">Saved as version {{ line.data.revision }}.</p>

    <div class="split">
      <div class="main">
        <section class="card part">
          <h2>Context <span>agents read these first</span></h2>
          <div class="ref fixed"><span class="icon t-rose" aria-hidden="true">◆</span><span class="grow"><b>The project's spec</b><small class="muted">Always, for the project the task is on</small></span></div>
          <div v-for="(a, i) in described" :key="a.iri" class="ref">
            <span class="icon" :class="memory(a.iri) ? 't-violet' : 't-sky'" aria-hidden="true">{{ memory(a.iri) ? '✦' : '↗' }}</span>
            <span class="grow"><b>{{ memory(a.iri) ? memoryText(memory(a.iri)!.data.body).title : a.title }}</b><small class="muted">{{ memory(a.iri) ? 'Memory' : a.kind ?? 'Link' }}</small></span>
            <button class="link muted" type="button" @click="context = context.filter((_, n) => n !== i)">Remove</button>
          </div>
          <div class="adds">
            <button class="ghost pillbtn" type="button" @click="adding = adding === 'memory' ? '' : 'memory'">✦ Add a memory</button>
            <button class="ghost pillbtn" type="button" @click="adding = adding === 'link' ? '' : 'link'">↗ Add a document or link</button>
          </div>
          <select v-if="adding === 'memory'" class="field" aria-label="Memory" @change="addMemory(($event.target as HTMLSelectElement).value)">
            <option value="">Pick a memory</option>
            <option v-for="m in board.rows.memories.value.filter((m) => !context.includes(m.key))" :key="m.key" :value="m.key">{{ memoryText(m.data.body).title.slice(0, 80) }}</option>
          </select>
          <div v-if="adding === 'link'" class="inline"><label class="sr-only" for="line-new-link">Address</label><input id="line-new-link" v-model="link" class="field grow" type="url" placeholder="Address of a document in your Hypersona, or any link" @keydown.enter.prevent="addLink" /><button class="primary pillbtn" type="button" @click="addLink">Add</button></div>
        </section>
        <section class="card part">
          <h2>How it is done <span>Markdown · agents follow this</span></h2>
          <label class="sr-only" for="line-steps">How it is done</label>
          <textarea id="line-steps" v-model="instructions" class="field steps" rows="8" placeholder="The steps an agent follows, and what a good result looks like"></textarea>
        </section>
        <section class="card part">
          <h2>Checks <span>a result must pass · you tick them at review</span></h2>
          <div v-for="(c, i) in checks" :key="c" class="check"><span class="tick" aria-hidden="true">✓</span><span class="grow">{{ c }}</span><button class="link muted" type="button" @click="checks = checks.filter((_, n) => n !== i)">Remove</button></div>
          <div class="inline"><label class="sr-only" for="line-new-check">New check</label><input id="line-new-check" v-model="newCheck" class="field grow" placeholder="Add a check, such as All tests pass" @keydown.enter.prevent="addCheck" /><button class="ghost pillbtn" type="button" @click="addCheck">Add</button></div>
        </section>
      </div>
      <aside>
        <section class="card part">
          <h2>Review</h2>
          <div class="choicelist">
            <label v-for="[v, label, hint] in REVIEWS" :key="v" class="choice" :class="{ on: review === v }">
              <input v-model="review" type="radio" name="review" :value="v" /><span class="grow"><b>{{ label }}</b><small class="muted">{{ hint }}</small></span>
            </label>
          </div>
        </section>
        <section class="card part">
          <h2>Agents <span>who may take its tasks</span></h2>
          <label v-for="a in known" :key="a" class="switch-row">
            <span class="face" :style="{ background: colour(a) }"></span><span class="grow mono">{{ a }}</span>
            <input type="checkbox" role="switch" class="switch" :checked="agents.includes(a)" @change="agents = toggle(agents, a)" />
          </label>
          <div class="inline"><label class="sr-only" for="line-new-agent">Agent name</label><input id="line-new-agent" v-model="newAgent" class="field grow" placeholder="Another agent's name" @keydown.enter.prevent="addAgent" /><button class="ghost pillbtn" type="button" @click="addAgent">Add</button></div>
          <small class="muted">With none switched on, any agent you allowed may take them.</small>
        </section>
        <section class="card part">
          <h2>Used in <span>projects pick the lines they use</span></h2>
          <label v-for="p in board.rows.projects.value" :key="p.key" class="switch-row">
            <span class="grow">{{ p.data.name }}</span>
            <input type="checkbox" role="switch" class="switch" :checked="used.includes(p.key)" @change="used = toggle(used, p.key)" />
          </label>
          <p v-if="!board.rows.projects.value.length" class="muted small">Make a project first, then add the line to it.</p>
        </section>
      </aside>
    </div>
  </form>
</template>

<style scoped>
.editor { max-width: 1120px; margin: 0 auto; }
.back { display: inline-flex; margin-top: 30px; text-decoration: none; color: var(--fg); height: 34px; align-items: center; }
.head { display: flex; gap: 20px; align-items: flex-end; margin: 26px 0 32px; }
.small { font-size: 12.5px; }
.title { display: block; width: 100%; border: 0; outline: 0; background: none; font: 400 44px/1.15 var(--serif); padding: 4px 0; color: var(--fg); }
.purpose { display: block; width: 100%; border: 0; outline: 0; background: none; font-size: 16px; color: var(--muted); padding: 2px 0; resize: none; field-sizing: content; overflow: hidden; }
.saved { margin: -18px 0 24px; font-size: 13px; }
.split { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 28px; align-items: start; }
.main, aside { display: grid; gap: 24px; }
.part { padding: 22px 24px; display: grid; gap: 14px; }
.part h2 { margin: 0; font-size: 11.5px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }
.part h2 span { text-transform: none; letter-spacing: 0; font-weight: 400; color: var(--muted); margin-left: 6px; font-size: 12px; }
.ref { display: flex; gap: 12px; align-items: center; }
.ref b { display: block; font-weight: 500; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ref small { font-size: 12px; }
.ref.fixed { opacity: 0.85; }
.adds, .inline { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.steps { font-family: var(--mono); font-size: 13px; line-height: 1.6; resize: vertical; }
.check { display: flex; gap: 10px; align-items: center; font-size: 14px; }
.tick { flex: none; width: 16px; color: var(--muted); text-align: center; }
.choicelist { display: grid; gap: 8px; }
.choice { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border: 1px solid var(--line); border-radius: 14px; cursor: pointer; }
.choice.on { border-color: var(--primary); background: rgb(42 30 97 / 0.03); }
.choice input { accent-color: var(--primary); margin-top: 3px; }
.choice b { display: block; font-weight: 500; font-size: 14px; }
.choice small { font-size: 12.5px; }
.switch-row { display: flex; gap: 10px; align-items: center; font-size: 14px; cursor: pointer; }
.switch { appearance: none; width: 34px; height: 20px; border-radius: 999px; background: var(--line); position: relative; cursor: pointer; flex: none; margin: 0; transition: background 0.15s; }
.switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left 0.15s; box-shadow: 0 1px 2px rgb(0 0 0 / 0.15); }
.switch:checked { background: var(--primary); }
.switch:checked::after { left: 16px; }
@media (max-width: 960px) { .split { grid-template-columns: 1fr; } }
@media (max-width: 760px) {
  .head { flex-direction: column; align-items: stretch; }
  .title { font-size: 34px; }
  .part { padding: 18px; }
}
</style>
