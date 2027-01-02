<script setup lang="ts">
// Tasks as cards in rows and columns: a row for each project, or for what the person picked, and To do, Working, In review
// and Done over them. A row shows two cards in a column and folds to one line. On a phone a row is a card of its own with
// the four numbers, and pressing one shows its tasks. Dragging a card hands it on; the open card has the same moves.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import Priority from './Priority.vue'
import TaskCard from './TaskCard.vue'
import { isFolded, turn, type Boarding } from './boarding'
import { choicesOf } from './choices'
import { changed, whoHas } from './find'
import { words } from './finding'
import { cellsOf, endWords, lanesOf, nextMilestone, progressOf, STANDS, standOf, type Lane, type Sign, type Stand } from './lanes'
import { canMoveTo, moved } from './moves'
import { useNarrow } from './narrow'
import { opened } from './opened'
import { clock, colour, isToday, keyNow, tone, type Board, type Task } from './store'
import { dayWords } from './weeks'

const props = defineProps<{ board: Board, tasks: Row<Task>[], signs: Map<string, Sign | undefined>, last: string }>()
const boarding = defineModel<Boarding>('boarding', { required: true })
const { rows } = props.board
const narrow = useNarrow()
const { planning } = choicesOf(props.board)
const FEW = 2
/** More agents than this stand together on one line. */
const AGENTS = 5

type Drawn = Omit<Lane, 'tasks'> & { cells: Record<Stand, Row<Task>[]>, count: number, start: number }
const drawn = (lane: Lane): Drawn => {
  const cells = cellsOf(lane.tasks, props.signs) as Drawn['cells']
  return { ...lane, cells, count: lane.tasks.length, start: cells.Open.filter((t) => !['waits', 'you'].includes(props.signs.get(t.key)?.kind ?? '')).length }
}
const everyAgent = ref(false)
const lanes = computed((): Drawn[] => {
  const all = lanesOf(props.tasks, boarding.value.rows, { projects: rows.projects.value, labels: rows.labels.value })
    .filter((lane) => lane.tasks.length || (!boarding.value.hide && lane.id))
  if (boarding.value.rows !== 'agent' || everyAgent.value) return all.map(drawn)
  const others = all.filter(({ id }) => id && id !== 'you').slice(AGENTS)
  if (others.length < 2) return all.map(drawn)
  const rest: Lane = { id: ' rest', name: `${others.length} more agents`, tasks: others.flatMap((lane) => lane.tasks) }
  return [...all.filter((lane) => lane.id && !others.includes(lane)), rest, ...all.filter((lane) => !lane.id)].map(drawn)
})
const isRest = (lane: Drawn) => lane.id === ' rest'
const heads = computed(() => cellsOf(props.tasks, props.signs))
const firstArea = computed(() => lanes.value.find((lane) => lane.area))
const folded = (lane: Drawn) => isRest(lane) || (boarding.value.rows !== 'none' && isFolded(lane, boarding.value))
const fold = (lane: Drawn) => { if (isRest(lane)) everyAgent.value = true; else boarding.value = turn(lane, boarding.value) }

/** The cells that show all of their tasks, and on a phone the one of each row that is open. */
const whole = ref<string[]>([])
const cell = (lane: Drawn, stand: Stand) => `${boarding.value.rows} ${lane.id} ${stand}`
const few = (lane: Drawn, stand: Stand) => (boarding.value.rows === 'none' || narrow.value || whole.value.includes(cell(lane, stand)) ? lane.cells[stand] : lane.cells[stand].slice(0, FEW))
const shown = ref<Record<string, Stand | undefined>>({})
const look = (lane: Drawn, stand: Stand) => { const key = `${boarding.value.rows} ${lane.id}`; shown.value = { ...shown.value, [key]: lookedAt(lane) === stand ? undefined : stand } }
/** The column a phone shows of a row: the one the person picked, and while they search the first that has something. */
const searching = computed(() => !!words.value.trim())
function lookedAt(lane: Drawn) {
  const key = `${boarding.value.rows} ${lane.id}`
  return key in shown.value || !searching.value ? shown.value[key] : STANDS.find(({ stand }) => lane.cells[stand].length)?.stand
}

