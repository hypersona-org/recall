<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import Icon from './Icon.vue'
import Pick, { type Option } from './Pick.vue'
import { choicesOf } from './choices'
import { PRIORITIES } from './find'
import type { TaskPriority } from './kinds/task'
import { projectsUsing, tone, type Board } from './store'
import { wholeDay } from './text'

export type Making = 'task' | 'project' | 'memory' | { decision: string } | { task: string } | { named: string } | { for: string } | { line: string } | { change: string }

const props = defineProps<{ board: Board, what: Making }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())

const kind = computed(() => (typeof props.what === 'string' ? props.what : 'decision' in props.what ? 'decision' : 'change' in props.what ? 'project' : 'task'))
/** The project that is changed here. Without one, a new project is made. */
const changed = typeof props.what === 'object' && 'change' in props.what ? props.board.rows.projects.value.find((p) => p.key === (props.what as { change: string }).change) : undefined
/** The project a new task or decision goes in, when it is made from a project page. */
const inProject = computed(() => (typeof props.what === 'object' ? ('decision' in props.what ? props.what.decision : 'task' in props.what ? props.what.task : '') : ''))
/** The line a new task follows, when it is given to one. */
const line = computed(() => {
  const what = props.what
  return typeof what === 'object' && 'line' in what ? props.board.rows.lines.value.find((l) => l.key === props.board.lines.currentKey(what.line)) : undefined
})
/** A line with one project or one agent leaves nothing to choose there. */
const only = <T>(all: T[] | undefined) => (all?.length === 1 ? all[0] : undefined)
const TITLES = { task: 'New task', project: 'New project', memory: 'New memory', decision: 'Record a decision' }

const name = ref(typeof props.what === 'object' && 'named' in props.what ? props.what.named : changed?.data.name ?? '')
const text = ref(changed?.data.description ?? '')
// A project works towards an end. What never ends is an area, which projects can belong to.
const ends = ref(changed?.data.due ?? '')
const ongoing = ref(!!changed?.data.ongoing)
const area = ref(changed?.data.area ?? '')
const areas = computed(() => projects.value.filter((p) => p.data.ongoing && p.key !== changed?.key))
const project = ref(inProject.value || (line.value && only(projectsUsing(props.board, line.value.key))?.key) || '')

// A new task's details, each a chip like the ones of an open task.
const { projects, labels, cycles, agents } = choicesOf(props.board)
const who = ref(typeof props.what === 'object' && 'for' in props.what ? props.what.for : only(line.value?.data.agents))
const priority = ref<TaskPriority | undefined>('Medium')
const cycle = ref(cycles.value.find((c) => c.now)?.key)
const picked = ref<string[]>([])
const due = ref('')
const nameOf = (name: string | undefined) => (name === 'you' ? 'You' : name ?? 'Any agent')
const projectName = computed(() => projects.value.find((p) => p.key === project.value)?.data.name ?? 'No project')
const cycleName = computed(() => cycles.value.find((c) => c.key === cycle.value)?.data.name)
const projectOptions = computed((): Option<string>[] => [...projects.value.map((p) => ({ name: p.data.name, value: p.key, on: p.key === project.value })), { name: 'No project', value: '', on: !project.value }])
const people = computed((): Option<string | undefined>[] => ['you', ...agents.value, undefined].map((value) => ({ name: nameOf(value), value, on: value === who.value })))
const priorities = computed((): Option<TaskPriority | undefined>[] => [...PRIORITIES, undefined].map((value) => ({ name: value ?? 'No priority', value, on: value === priority.value })))
const cycleOptions = computed((): Option<string | undefined>[] => [
  ...cycles.value.map((c) => ({ name: c.data.name, value: c.key, on: c.key === cycle.value, side: c.now ? 'now' : undefined })),
  { name: 'No week', value: undefined, on: !cycle.value },
])
const labelOptions = computed((): Option<string>[] => labels.value.map((l) => ({ name: l.data.name, value: l.key, dot: `var(--${tone(l.data.name)})`, on: picked.value.includes(l.key) })))
const chips = ref<HTMLElement>()
async function toggleLabel(key: string) {
  picked.value = picked.value.includes(key) ? picked.value.filter((l) => l !== key) : [...picked.value, key]
  await nextTick()
  // The chip that was pressed can be gone, replaced by the label's own. The keyboard goes on from there.
  if (!chips.value?.contains(document.activeElement)) [...chips.value?.querySelectorAll<HTMLElement>('.chip[aria-label^="Label"]') ?? []].at(-1)?.focus({ preventScroll: true })
}
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const setDue = (event: Event) => { const day = wholeDay((event.target as HTMLInputElement).value); if (day) due.value = day }

