<script setup lang="ts">
// What nobody planned yet, in groups, with the week it can be planned for beside it: tick tasks, see whether they fit, and
// plan them in one go. What is on hold stands last and can't be ticked. On a phone the week is a bar at the bottom.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import Priority from './Priority.vue'
import type { Boarding } from './boarding'
import { taskNumber } from './find'
import { inNumber } from './foryou'
import { lanesOf, waitsFor, type Around, type Lane, type Sign } from './lanes'
import { opened } from './opened'
import { datesIn, fits, inOrder, loadOf, waitingFor } from './planning'
import { plan } from './several'
import { column, keyNow, tone, type Board, type Task } from './store'
import { dayWords, inWeek, weekWords, type Week } from './weeks'

const props = defineProps<{ board: Board, tasks: Row<Task>[], boarding: Boarding, weeks: { now?: Week, near: Week[], next: Week[] }, around: Around, signs: Map<string, Sign | undefined> }>()
const { rows } = props.board
const FEW = 6
/** The first groups are open. A backlog can hold hundreds of tasks, so the others start as one line. */
const OPEN = 3

type Group = Omit<Lane, 'tasks'> & { tasks: Row<Task>[], hold?: boolean, dot?: string }
const groups = computed((): Group[] => {
  const free = props.tasks.filter((task) => !task.data.onHold)
  const lanes = lanesOf(free, props.boarding.group, { projects: rows.projects.value, labels: rows.labels.value }).filter((lane) => lane.tasks.length)
  const held = props.tasks.filter((task) => task.data.onHold)
  const sorted = (tasks: typeof props.tasks) => inOrder(tasks, props.boarding.order) as Row<Task>[]
  return [
    ...lanes.map((lane): Group => ({ ...lane, tasks: sorted(lane.tasks as Row<Task>[]), dot: lane.project ? `var(--spot-${tone(lane.project.data.name)})` : lane.label ? `var(--${tone(lane.label)})` : undefined })),
    ...(held.length ? [{ id: ' hold', name: 'On hold', hold: true, tasks: sorted(held) }] : []),
  ]
})
const turned = ref<string[]>([])
const name = (group: Group) => `${props.boarding.group} ${group.id}`
const isOpen = (group: Group, i: number) => (i < OPEN && !group.hold) !== turned.value.includes(name(group))
const turn = (group: Group) => { turned.value = turned.value.includes(name(group)) ? turned.value.filter((one) => one !== name(group)) : [...turned.value, name(group)] }
const whole = ref<string[]>([])
const few = (group: Group) => (whole.value.includes(name(group)) ? group.tasks : group.tasks.slice(0, FEW))
const side = (task: Row<Task>) => {
  const sign = props.signs.get(task.key)
  if (sign && sign.kind !== 'pulls') return sign.kind === 'due' ? sign.text.replace('Due ', 'By ') : sign.text
  const waits = waitsFor(task, props.around)
  return waits.length ? `Waits for ${waits.join(', ')}` : ''
}

const keys = ref<string[]>([])
const chosen = computed(() => {
  const now = new Set(keys.value.map((key) => props.board.tasks.currentKey(key)))
  return props.tasks.filter((task) => now.has(task.key) && !task.data.onHold)
})
const choose = (task: Row<Task>) => {
  const now = chosen.value.map(({ key }) => key)
  keys.value = now.includes(task.key) ? now.filter((key) => key !== task.key) : [...now, task.key]
}
const isChosen = (task: Row<Task>) => chosen.value.some(({ key }) => key === task.key)