const names = computed(() => new Map(rows.projects.value.map((project) => [project.key, project.data.name])))
const projectOf = (task: Row<Task>) => (boarding.value.rows === 'project' ? undefined : names.value.get(task.data.project ?? ''))
const progress = computed(() => {
  const by = new Map<string, Row<Task>[]>()
  for (const task of rows.tasks.value) if (task.data.project) by.set(task.data.project, [...(by.get(task.data.project) ?? []), task])
  return (lane: Drawn) => progressOf(by.get(lane.id) ?? []).percent
})
const next = (lane: Drawn) => {
  const step = lane.project && nextMilestone(lane.project.data)
  return step && (step.due ? `${step.name} on ${dayWords(step.due)}` : step.name)
}
const spot = (lane: Drawn) => `var(--spot-${tone(lane.project?.data.name)})`
const linkOf = (lane: Drawn) => (lane.project ? `#/project/${encodeURIComponent(lane.id)}` : lane.agent && lane.agent !== 'you' ? `#/agents/${encodeURIComponent(lane.agent)}` : undefined)
/** What an agent is doing, and when it was last heard, by what it has here. */
const doing = (lane: Drawn) => {
  if (!lane.agent) return lane.start ? `${lane.start} can start now` : 'Nothing can start yet'
  if (lane.agent === 'you') return `${lane.count - lane.cells.Done.length} yours to do`
  const heard = lane.cells.Working.map((task) => changed(task.data)).sort((a, b) => a.localeCompare(b)).at(-1)
  return heard ? `Working, ${isToday(heard) ? clock(heard) : dayWords(heard)}` : lane.cells.Review.length ? 'Waits for a review' : 'Nothing in hand'
}
const faces = (tasks: Row<Task>[]) => [...new Set(tasks.map((task) => whoHas(task.data)).filter((who) => who !== undefined))].slice(0, 7)
const open = (lane: Drawn) => lane.count - lane.cells.Done.length

const picked = computed(() => opened.value && keyNow(props.board, 'tasks', opened.value))
/** The card in hand, and the row it was picked up from. */
const dragged = ref<{ key: string, from: string }>()
/** Anything else that is dragged, such as the name of a project or some words, is no card. */
function pickUp({ target }: DragEvent) {
  const card = target instanceof Element ? target.closest<HTMLElement>('[data-task]') : null
  const row = card?.closest<HTMLElement>('[data-row]')
  dragged.value = card && row ? { key: card.dataset.task!, from: row.dataset.row! } : undefined
}
/** A card that is put in another row goes to that project or gets that priority; the other rows are not the person's to set.
 * In its own row it keeps what it has, also when that is a project or priority this device does not know (yet). */
function drop(lane: Drawn, stand: Stand) {
  const card = dragged.value
  dragged.value = undefined
  const task = card && props.board.rows.tasks.value.find(({ key }) => key === props.board.tasks.currentKey(card.key))
  if (!task || (stand !== standOf(task.data) && !canMoveTo(stand))) return
  const patch: Partial<Task> = stand !== standOf(task.data) && canMoveTo(stand) ? moved(stand, new Date(), task.data, planning.value) : {}
  const another = lane.id !== card.from
  if (another && boarding.value.rows === 'project' && lane.id !== (task.data.project ?? '')) Object.assign(patch, { project: lane.id || undefined, milestone: undefined })
  if (another && boarding.value.rows === 'priority' && lane.priority !== task.data.priority) Object.assign(patch, { priority: lane.priority })
  if (Object.keys(patch).length) props.board.tasks.update(task.key, { dateModified: new Date().toISOString(), ...patch })
}
</script>