const memoryKind = ref<'Preference' | 'Fact' | 'Project' | 'Person'>('Preference')
const about = ref('you')
const now = () => new Date().toISOString()

function save() {
  const b = props.board
  if (kind.value === 'task') {
    b.addTask({
      name: name.value.trim(), status: 'Open', from: 'you', dateCreated: now(),
      ...(text.value.trim() ? { description: text.value.trim() } : {}),
      ...(project.value ? { project: project.value } : {}),
      ...(line.value ? { line: line.value.key } : {}),
      ...(who.value ? { for: who.value } : {}),
      ...(priority.value ? { priority: priority.value } : {}),
      ...(cycle.value ? { cycle: cycle.value } : {}),
      ...(picked.value.length ? { labels: picked.value } : {}),
      ...(due.value ? { due: new Date(due.value).toISOString() } : {}),
    })
  } else if (kind.value === 'project') {
    const said = {
      name: name.value.trim(), description: text.value.trim() || undefined, ongoing: ongoing.value || undefined,
      due: ongoing.value ? undefined : ends.value || undefined, area: ongoing.value ? undefined : area.value || undefined,
    }
    if (changed) b.projects.update(changed.key, { ...said, dateModified: now() })
    else {
      const given = Object.fromEntries(Object.entries(said).filter(([, value]) => value !== undefined))
      const row = b.projects.insert({ ...given, name: said.name, from: 'you', stage: 'Planning', dateCreated: now() })
      location.hash = `#/project/${encodeURIComponent(row.key)}`
    }
  } else if (kind.value === 'memory') {
    b.memories.insert({ body: text.value.trim(), kind: memoryKind.value, about: about.value.trim() || 'you', writer: 'you', learned: now() })
  } else {
    b.decisions.insert({
      text: name.value.trim(), decidedBy: 'you', dateCreated: now(),
      ...(text.value.trim() ? { because: text.value.trim() } : {}),
      ...(project.value ? { project: project.value } : {}),
    })
  }
  emit('close')
}
</script>

