// Where a person can go in Recall, for the side navigation and the tabs of a phone. No browser or SDK here.
import type { Kept } from './find'
import { byEnd } from './lanes'
import type { Project } from './kinds/project'
import type { Task } from './kinds/task'

export type Place = 'today' | 'you' | 'tasks' | 'agents' | 'lines' | 'memory' | 'timeline' | 'more'

/** The place that a page of the address belongs to: a project is opened from Tasks, a line from Lines, and results stand beside the questions. */
export function placeOf(page: string): Place | undefined {
  if (['tasks', 'board', 'backlog', 'projects', 'project'].includes(page)) return 'tasks'
  if (page === 'review') return 'you'
  if (page === 'line' || page === 'lines') return 'lines'
  return (['today', 'you', 'agents', 'memory', 'timeline', 'more'] as const).find((place) => place === page)
}

export interface OpenProject { key: string, name: string, open: number }

/** The projects that still go on, the one that ends first at the top, each with how many of its tasks are not finished. */
export function openProjects(projects: Kept<Project>[], tasks: Kept<Task>[]): OpenProject[] {
  const open = new Map<string, number>()
  for (const { data } of tasks) {
    if (data.project && data.status !== 'Done' && data.status !== 'Dropped') open.set(data.project, (open.get(data.project) ?? 0) + 1)
  }
  // An area never ends, so it is not what the person works towards: it stands under All projects.
  return projects.filter((project) => project.data.stage !== 'Finished' && !project.data.ongoing).sort(byEnd)
    .map(({ key, data }) => ({ key, name: data.name, open: open.get(key) ?? 0 }))
}

/** Whether everything is kept in the person's Hypersona, in words. */
export const savedState = (pending: number) => (pending ? `${pending} change${pending === 1 ? '' : 's'} not saved yet` : 'Everything saved')