<template>
  <div v-if="narrow" class="planes">
    <template v-for="lane in lanes" :key="lane.id">
      <h2 v-if="lane === firstArea" class="areas">Areas, work that goes on</h2>
      <button v-if="folded(lane)" type="button" class="flat" :aria-expanded="false" @click="fold(lane)"><b class="grow cut">{{ lane.name }}</b><span>{{ open(lane) }} open, {{ lane.cells.Done.length }} done</span><Icon name="next" :size="16" /></button>
      <section v-else class="plane" :aria-label="lane.name">
        <header v-if="boarding.rows !== 'none'">
          <component :is="linkOf(lane) ? 'a' : 'span'" class="nm" :href="linkOf(lane)">
            <i v-if="lane.project" class="spot" :style="{ background: spot(lane) }"></i>
            <span v-else-if="lane.agent" class="face" :class="{ me: lane.agent === 'you' }" :style="lane.agent === 'you' ? {} : { background: colour(lane.agent) }">{{ lane.agent === 'you' ? board.name[0]?.toUpperCase() : '' }}</span>
            <Priority v-else-if="lane.priority" :priority="lane.priority" aria-hidden="true" />
            <span class="grow">{{ lane.name }}</span><Icon v-if="linkOf(lane)" name="next" :size="16" />
          </component>
          <p v-if="lane.project && !lane.project.data.ongoing">{{ [endWords(lane.project.data), next(lane)].filter(Boolean).join(' · ') }}</p>
          <p v-else-if="boarding.rows === 'agent'">{{ doing(lane) }}</p>
          <span v-if="lane.project && !lane.project.data.ongoing" class="track"><i :style="{ width: `${progress(lane)}%`, background: spot(lane) }"></i></span>
        </header>
        <div class="four" role="group" :aria-label="`${lane.name}, by status`">
          <button v-for="s in STANDS" :key="s.stand" type="button" :aria-pressed="lookedAt(lane) === s.stand" :disabled="!lane.cells[s.stand].length" @click="look(lane, s.stand)"><b>{{ lane.cells[s.stand].length }}</b>{{ s.label }}</button>
        </div>
        <div v-if="lookedAt(lane)" class="cell">
          <TaskCard v-for="t in lane.cells[lookedAt(lane)!]" :key="t.key" :board="board" :task="t" :sign="signs.get(t.key)" :project="projectOf(t)" :faceless="boarding.rows === 'agent'" :picked="picked === t.key" @open="opened = t.key" />
        </div>
      </section>
    </template>
  </div>

  <div v-else class="board" :class="{ plain: boarding.rows === 'none' }" @dragstart="pickUp" @dragend="dragged = undefined">
    <div class="line heads">
      <span v-if="boarding.rows !== 'none'"></span>
      <h2 v-for="s in STANDS" :key="s.stand"><i class="spot" :style="{ background: s.dot }"></i>{{ s.label }} <small>{{ heads[s.stand].length }}</small></h2>
    </div>
    <template v-for="lane in lanes" :key="lane.id">
      <h2 v-if="lane === firstArea" class="areas">Areas, work that goes on</h2>
      <section class="line" :class="{ flat: folded(lane) }" :aria-label="lane.name" :data-row="lane.id">
        <header v-if="boarding.rows !== 'none'">
          <div class="nm" :class="{ wide: boarding.rows === 'agent' && !isRest(lane) }">
            <button type="button" class="fold" :aria-expanded="!folded(lane)" :aria-label="folded(lane) ? `Open ${lane.name}` : `Fold ${lane.name}`" @click="fold(lane)">
              <span v-if="lane.agent" class="face" :class="{ me: lane.agent === 'you' }" :style="lane.agent === 'you' ? {} : { background: colour(lane.agent) }">{{ lane.agent === 'you' ? board.name[0]?.toUpperCase() : '' }}</span>
              <i v-else-if="boarding.rows === 'agent' && !isRest(lane)" class="nobody"></i>
              <Icon v-else :name="folded(lane) ? 'next' : 'down'" :size="16" />
            </button>
            <Priority v-if="boarding.rows === 'priority' && lane.priority" :priority="lane.priority" aria-hidden="true" />
            <i v-if="lane.label" class="spot" :style="{ background: `var(--${tone(lane.label)})` }"></i>
            <a v-if="linkOf(lane)" :href="linkOf(lane)" class="grow">{{ lane.name }}</a><span v-else class="grow">{{ lane.name }}</span>
          </div>
          <template v-if="!folded(lane)">
            <template v-if="lane.project && !lane.project.data.ongoing">
              <p>{{ endWords(lane.project.data) }}</p>
              <span class="track" role="img" :aria-label="`${progress(lane)}% done`"><i :style="{ width: `${progress(lane)}%`, background: spot(lane) }"></i></span>
              <p v-if="next(lane)" class="next"><Icon name="flag" :size="14" /><span>{{ next(lane) }}</span></p>
            </template>
            <p v-else-if="boarding.rows === 'agent'" class="does">{{ doing(lane) }}</p>
          </template>
        </header>
        <div v-for="s in STANDS" :key="s.stand" class="cell" :class="{ done: s.stand === 'Done' }" :data-stand="s.stand" role="group" :aria-label="s.label" @dragover="dragged && $event.preventDefault()" @drop="drop(lane, s.stand)">
          <template v-if="folded(lane)">
            <span v-if="lane.cells[s.stand].length" class="number">{{ lane.cells[s.stand].length }}<span v-if="s.stand !== 'Done'" class="who"><span v-for="who in faces(lane.cells[s.stand])" :key="who" class="face" :class="{ me: who === 'you' }" :title="who === 'you' ? 'You' : who" :style="who === 'you' ? {} : { background: colour(who) }">{{ who === 'you' ? board.name[0]?.toUpperCase() : '' }}</span></span></span>
          </template>
          <template v-else>
            <template v-if="s.stand === 'Done'"><button v-for="t in few(lane, s.stand)" :key="t.key" type="button" class="tick" :data-task="t.key" draggable="true" @click="opened = t.key"><Icon name="check" :size="15" /><span>{{ t.data.name }}</span></button></template>
            <TaskCard v-for="t in few(lane, s.stand)" v-else :key="t.key" :board="board" :task="t" :sign="signs.get(t.key)" :project="projectOf(t)" :faceless="boarding.rows === 'agent'" :picked="picked === t.key" draggable="true" @open="opened = t.key" />
            <button v-if="lane.cells[s.stand].length > few(lane, s.stand).length" type="button" class="rest" @click="whole = [...whole, cell(lane, s.stand)]">{{ lane.cells[s.stand].length - few(lane, s.stand).length }} more{{ s.stand === 'Done' && last ? ` ${last}` : '' }}</button>
          </template>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.board { padding-bottom: 28px; }