/** The weeks to plan: the next one first, and the one that runs before it. */
const choices = computed(() => [...(props.weeks.now ? [props.weeks.now] : []), ...props.weeks.next])
const step = ref(0)
const start = computed(() => (props.weeks.now && props.weeks.next.length ? 1 : 0))
const at = computed(() => Math.min(Math.max(start.value + step.value, 0), choices.value.length - 1))
const week = computed((): Week | undefined => choices.value[at.value])
const title = computed(() => (!week.value ? '' : week.value.key === props.weeks.now?.key ? 'This week' : week.value.key === props.weeks.next[0]?.key ? 'Next week' : 'A later week'))
const forIt = computed(() => (title.value === 'A later week' ? weekWords(week.value!) : title.value.toLowerCase()))
const load = computed(() => {
  if (!week.value) return undefined
  const all = rows.tasks.value
  const now = props.weeks.now
  const weeks = new Map(rows.cycles.value.map((one) => [one.key, one]))
  const running = now ? all.filter((task) => inWeek(task, now, { now: now.key, weeks, waits: new Set(props.around.asks.keys()) }) && !task.data.onHold && task.data.readiness !== 'Backlog') : []
  const one = loadOf(week.value, all, { week: title.value === 'Next week' ? now : undefined, tasks: running }, new Date())
  const together = one.planned.length + one.left.length + chosen.value.length
  return { ...one, together, waits: waitingFor([...one.planned, ...one.left, ...chosen.value], props.around) }
})
const dates = computed(() => (week.value ? datesIn(week.value, { tasks: rows.tasks.value, projects: rows.projects.value, asks: props.board.waiting.value }).slice(0, 7) : []))
const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })

const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1)

const note = ref('')
function planThem() {
  if (!week.value) return
  const { steps } = plan(chosen.value, (task) => column(task as Row<Task>, props.board.waiting.value), { what: 'week', to: week.value.key, name: forIt.value })
  for (const { key, patch } of steps) props.board.tasks.update(key, patch)
  keys.value = []
  note.value = `${steps.length} planned for ${forIt.value}`
}
const picked = computed(() => opened.value && keyNow(props.board, 'tasks', opened.value))
</script>