<template>
  <dialog ref="dialog" class="compose" :class="{ long: picked.length > 3 }" aria-labelledby="compose-title" @close="emit('close')">
    <form @submit.prevent="save">
      <h2 id="compose-title">{{ changed ? (changed.data.ongoing ? 'Change the area' : 'Change the project') : TITLES[kind] }}</h2>
      <p v-if="line" class="follows"><Icon name="lines" />It follows the line {{ line.data.name }}</p>
      <template v-if="kind === 'memory'">
        <label>What agents should know<textarea v-model="text" class="field" rows="3" required placeholder="Prefers appointments after 16:00 on weekdays"></textarea></label>
        <div class="side">
          <label>Kind
            <select v-model="memoryKind" class="field"><option>Preference</option><option>Fact</option><option>Person</option><option>Project</option></select>
          </label>
          <label>About<input v-model="about" class="field" placeholder="you, Sam, Planner app" /></label>
        </div>
        <p class="muted" style="margin: 0; font-size: 13.5px">Memories are sensitive: only agents you allowed to read them see this.</p>
      </template>
      <template v-else>
        <label>{{ kind === 'decision' ? 'What you decided' : 'Name' }}<input v-model="name" class="field" required :placeholder="kind === 'decision' ? 'Ship 0.3 on Friday' : kind === 'project' ? 'Planner app' : 'Write release notes for 0.3'" /></label>
        <label>{{ kind === 'decision' ? 'Because' : kind === 'project' ? 'What you want' : 'Description' }}<textarea v-model="text" class="field" :rows="kind === 'task' ? 4 : 2" :placeholder="kind === 'task' ? 'What should be true when it is done?' : kind === 'project' ? 'People plan their week without help. The first sentence is the headline of its page.' : undefined"></textarea></label>
        <template v-if="kind === 'project'">
          <div v-if="!ongoing" class="side" :class="{ one: !areas.length }">
            <label>Ends on<input v-model="ends" class="field" type="date" max="2999-12-31" /></label>
            <label v-if="areas.length">Area<select v-model="area" class="field"><option value="">No area</option><option v-for="a in areas" :key="a.key" :value="a.key">{{ a.data.name }}</option></select></label>
          </div>
          <label class="tickbox"><input v-model="ongoing" type="checkbox" /><span>This never ends<small>An area, such as looking after a server. Projects can belong to it.</small></span></label>
        </template>
        <div v-if="kind === 'task'" ref="chips" class="chips" role="group" aria-label="Details">
          <Pick label="Project" :now="projectName" :options="projectOptions" @pick="project = $event"><span class="cut">{{ projectName }}</span></Pick>
          <Pick label="Who does it" :now="nameOf(who)" :options="people" @pick="who = $event"><span class="cut">{{ nameOf(who) }}</span></Pick>
          <Pick label="Priority" :now="priority ?? 'No priority'" :options="priorities" @pick="priority = $event">{{ priority ?? 'No priority' }}</Pick>
          <Pick v-if="cycles.length" label="Week" :now="cycleName ?? 'No week'" :options="cycleOptions" @pick="cycle = $event"><span class="cut">{{ cycleName ?? 'No week' }}</span></Pick>
          <Pick v-for="l in labelOptions.filter((o) => o.on)" :key="l.value" label="Label" :now="l.name" :options="labelOptions" @pick="toggleLabel"><i class="dot" :style="{ background: l.dot }"></i><span class="cut">{{ l.name }}</span></Pick>
          <Pick v-if="labelOptions.length && !picked.length" label="Label" :options="labelOptions" @pick="toggleLabel">Label</Pick>
          <Pick label="Due date" :now="due ? DAY.format(new Date(due)) : undefined" :options="[]">{{ due ? `Due ${DAY.format(new Date(due))}` : 'Due date' }}
            <template #more="{ close }"><label class="date">Due date<input type="date" max="2999-12-31" :value="due" @change="setDue" @keydown.enter.prevent="setDue($event); close()" /></label><button v-if="due" type="button" @click="due = ''; close()">No due date</button></template>
          </Pick>
        </div>
        <label v-if="kind === 'decision'">Project
          <select v-model="project" class="field">
            <option value="">No project</option>
            <option v-for="p in projects" :key="p.key" :value="p.key">{{ p.data.name }}</option>
          </select>
        </label>
      </template>
      <div class="actions">
        <button class="ghost" type="button" @click="emit('close')">Cancel</button>
        <button class="primary" type="submit">{{ kind === 'decision' ? 'Record' : changed ? 'Save' : 'Add' }}</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.side { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.side label { align-content: start; }
.side .field { box-sizing: border-box; height: 46px; }
.side.one { grid-template-columns: minmax(0, 1fr); }
.tickbox { display: flex; gap: 10px; align-items: flex-start; cursor: pointer; }
.tickbox input { flex: none; width: 18px; height: 18px; margin: 3px 0 0; accent-color: var(--primary); }
.tickbox span { color: var(--fg); }
.tickbox small { display: block; color: var(--muted); font-size: 13.5px; }
.field { color: var(--fg); }
.follows { display: flex; gap: 8px; align-items: center; margin: -6px 0 0; color: var(--muted); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chips :deep(.chip) { height: 34px; padding: 0 13px; font-size: 13.5px; color: var(--fg); }
/* The rows in the menu of the due date, over what a label in a dialog looks like. */
.chips .date { display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 8px 12px; font-size: 13.5px; }
.date input { border: 1px solid var(--line); border-radius: 9px; background: none; padding: 4px 8px; }
.dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
@media (min-width: 761px) and (min-height: 640px) {
  /* A chip's menu may go over the edge of the dialog. In a lower window or with many labels the dialog scrolls, so that its buttons stay in reach. */
  .compose:not(.long) { overflow: visible; }
  .compose textarea { max-height: calc(100dvh - 470px); }
}
@media (max-width: 760px) {
  .compose { box-sizing: border-box; width: 100vw; max-width: 100vw; max-height: 92dvh; margin: auto 0 0; padding: 26px 24px calc(env(safe-area-inset-bottom) + 24px); border-radius: 26px 26px 0 0; }
  .chips :deep(.chip) { height: 40px; font-size: 15px; }
  .actions button { flex: 1; justify-content: center; height: 48px; }
}
</style>
