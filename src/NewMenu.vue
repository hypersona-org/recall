<script setup lang="ts">
// The button that adds something to the board, and the menu under it. The side navigation and the top row of a phone
// each have one.
import { onMounted, onUnmounted, ref } from 'vue'
import type { Making } from './Compose.vue'
import Icon from './Icon.vue'

defineEmits<{ make: [Making] }>()
const open = ref(false)
const anchor = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
const away = (event: MouseEvent) => { if (!anchor.value?.contains(event.target as Node)) open.value = false }
const key = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || !open.value) return
  open.value = false
  button.value?.focus({ preventScroll: true })
}
onMounted(() => { addEventListener('click', away); addEventListener('keydown', key) })
onUnmounted(() => { removeEventListener('click', away); removeEventListener('keydown', key) })
</script>

<template>
  <div ref="anchor" class="new-menu">
    <button ref="button" class="add" type="button" aria-label="New" :aria-expanded="open" @click="open = !open"><Icon name="plus" /></button>
    <div v-if="open" class="menu" role="menu" @click="open = false">
      <button role="menuitem" type="button" @click="$emit('make', 'task')">
        <span class="icon t-sky"><Icon name="task" /></span><span class="grow"><b>Task</b><small>Something to do, for you or for an agent to claim</small></span>
      </button>
      <a role="menuitem" href="#/lines/new">
        <span class="icon t-sky"><Icon name="lines" /></span><span class="grow"><b>Line</b><small>Work agents do again and again, the same way</small></span>
      </a>
      <button role="menuitem" type="button" @click="$emit('make', 'project')">
        <span class="icon t-rose"><Icon name="page" /></span><span class="grow"><b>Project</b><small>A goal with tasks, decisions and attached files</small></span>
      </button>
      <button role="menuitem" type="button" @click="$emit('make', 'memory')">
        <span class="icon t-violet"><Icon name="memory" /></span><span class="grow"><b>Memory</b><small>Something every agent you allow should know</small></span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.new-menu { flex: none; }
.add { width: 32px; height: 32px; padding: 0; display: grid; place-items: center; border: 0; border-radius: 9px; background: #fff; color: var(--primary); cursor: pointer; }
.add:hover { background: var(--tint); }
@media (max-width: 760px) {
  .add { width: 40px; height: 40px; border-radius: 10px; background: var(--primary); color: #fff; }
  .add:hover { background: var(--primary); }
}
</style>