<template>
  <div class="backlog" :class="{ choosing: chosen.length }">
    <div class="groups">
      <section v-for="(g, i) in groups" :key="g.id" :aria-label="g.name" :class="{ shut: !isOpen(g, i) }">
        <h2><button type="button" :aria-expanded="isOpen(g, i)" @click="turn(g)">
          <Icon :name="isOpen(g, i) ? 'down' : 'next'" :size="16" /><Icon v-if="g.hold" name="moon" :size="16" /><i v-else-if="g.dot" class="spot" :style="{ background: g.dot }"></i><Priority v-else-if="g.priority" :priority="g.priority" aria-hidden="true" />
          <span class="cut">{{ g.name }}</span><small>{{ g.tasks.length }}{{ g.hold ? ', no agent picks these up' : '' }}</small>
        </button></h2>
        <template v-if="isOpen(g, i)">
          <div v-for="t in few(g)" :key="t.key" class="line" :class="{ chosen: isChosen(t), picked: picked === t.key }" :data-task="t.key" @click="opened = t.key">
            <button v-if="!g.hold" type="button" class="tick" role="checkbox" :aria-checked="isChosen(t)" :aria-label="`Choose ${t.data.name}`" @click.stop="choose(t)"><i><Icon v-if="isChosen(t)" name="check" :size="13" /></i></button><span v-else></span>
            <Priority :priority="t.data.priority" />
            <span class="num">{{ taskNumber(t.data.number, board.prefix.value) }}</span>
            <button type="button" class="name" @click.stop="opened = t.key">{{ t.data.name }}</button>
            <span class="side">{{ side(t) }}</span>
          </div>
          <button v-if="g.tasks.length > few(g).length" type="button" class="rest" @click="whole = [...whole, name(g)]">{{ g.tasks.length - few(g).length }} more</button>
        </template>
      </section>
    </div>
    <aside aria-label="The week to plan">
      <div class="stay">
        <template v-if="week && load">
          <header>
            <span class="grow"><h2>{{ title }}</h2><p>{{ weekWords(week, true) }}</p></span>
            <button type="button" aria-label="The week before" :disabled="at === 0" @click="step = at - start - 1"><Icon name="back" :size="16" /></button>
            <button type="button" aria-label="The week after" :disabled="at === choices.length - 1" @click="step = at - start + 1"><Icon name="next" :size="16" /></button>
          </header>
          <dl>
            <div><dt>Planned already</dt><dd>{{ load.planned.length }}</dd></div>
            <div><dt>Chosen here</dt><dd>{{ chosen.length }}</dd></div>
            <div v-if="load.left.length"><dt>Still open this week</dt><dd>{{ load.left.length }}</dd></div>
            <div class="sum"><dt>Together</dt><dd>{{ load.together }}</dd></div>
          </dl>
          <p class="fits">{{ fits(load.together, load.lately) }}{{ load.waits ? ` ${load.waits === 1 ? 'One of them waits' : `${capital(inNumber(load.waits))} of them wait`} for your answer first.` : '' }}</p>
          <template v-if="dates.length">
            <h3>Dates {{ title === 'A later week' ? 'that week' : title.toLowerCase() }}</h3>
            <ul>
              <li v-for="(d, i) in dates" :key="i"><span>{{ DAY.format(new Date(d.day)) }}</span><a v-if="d.to" :href="d.to" :class="{ you: d.you }">{{ d.text }}</a><button v-else type="button" :class="{ you: d.you }" @click="opened = d.task">{{ d.text }}</button></li>
            </ul>
          </template>
          <button type="button" class="primary" :disabled="!chosen.length" @click="planThem">{{ chosen.length ? `Plan ${chosen.length} for ${forIt}` : 'Choose tasks to plan' }}</button>
          <p v-if="!weeks.next.length" class="fits">The next week is not on the board yet. Ask an agent to add it.</p>
        </template>
        <template v-else><h2>No week to plan yet</h2><p class="fits">Weeks are made by your agents. Ask one: “Add next week to the board.” Then you plan it here.</p></template>
        <p class="note" role="status">{{ note }}</p>
      </div>
    </aside>
    <div v-if="chosen.length && week" class="bottom"><span class="grow"><b>{{ chosen.length }} chosen</b><small>{{ load!.together }} together {{ title === 'A later week' ? 'that week' : title.toLowerCase() }}</small></span><button type="button" class="primary" @click="planThem">Plan for {{ title === 'A later week' ? dayWords(week.data.starts) : title.toLowerCase() }}</button></div>
    <div v-else-if="chosen.length" class="bottom"><span><b>No week to plan yet</b><small>Weeks are made by your agents. Ask one: “Add next week to the board.”</small></span></div>
  </div>
</template>

