<script setup lang="ts">
// One memory: its words to change in place, what it is about, who saved it, the lines that read it, and Forget.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref } from 'vue'
import RowList from './RowList.vue'
import { draftOf, drafts } from './drafts'
import { KINDS, kindShown, type MemoryKind } from './memories'
import { colour, isToday, memoryText, moment, type Board } from './store'

const props = defineProps<{ board: Board, memory: Row<{ body: string, kind?: string, about?: string, writer?: string, learned?: string }>, kept?: { refused?: true } }>()
const emit = defineEmits<{ close: [] }>()
/** What the person is typing. It stays when they look at another memory first. */
const draft = draftOf('memory', props.memory.key, props.board.memories.currentKey)
/** What the memory said when they began, to tell when it changes under their hands. */
const before = `${draft} before`
const typed = ref(drafts.get(draft))
const text = computed({
  get: () => typed.value ?? props.memory.data.body,
  set: (value) => {
    if (typed.value === undefined) drafts.set(before, props.memory.data.body)
    typed.value = value
    saved.value = false
    drafts.set(draft, value)
  },
})
const meanwhile = computed(() => {
  const now = props.memory.data.body.trim()
  return typed.value !== undefined && drafts.get(before)?.trim() !== now && typed.value.trim() !== now
})
const kind = computed(() => kindShown(props.memory.data.kind))
const picked = ref<MemoryKind>()
const saved = ref(false)
const changed = computed(() => !!text.value.trim() && (text.value.trim() !== props.memory.data.body.trim() || (!!picked.value && picked.value !== kind.value)))
function reset() { typed.value = undefined; picked.value = undefined; drafts.delete(draft); drafts.delete(before) }
function save() {
  if (!changed.value) return
  const to = picked.value ?? kind.value
  props.board.memories.update(props.memory.key, { body: text.value.trim(), ...(to ? { kind: to } : {}) })
  reset()
  saved.value = true
}
const lines = computed(() => props.board.rows.lines.value.filter((l) => l.data.context?.includes(props.memory.key))
  .map((l) => ({ key: l.key, name: l.data.name, icon: 'lines' as const, href: `#/line/${encodeURIComponent(l.key)}` })))
function forget() {
  const { body, kind } = props.memory.data
  props.board.answering.give({ key: props.memory.key, to: '', text: memoryText(body).title, typed: '', forget: { body, kind } })
  emit('close')
}
const about = computed(() => (!props.memory.data.about || props.memory.data.about === 'you' ? 'You' : props.memory.data.about))
</script>

<template>
  <form @submit.prevent="save">
    <p v-if="kept" class="note" role="status">{{ kept.refused ? 'You forgot this, but Hypersona did not delete it. You can try again.' : 'You forgot this, but it changed before it was deleted. Forget it again if you still want to.' }}</p>
    <div class="edit">
      <textarea v-model="text" rows="4" aria-label="What agents should know" @keydown.meta.enter.prevent="save" @keydown.ctrl.enter.prevent="save"></textarea>
      <p v-if="meanwhile" class="note inside" role="status">It changed while you were typing. It now says: “{{ memory.data.body.trim() }}” Save puts your words in its place.</p>
      <div class="tools">
        <button class="primary" type="submit" :aria-disabled="!changed || undefined">Save</button>
        <button v-if="changed || typed !== undefined" class="cancel" type="button" @click="reset">Cancel</button>
        <span class="small" role="status">{{ saved ? 'Saved. Every agent reads the new words.' : '' }}</span>
      </div>
    </div>
    <dl>
      <dt><label for="memory-kind">Kind</label></dt>
      <dd>
        <select id="memory-kind" :value="picked ?? kind ?? ''" @change="picked = ($event.target as HTMLSelectElement).value as MemoryKind; saved = false">
          <option v-if="!kind" value="" disabled>None</option><option v-for="k in KINDS" :key="k.kind" :value="k.kind">{{ k.name }}</option>
        </select>
      </dd>
      <dt>About</dt><dd>{{ about }}</dd>
      <template v-if="memory.data.writer"><dt>Saved by</dt><dd><span v-if="memory.data.writer !== 'you'" class="face" :style="{ background: colour(memory.data.writer) }"></span>{{ memory.data.writer === 'you' ? 'You' : memory.data.writer }}</dd></template>
      <template v-if="memory.data.learned"><dt>When</dt><dd>{{ isToday(memory.data.learned) ? `Today, ${moment(memory.data.learned)}` : moment(memory.data.learned) }}</dd></template>
    </dl>
    <template v-if="lines.length"><h3 class="label-over">Used in</h3><RowList :items="lines" /></template>
    <p class="muted">Forget it, and no agent reads it again. You can undo this for a moment.</p>
    <button class="ghost" type="button" @click="forget">Forget this</button>
  </form>
</template>

<style scoped>
.edit { border: 1px solid #d5cdee; border-radius: 12px; background: var(--card); box-shadow: 0 6px 20px -8px rgb(42 30 97 / 0.18); overflow: hidden; }
.edit:focus-within { border-color: #a99cd6; }
textarea { display: block; width: 100%; min-height: 96px; max-height: 50dvh; padding: 14px 16px; border: 0; outline: 0; background: none; line-height: 24px; resize: none; field-sizing: content; }
.tools { display: flex; align-items: center; gap: 8px; min-height: 60px; padding: 10px 12px; border-top: 1px solid var(--line); }
.primary[aria-disabled] { opacity: 0.4; cursor: default; }
.cancel { height: 40px; padding: 0 12px; border: 0; border-radius: 10px; background: none; color: var(--muted); font-weight: 600; cursor: pointer; }
.cancel:hover { background: var(--tint); }
dl { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 12px 8px; margin: 20px 0 0; }
dt { color: var(--muted); }
dd { margin: 0; display: flex; gap: 8px; align-items: center; min-width: 0; overflow-wrap: anywhere; }
dd .face { width: 20px; height: 20px; }
select { appearance: none; min-width: 0; max-width: calc(100% + 16px); margin: -4px -8px; padding: 4px 24px 4px 8px; border: 0; border-radius: 8px; cursor: pointer;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' fill='none' stroke='%235d5872' stroke-width='1.6' stroke-linecap='round'%3E%3Cpath d='M1.5 3.5L5 7l3.5-3.5'/%3E%3C/svg%3E") no-repeat right 7px center; }
select:hover { background-color: var(--tint); }
p { margin: 28px 0 14px; }
.note { margin: 0 0 16px; font-size: 13.5px; line-height: 20px; font-weight: 500; color: var(--amber); overflow-wrap: anywhere; white-space: pre-line; }
.inside { margin: 0; padding: 0 16px 14px; }
</style>
