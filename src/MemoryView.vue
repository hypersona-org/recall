<script setup lang="ts">
// What the agents know about the person, by kind. The one that is open stands beside the list, and has a page of its own
// on a phone.
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import type { Making } from './Compose.vue'
import Icon from './Icon.vue'
import OneMemory from './OneMemory.vue'
import { byKind } from './memories'
import { ago, colour, memoryText, type Board } from './store'

const props = defineProps<{ board: Board, memoryKey?: string }>()
defineEmits<{ make: [Making] }>()
const groups = computed(() => byKind(props.board.rows.memories.value))
const open = computed(() => (props.memoryKey ? props.board.rows.memories.value.find((m) => m.key === props.board.memories.currentKey(props.memoryKey!)) : undefined))
/** What the pane goes by. A new memory gets another key once it is stored, and what is typed in it must not start over then. */
const pane = shallowRef<string>()
watch(() => open.value?.key, (key) => { if (!pane.value || props.board.memories.currentKey(pane.value) !== key) pane.value = key }, { immediate: true, flush: 'sync' })
/** The memory that is still there although the person forgot it. Opening it is how they see that. */
const kept = shallowRef<{ key?: string, refused?: true }>()
watch(() => props.memoryKey && props.board.answering.unsent.value.find((one) => one.forget && props.board.memories.currentKey(one.key) === props.board.memories.currentKey(props.memoryKey!)), (one) => {
  if (!one) return
  kept.value = { key: props.memoryKey, refused: one.forget?.refused }
  props.board.answering.forget(one)
}, { immediate: true })
const link = (key: string) => `#/memory/${encodeURIComponent(key)}`
const page = ref<HTMLElement>()
function close() {
  const key = open.value?.key
  location.hash = '#/memory'
  // The keyboard goes on from the row, or from the page when that row is gone.
  void nextTick(() => (page.value?.querySelector<HTMLElement>(`[data-memory="${CSS.escape(key ?? '')}"]`) ?? page.value?.querySelector<HTMLElement>('a.memory'))?.focus({ preventScroll: true }))
}
/** A memory opened from the search or a line comes into view. */
watch(() => open.value?.key, async (key) => {
  if (!key) return
  await nextTick()
  page.value?.querySelector(`[data-memory="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'nearest' })
}, { immediate: true })
</script>

<template>
  <div ref="page" class="desk" :class="{ named: open, alone: !open }">
    <section class="all" aria-label="All memories">
      <header><h1 class="grow">Memory</h1><button class="ghost" type="button" @click="$emit('make', 'memory')"><Icon name="plus" :size="16" />Add a memory</button></header>
      <div class="scroll">
        <p class="muted intro">What your agents know about you. Only agents you allowed can read this.</p>
        <p v-if="memoryKey && !open && board.loaded.value !== 'opening'" class="intro" role="status">The memory you wanted to open is not there any more.</p>
        <section v-for="g in groups" :key="g.name">
          <h2>{{ g.name }} <span>{{ g.items.length }}</span></h2>
          <a v-for="m in g.items" :key="m.key" class="memory" :href="link(m.key)" :data-memory="m.key" :aria-current="open?.key === m.key ? 'true' : undefined">
            <span class="words">{{ memoryText(m.data.body).title }}</span>
            <span class="small who"><template v-if="m.data.writer"><span v-if="m.data.writer === 'you'" class="initial" aria-hidden="true">{{ board.name[0]?.toUpperCase() }}</span><span v-else class="face" :style="{ background: colour(m.data.writer) }"></span><span class="cut">{{ m.data.writer === 'you' ? 'You' : m.data.writer }}</span></template></span>
            <span class="small when">{{ ago(m.data.learned) }}</span>
          </a>
        </section>
        <p v-if="!groups.length" class="empty">{{ board.loaded.value === 'opening' ? 'Opening your board…' : 'No memories yet. Agents you allow save what they learn here, and you can add your own.' }}</p>
      </div>
    </section>
    <aside v-if="open" aria-label="This memory" @keydown.esc="close">
      <!-- On a phone the list and its heading are not there. -->
      <h1 class="sr-only on-phone">This memory</h1>
      <header><h2 class="grow">This memory</h2><button class="close" type="button" aria-label="Close" @click="close"><Icon name="close" /></button></header>
      <div class="scroll"><OneMemory :key="pane" class="about" :board="board" :memory="open" :kept="kept?.key === memoryKey ? kept : undefined" @close="close" /></div>
    </aside>
  </div>
</template>

<style scoped>
.desk { grid-template-columns: minmax(0, 1fr) 376px; }
.desk.alone { grid-template-columns: minmax(0, 1fr); }
.all > header { padding: 0 32px; }
.all h1 { font-size: 18px; line-height: 26px; letter-spacing: -0.012em; }
.all .scroll { padding: 0 20px 48px; }
.intro { margin: 0; padding: 20px 12px 4px; }
.all h2 { margin: 24px 0 0; padding: 0 12px 10px; font-size: 15px; line-height: 24px; letter-spacing: 0; }
.all h2 span { margin-left: 4px; font-weight: 400; color: var(--muted); }
.memory { display: grid; grid-template-columns: minmax(0, 1fr) 160px 84px; gap: 0 16px; align-items: center; min-height: 52px; padding: 12px; border-bottom: 1px solid var(--line); text-decoration: none; }
.memory:hover { background: var(--wash); }
.memory[aria-current] { background: var(--tint); border-radius: 8px; border-color: transparent; }
.words { overflow-wrap: anywhere; }
.who { display: flex; gap: 8px; align-items: center; min-width: 0; }
.who .face, .who .initial { width: 20px; height: 20px; font-size: 10px; }
.close { width: 36px; height: 36px; margin-right: -8px; display: grid; place-items: center; border: 0; border-radius: 10px; background: none; color: var(--muted); cursor: pointer; }
.close:hover { background: var(--tint); }

@media (max-width: 1500px) {
  .desk > aside { display: flex; }
  .desk { grid-template-columns: minmax(0, 1fr) 340px; }
  .all > header { padding: 0 24px; }
  .all .scroll { padding: 0 12px 40px; }
}
@media (max-width: 1000px) {
  .memory { grid-template-columns: minmax(0, 1fr) auto; row-gap: 4px; }
  .words { grid-column: 1 / 3; }
}
@media (max-width: 760px) {
  .all > header h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .all > header { height: 0; border: 0; }
  .all > header .ghost, aside > header { display: none; }
  .named .all { display: none; }
  .all .scroll { padding: 0 0 24px; }
  .intro, .all h2 { padding-left: 16px; padding-right: 16px; }
  .memory { padding: 14px 16px; gap: 4px 6px; grid-template-columns: minmax(0, max-content) max-content minmax(0, 1fr); }
  .words { grid-column: 1 / 4; }
  .memory[aria-current] { background: none; }
  .when::before { content: '· '; }
  .desk .about { padding: 20px 16px; }
}
</style>
