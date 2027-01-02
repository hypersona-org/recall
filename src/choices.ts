// What a task's details can be set to on this board. The bar for several tasks and the open task offer the same.
import { computed } from 'vue'
import { cyclesAround, whoHas } from './find'
import { byEnd } from './lanes'
import type { Board } from './store'
import { dayOf, weekWords } from './weeks'

const byName = (a: { data: { name: string } }, b: { data: { name: string } }) => a.data.name.localeCompare(b.data.name, 'en', { numeric: true })

export function choicesOf(board: Board) {
  const { labels, cycles, projects, tasks } = board.rows
  return {
    labels: computed(() => [...labels.value].sort(byName)),
    projects: computed(() => [...projects.value].sort(byEnd)),
    /** The weeks around today by their days, and which of them runs now. */
    cycles: computed(() => {
      const day = dayOf(new Date())
      return cyclesAround(cycles.value, day).near.map(({ key, data }) => ({ key, data: { ...data, name: weekWords({ key, data }) }, now: data.starts <= day && day <= data.ends }))
    }),
    /** The agents that have or had work here. */
    agents: computed(() => [...new Set(tasks.value.map((t) => whoHas(t.data)).filter((who): who is string => !!who && who !== 'you'))].sort((a, b) => a.localeCompare(b))),
  }
}
