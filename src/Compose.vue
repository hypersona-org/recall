<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { kindAddress } from './memories'
import type { Board } from './store'

export type Making = 'task' | 'project' | 'memory' | { decision: string } | { task: string }

const props = defineProps<{ board: Board, what: Making }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())

const kind = computed(() => (typeof props.what === 'string' ? props.what : 'decision' in props.what ? 'decision' : 'task'))
/** The project a new task or decision goes in, when it is made from a project page. */
const inProject = computed(() => (typeof props.what === 'object' ? ('decision' in props.what ? props.what.decision : props.what.task) : ''))
const TITLES = { task: 'New task', project: 'New project', memory: 'New memory', decision: 'Record a decision' }

const name = ref('')
const text = ref('')
const project = ref(inProject.value)
const forAgent = ref('')
const line = ref('')
/** The lines a task can be done through: the project's own when it has some, else all of the persona's. */
const lines = computed(() => {
  const used = props.board.rows.projects.value.find((p) => p.key === project.value)?.data.lines ?? []
  const all = props.board.rows.lines.value
  return used.length ? all.filter((l) => used.includes(l.key)) : all
})
const command = ref('')
const due = ref('')
const memoryKind = ref<'Preference' | 'Fact' | 'Project' | 'Person'>('Preference')
const about = ref('you')
const agents = computed(() => [...new Set(props.board.rows.tasks.value.flatMap((t) => [t.data.claimedBy, t.data.for]).filter((a): a is string => !!a && a !== 'you'))])
const now = () => new Date().toISOString()

function save() {
  const b = props.board
  if (kind.value === 'task') {
    b.tasks.insert({
      name: name.value.trim(), status: 'Open', from: 'you', dateCreated: now(),
      ...(text.value.trim() ? { description: text.value.trim() } : {}),
      ...(project.value ? { project: project.value } : {}),
      ...(forAgent.value ? { for: forAgent.value } : {}),
      ...(line.value ? { line: line.value } : {}),
      ...(command.value.trim() ? { command: command.value.trim() } : {}),
      ...(due.value ? { due: new Date(due.value).toISOString() } : {}),
    })
  } else if (kind.value === 'project') {
    const row = b.projects.insert({
      name: name.value.trim(), from: 'you', stage: 'Planning', dateCreated: now(),
      ...(text.value.trim() ? { description: text.value.trim() } : {}),
    })
    location.hash = `#/project/${encodeURIComponent(row.key)}`
  } else if (kind.value === 'memory') {
    b.memories.insert({ body: text.value.trim(), kind: kindAddress(memoryKind.value), about: about.value.trim() || 'you', writer: 'you', learned: now() })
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
  <dialog ref="dialog" aria-labelledby="compose-title" @close="emit('close')">
    <form @submit.prevent="save">
      <h2 id="compose-title">{{ TITLES[kind] }}</h2>
      <template v-if="kind === 'memory'">
        <label>What agents should know<textarea v-model="text" class="field" rows="3" required placeholder="Prefers appointments after 16:00 on weekdays"></textarea></label>
        <div class="side">
          <label>Kind
            <select v-model="memoryKind" class="field"><option>Preference</option><option>Fact</option><option>Person</option><option>Project</option></select>
          </label>
          <label>About<input v-model="about" class="field" placeholder="you, Sam, Planner app" /></label>
        </div>
        <p class="muted" style="margin: 0; font-size: 12.5px">Memories are sensitive: only agents you allowed to read them see this.</p>
      </template>
      <template v-else>
        <label>{{ kind === 'decision' ? 'What you decided' : 'Name' }}<input v-model="name" class="field" required :placeholder="kind === 'decision' ? 'Ship 0.3 on Friday' : kind === 'project' ? 'Planner app' : 'Write release notes for 0.3'" /></label>
        <label>{{ kind === 'decision' ? 'Because' : 'Description' }}<textarea v-model="text" class="field" rows="2"></textarea></label>
        <label v-if="kind !== 'project'">Project
          <select v-model="project" class="field">
            <option value="">No project</option>
            <option v-for="p in board.rows.projects.value" :key="p.key" :value="p.key">{{ p.data.name }}</option>
          </select>
        </label>
        <label v-if="kind === 'task' && lines.length">Line
          <select v-model="line" class="field">
            <option value="">No line, a one-off task</option>
            <option v-for="l in lines" :key="l.key" :value="l.key">{{ l.data.name }}</option>
          </select>
        </label>
        <div v-if="kind === 'task'" class="side three">
          <label>For
            <select v-model="forAgent" class="field"><option value="">Any agent</option><option value="you">You</option><option v-for="a in agents" :key="a" :value="a">{{ a }}</option></select>
          </label>
          <label>Skill or command<input v-model="command" class="field mono" placeholder="/review" /></label>
          <label>Due<input v-model="due" class="field" type="datetime-local" /></label>
        </div>
      </template>
      <div class="actions">
        <button class="ghost" type="button" @click="emit('close')">Cancel</button>
        <button class="primary" type="submit">{{ kind === 'decision' ? 'Record' : 'Add' }}</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.side { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.side label { align-content: end; }
@media (max-width: 760px) {
  .three { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .three label:last-child { grid-column: 1 / -1; }
}
</style>