.line { display: grid; grid-template-columns: 212px repeat(3, minmax(0, 1fr)) 200px; gap: 0 12px; align-items: start; padding: 14px 32px; border-bottom: 1px solid var(--line); }
.plain .line { grid-template-columns: repeat(3, minmax(0, 1fr)) 240px; border: 0; }
/* The heads stay in sight under the bar of the page, while the rows scroll. */
.heads, .plain .heads { position: sticky; z-index: 3; top: 72px; height: 44px; padding-block: 0; align-items: center; background: var(--wash); border-bottom: 1px solid var(--line); }
.heads h2 { display: flex; gap: 7px; align-items: center; font-size: 13.5px; line-height: 20px; letter-spacing: 0; white-space: nowrap; }
.heads small { font-size: 13.5px; font-weight: 400; color: var(--muted); }
.areas { padding: 20px 56px 8px; font-size: 13.5px; line-height: 20px; letter-spacing: 0; color: var(--muted); border-bottom: 1px solid var(--line); }
header { min-width: 0; padding-right: 12px; }
.nm { display: flex; gap: 8px; align-items: flex-start; font-weight: 600; line-height: 22px; overflow-wrap: anywhere; }
.nm a { text-decoration: none; }
.nm a:hover { text-decoration: underline; text-underline-offset: 3px; }
.nm .priority, .nm .spot { margin-top: 4px; }
.nm .spot { margin-top: 7px; }
.fold { flex: none; display: grid; place-items: center; width: 24px; height: 24px; margin: -1px -4px 0 -4px; padding: 0; border: 0; border-radius: 6px; background: none; color: #8f8aa3; cursor: pointer; }
.fold:hover { background: var(--soft); color: var(--fg); }
.wide { align-items: center; }
.wide .fold { width: 28px; height: 28px; margin: 0; }
.wide .face, .nobody { width: 28px; height: 28px; font-size: 13px; }
.nobody { border: 1.5px dashed #bdb6d0; border-radius: 50%; }
header p { margin: 4px 0 0; padding-left: 24px; font-size: 13.5px; line-height: 20px; color: var(--muted); }
header .does { margin: 0; padding-left: 36px; }
.track { display: block; height: 5px; border-radius: 9px; overflow: hidden; background: #e4e0ee; }
.track i { display: block; height: 100%; border-radius: 9px; }
header .track { margin: 10px 0 8px 24px; }
.next { display: flex; gap: 6px; align-items: flex-start; }
.next svg { flex: none; margin-top: 3px; }
.cell { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; align-content: start; min-height: 24px; align-self: stretch; }
.done { gap: 6px; padding-top: 2px; }
.tick { display: grid; grid-template-columns: 15px minmax(0, 1fr); gap: 6px; padding: 0; border: 0; background: none; color: var(--muted); font-size: 13px; line-height: 18px; text-align: left; overflow-wrap: anywhere; cursor: pointer; content-visibility: auto; contain-intrinsic-height: auto 18px; }
.tick:hover { color: var(--fg); }
.tick svg { color: var(--spot-green); margin-top: 2px; }
.rest { justify-self: start; padding: 2px 11px; border: 0; border-radius: 6px; background: none; color: var(--muted); font-size: 13.5px; font-weight: 500; line-height: 20px; cursor: pointer; }
.rest:hover { background: var(--soft); color: var(--fg); }
.done .rest { padding: 0 6px 0 21px; font-size: 13px; line-height: 18px; color: var(--fg); }
.line.flat { align-items: center; min-height: 52px; padding-block: 0; }
.line.flat:hover { background: var(--card); }
.line.flat .cell { align-content: center; }
.line.flat .wide .face { width: 24px; height: 24px; }
.number { display: flex; gap: 6px; align-items: center; font-size: 13.5px; color: var(--muted); }
.who { display: flex; gap: 4px; }
.who .face { width: 20px; height: 20px; }
@media (max-width: 1500px) { .line { padding-inline: 24px; } .areas { padding-inline: 48px 24px; } }
@media (max-width: 1240px) { .line { grid-template-columns: 170px repeat(3, minmax(0, 1fr)) 140px; } }
@media (max-width: 860px) { .line { grid-template-columns: 130px repeat(3, minmax(0, 1fr)) 96px; gap: 0 8px; } }

.plane { padding: 16px; border-top: 8px solid var(--wash); background: var(--card); }
.plane .nm { gap: 9px; align-items: center; min-height: 28px; font-size: 16px; text-decoration: none; }
.plane .nm .spot { margin: 0; }
.plane header { padding: 0; margin-bottom: 12px; }
.plane header p { margin: 2px 0 10px; padding-left: 17px; }
.plane .track { margin: 0; }
.four { display: grid; grid-template-columns: repeat(4, 1fr); overflow: hidden; border: 1px solid var(--line); border-radius: 11px; }
.four button { padding: 8px 0 7px; border: 0; border-left: 1px solid var(--line); background: none; color: var(--muted); font-size: 13px; line-height: 18px; text-align: center; cursor: pointer; }
.four button:first-child { border-left: 0; }
.four b { display: block; font-size: 17px; line-height: 22px; color: var(--fg); }
.four [aria-pressed='true'], .four [aria-pressed='true'] b { background: var(--primary); color: #fff; }
.four [disabled] { cursor: default; }
.four [disabled] b { color: var(--muted); font-weight: 500; }
.plane .cell { margin-top: 12px; }
@media (max-width: 760px) {
  .areas { padding: 16px 16px 0; border: 0; border-top: 8px solid var(--wash); background: var(--card); }
  .planes > .flat { display: flex; gap: 12px; align-items: center; width: 100%; min-height: 48px; padding: 0 16px; border: 0; background: var(--card); color: inherit; box-shadow: inset 0 -1px var(--line); text-align: left; cursor: pointer; }
  .planes > .flat b { font-weight: 500; }
  .planes > .flat span { font-size: 13.5px; color: var(--muted); white-space: nowrap; }
  .planes svg { flex: none; }
}
</style>