<style scoped>
.backlog { display: grid; grid-template-columns: minmax(0, 1fr) 380px; min-height: calc(100dvh - 72px); }
.groups { padding-bottom: 48px; }
h2 { font-size: 15px; line-height: 24px; letter-spacing: 0; }
.groups h2 button { display: flex; gap: 10px; align-items: center; width: 100%; padding: 18px 32px 8px; border: 0; background: none; font-weight: 600; text-align: left; cursor: pointer; }
.groups h2 svg, .groups h2 .spot { flex: none; }
.groups small { flex: none; color: var(--muted); font-size: 13.5px; font-weight: 400; }
.shut { border-bottom: 1px solid var(--line); }
.shut h2 button { padding-block: 14px; }
.shut h2 button:hover { background: var(--wash); }
.line { display: grid; grid-template-columns: 20px 15px 68px minmax(0, 1fr) auto; gap: 12px; align-items: center; min-height: 44px; padding: 6px 32px; border-bottom: 1px solid var(--line); cursor: pointer; content-visibility: auto; contain-intrinsic-height: auto 44px; }
.line:hover { background: var(--wash); }
.line.chosen, .line.picked { background: var(--tint); }
.tick { display: grid; place-items: center; width: 32px; height: 32px; margin: 0 -6px; padding: 0; border: 0; background: none; cursor: pointer; }
.tick i { display: grid; place-items: center; width: 18px; height: 18px; border: 1.5px solid #cfc9de; border-radius: 5px; background: var(--card); color: #fff; }
.tick[aria-checked='true'] i { border-color: var(--primary); background: var(--primary); }
.num, .side { color: var(--muted); font-size: 13.5px; line-height: 20px; white-space: nowrap; }
.side { max-width: 280px; overflow: hidden; text-overflow: ellipsis; }
.name { padding: 0; border: 0; background: none; line-height: 22px; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.rest { margin-left: 101px; padding: 10px 12px; border: 0; background: none; color: var(--muted); font-size: 13.5px; font-weight: 500; cursor: pointer; }
.rest:hover { color: var(--fg); }
aside { border-left: 1px solid var(--line); background: var(--wash); }
.stay { position: sticky; top: 72px; max-height: calc(100dvh - 72px); overflow-y: auto; padding: 24px; }
.stay header { display: flex; gap: 8px; align-items: flex-start; }
.stay h2 { font-size: 18px; line-height: 26px; letter-spacing: -0.012em; }
.stay header p { margin: 2px 0 0; color: var(--muted); font-size: 13.5px; }
.stay header button { display: grid; place-items: center; width: 36px; height: 36px; padding: 0; border: 1px solid #d8d3e4; border-radius: 10px; background: var(--card); cursor: pointer; }
.stay header button:disabled { opacity: 0.4; cursor: default; }
dl { margin: 18px 0 0; border: 1px solid var(--line); border-radius: 12px; background: var(--card); overflow: hidden; }
dl div { display: flex; justify-content: space-between; padding: 11px 16px; }
dl div + div { border-top: 1px solid var(--line); }
dd { margin: 0; font-weight: 600; }
.sum { background: var(--tint); font-weight: 500; }
.fits { margin: 12px 0 0; color: var(--muted); font-size: 13.5px; line-height: 20px; }
h3 { margin: 22px 0 6px; font-size: 13.5px; line-height: 20px; color: var(--muted); }
ul { margin: 0; padding: 0; list-style: none; }
li { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 8px; padding: 5px 0; line-height: 22px; }
li span { color: var(--muted); font-size: 13.5px; }
li a, li button { padding: 0; border: 0; background: none; font-size: 14px; text-align: left; text-decoration: none; overflow-wrap: anywhere; cursor: pointer; }
li a:hover, li button:hover { text-decoration: underline; text-underline-offset: 3px; }
.you { color: var(--amber); }
.stay .primary { margin-top: 20px; }
.stay .primary:disabled { opacity: 0.45; cursor: default; }
.note { margin: 12px 0 0; font-size: 13.5px; }
.bottom { display: none; }
@media (max-width: 1500px) { .groups h2 button, .line { padding-inline: 24px; } .rest { margin-left: 93px; } }
@media (max-width: 1180px) { .backlog { grid-template-columns: minmax(0, 1fr) 300px; } .side { max-width: 150px; } }
@media (max-width: 900px) and (min-width: 761px) { .side { display: none; } }
@media (max-width: 760px) {
  .backlog { display: block; min-height: 0; }
  aside { display: none; }
  .groups { padding-top: 6px; }
  .choosing { padding-bottom: 76px; }
  .groups h2 button { min-height: 48px; padding: 14px 16px 8px; }
  .line { grid-template-columns: 24px 15px minmax(0, 1fr); gap: 2px 10px; padding: 10px 16px; min-height: 52px; contain-intrinsic-height: auto 64px; }
  .tick { width: 44px; height: 44px; margin: -10px; }
  .tick i { width: 22px; height: 22px; border-radius: 7px; }
  .num { display: none; }
  .side { grid-column: 3; max-width: none; }
  .side:empty { display: none; }
  .rest { margin-left: 53px; }
  .bottom { position: fixed; z-index: 15; left: 0; right: 0; bottom: calc(71px + env(safe-area-inset-bottom)); display: flex; gap: 12px; align-items: center; padding: 10px 16px; border-top: 1px solid var(--line); background: var(--card); box-shadow: 0 -12px 32px -12px rgb(23 16 47 / 0.24); }
  .bottom small { display: block; color: var(--muted); font-size: 13.5px; line-height: 18px; }
  .bottom .primary { height: 44px; }
}
</style>
