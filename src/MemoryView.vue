<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { Making } from './Compose.vue'
import Icon from './Icon.vue'
import PageBar from './PageBar.vue'
import { ago, colour, type Board, memoryText } from './store'
import { kindShown, type MemoryKind } from './memories'

const props = defineProps<{ board: Board, memoryKey?: string }>()
defineEmits<{ make: [Making] }>()
const FILTERS: [MemoryKind | '', string][] = [['', 'All'], ['Preference', 'Preferences'], ['Person', 'People'], ['Fact', 'Facts'], ['Project', 'Projects']]
const TONE: Record<MemoryKind, string> = { Preference: 'sky', Fact: 'slate', Person: 'rose', Project: 'green' }

interface Item { key: string, body: string, kind?: MemoryKind, about?: string, writer?: string, learned?: string }
const all = computed<Item[]>(() => props.board.rows.memories.value
  .map((m): Item => ({ key: m.key, body: m.data.body, kind: kindShown(m.data.kind), about: m.data.about, writer: m.data.writer, learned: m.data.learned }))
  .sort((a, b) => (b.learned ?? '').localeCompare(a.learned ?? '')))
const filter = ref<MemoryKind | ''>('')
const shown = computed(() => all.value.filter((m) => !filter.value || m.kind === filter.value))
const count = (k: MemoryKind | '') => all.value.filter((m) => !k || m.kind === k).length
/** The first line of a memory, without Markdown heading marks, is what the row shows. */
const firstLine = (body: string) => memoryText(body).title

const editing = ref<string>()
const draft = ref('')
const draftKind = ref<MemoryKind>('Preference')
function edit(m: Item) { editing.value = m.key; draft.value = m.body; draftKind.value = m.kind ?? 'Fact' }
function save(m: Item) {
  const body = draft.value.trim()
  if (!body) return
  props.board.memories.update(m.key, { body, kind: draftKind.value })
  editing.value = undefined
}
const remove = (m: Item) => { if (confirm(`Delete this memory?\n\n${firstLine(m.body)}`)) props.board.memories.remove(m.key) }
/** A memory opened from the search comes into view, whatever kind was picked before. */
watch(() => props.memoryKey, async (key) => {
  if (!key) return
  filter.value = ''
  await nextTick()
  document.querySelector(`[data-memory="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'center' })
}, { immediate: true })
</script>

<template>
  <div>
    <PageBar title="Memory"><span class="grow"></span><button class="ghost wide-only" type="button" @click="$emit('make', 'memory')"><Icon name="plus" :size="16" />Add a memory</button></PageBar>
    <div class="inner">
    <p class="lede">What your agents know about you, shared by all of them. Only agents you allowed can read this. Fix one and every agent sees the fix.</p>
    <div class="filters">
      <nav class="segment" aria-label="Kind">
        <a v-for="[k, label] in FILTERS" :key="label" href="#/memory" :aria-current="filter === k ? 'page' : undefined" @click.prevent="filter = k">{{ label }} {{ count(k) }}</a>
      </nav>
    </div>
    <section class="card">
      <div class="rows">
        <div v-for="m in shown" :key="m.key" class="row mem" :class="{ wanted: m.key === memoryKey }" :data-memory="m.key">
          <form v-if="editing !== undefined && board.memories.currentKey(editing) === m.key" class="grow editor" @submit.prevent="save(m)">
            <textarea v-model="draft" class="field" rows="3" aria-label="Memory"></textarea>
            <div class="actions">
              <select v-model="draftKind" class="field" aria-label="Kind"><option>Preference</option><option>Fact</option><option>Person</option><option>Project</option></select>
              <span class="grow"></span>
              <button class="ghost" type="button" @click="editing = undefined">Cancel</button>
              <button class="primary" type="submit">Save</button>
            </div>
          </form>
          <template v-else>
            <span class="grow">
              <span>{{ firstLine(m.body) }}</span>
              <small class="muted line">
                About {{ m.about ?? 'you' }}<template v-if="m.writer"> · <span class="face small" :style="{ background: colour(m.writer) }"></span> {{ m.writer }}</template>
                <template v-if="m.learned"> · {{ ago(m.learned) }}</template>
              </small>
            </span>
            <span v-if="m.kind" class="badge" :class="`t-${TONE[m.kind]}`">{{ m.kind }}</span>
            <button class="iconbtn" type="button" :aria-label="`Edit ${firstLine(m.body)}`" @click="edit(m)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" /></svg>
            </button>
            <button class="iconbtn" type="button" :aria-label="`Delete ${firstLine(m.body)}`" @click="remove(m)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg>
            </button>
          </template>
        </div>
        <p v-if="!shown.length" class="empty">{{ all.length ? 'No memories of this kind.' : 'No memories yet. Agents you allow save what they learn here, and you can add your own.' }}</p>
      </div>
    </section>
    </div>
  </div>
</template>

<style scoped>
.filters { display: flex; gap: 10px; align-items: center; justify-content: space-between; margin-bottom: 20px; flex-wrap: wrap; }
.mem + .mem { border-top: 1px solid var(--line); }
.mem { padding: 14px 18px; scroll-margin: 96px; }
.wanted { background: var(--tint); }
.line { display: flex; gap: 5px; align-items: center; font-size: 13.5px; margin-top: 2px; flex-wrap: wrap; }
.face.small { width: 14px; height: 14px; }
.face.small::before, .face.small::after { width: 2px; height: 3px; }
.iconbtn { width: 30px; height: 30px; display: grid; place-items: center; border: 0; background: none; color: var(--muted); border-radius: 8px; cursor: pointer; }
.iconbtn:hover { background: var(--soft); color: var(--fg); }
.iconbtn svg { width: 18px; height: 18px; }
.editor { display: grid; gap: 8px; }
.editor .actions { display: flex; gap: 8px; align-items: center; }
.editor select { width: auto; }
@media (max-width: 760px) {
  .filters .segment { max-width: 100%; box-sizing: border-box; overflow-x: auto; scrollbar-width: none; }
  .filters .segment a { flex: none; white-space: nowrap; }
  /* The text takes the full width; its kind and buttons sit on a line below it. */
  .mem { flex-wrap: wrap; gap: 4px 8px; padding: 16px 16px 8px; }
  .mem > .grow { flex-basis: 100%; }
  .mem > .badge { margin-right: auto; }
  .iconbtn { width: 40px; height: 40px; }
}
</style>
