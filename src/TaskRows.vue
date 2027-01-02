<script setup lang="ts">
// Tasks as plain rows in a card, under a heading that folds them, such as a milestone of a project. What needs the person
// says so. The first few show, and the finished ones only when somebody asks for the rest.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import Priority from './Priority.vue'
import { byPriority, changed, taskNumber, whoHas } from './find'
import type { Sign } from './lanes'
import { opened } from './opened'
import { colour, keyNow, type Board, type Task } from './store'

const props = defineProps<{ board: Board, name: string, note: string, tasks: Row<Task>[], signs: Map<string, Sign | undefined>, start?: boolean }>()
const FEW = 5
const isDone = (task: Row<Task>) => task.data.status === 'Done'
const all = computed(() => [...props.tasks].sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || (isDone(a) ? changed(b.data).localeCompare(changed(a.data)) : byPriority(a, b))))
const goes = computed(() => all.value.filter((task) => !isDone(task)))
const open = ref(props.start)
const whole = ref(false)
const shown = computed(() => (whole.value ? all.value : (goes.value.length ? goes.value : all.value).slice(0, FEW)))
const rest = computed(() => {
  const left = goes.value.filter((task) => !shown.value.includes(task)).length
  const done = all.value.length - shown.value.length - left
  return [left ? `${left} more` : '', done ? `${done} done` : ''].filter(Boolean).join(', ')
})
const picked = computed(() => opened.value && keyNow(props.board, 'tasks', opened.value))
const nameOf = (who: string) => (who === 'you' ? 'You' : who)
</script>

<template>
  <section class="card part" :aria-label="name">
    <header><h3><button type="button" :aria-expanded="open" @click="open = !open"><slot name="sign" /><span class="title"><b>{{ name }}</b> <small>{{ note }}</small></span><Icon :name="open ? 'down' : 'next'" :size="16" /></button></h3><slot name="acts" /></header>
    <template v-if="open">
      <slot />
      <div v-for="t in shown" :key="t.key" class="line" :class="{ done: isDone(t), picked: picked === t.key }" :data-task="t.key" @click="opened = t.key">
        <Icon v-if="isDone(t)" name="check" :size="15" /><Priority v-else :priority="t.data.priority" />
        <span class="num">{{ taskNumber(t.data.number, board.prefix.value) }}</span>
        <button type="button" class="name" @click.stop="opened = t.key">{{ t.data.name }}</button>
        <span class="end">
          <template v-if="signs.get(t.key)"><span v-if="signs.get(t.key)!.kind === 'you'" class="badge t-amber" :title="signs.get(t.key)!.text">You</span><span v-else-if="signs.get(t.key)!.kind !== 'pulls'" class="says" :class="signs.get(t.key)!.kind">{{ signs.get(t.key)!.text }}</span></template>
          <span v-if="whoHas(t.data)" class="face" :class="{ me: whoHas(t.data) === 'you' }" role="img" :aria-label="nameOf(whoHas(t.data)!)" :title="nameOf(whoHas(t.data)!)" :style="whoHas(t.data) === 'you' ? {} : { background: colour(whoHas(t.data)!) }">{{ whoHas(t.data) === 'you' ? board.name[0]?.toUpperCase() : '' }}</span>
        </span>
      </div>
      <p v-if="!all.length" class="none">No tasks here yet.</p>
      <button v-if="rest" type="button" class="rest" @click="whole = true">{{ rest }}</button>
    </template>
  </section>
</template>

<style scoped>
.part { overflow: clip; }
header { display: flex; align-items: center; }
.part > header { margin: 0; padding: 0; }
h3 { flex: 1; min-width: 0; margin: 0; font-size: 15px; line-height: 24px; letter-spacing: 0; }
h3 button { display: flex; gap: 12px; align-items: center; width: 100%; min-height: 52px; padding: 12px 18px; border: 0; background: none; text-align: left; cursor: pointer; }
h3 button:focus-visible, .rest:focus-visible { outline-offset: -2px; }
.title { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.title small { margin-left: 6px; color: var(--muted); font-size: 13.5px; font-weight: 400; }
header :slotted(.acts) { margin-right: 10px; }
.line { display: grid; grid-template-columns: 15px 62px minmax(0, 1fr) auto; gap: 10px; align-items: center; min-height: 42px; padding: 6px 18px; border-top: 1px solid var(--line); cursor: pointer; }
.line:hover { background: var(--wash); }
.line.picked { background: var(--tint); }
.line > svg { color: var(--spot-green); }
.num { color: var(--muted); font-size: 13.5px; white-space: nowrap; }
.name { padding: 0; border: 0; background: none; line-height: 22px; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.done .name { color: var(--muted); }
.end { display: flex; gap: 8px; align-items: center; }
.says { color: var(--muted); font-size: 13.5px; white-space: nowrap; }
.says.late { color: var(--rose); }
.none { margin: 0; padding: 10px 18px; border-top: 1px solid var(--line); color: var(--muted); font-size: 13.5px; }
.rest { display: block; width: 100%; padding: 10px 18px 10px 43px; border: 0; border-top: 1px solid var(--line); background: none; color: var(--muted); font-size: 13.5px; font-weight: 500; text-align: left; cursor: pointer; }
.rest:hover { color: var(--fg); }
@media (max-width: 760px) {
  h3 button { padding: 12px 14px; }
  .line { grid-template-columns: 15px 58px minmax(0, 1fr) auto; padding: 9px 14px; }
  .says, .end .face { display: none; }
}
</style>
