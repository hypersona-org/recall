// The one search of the app: it looks in the questions that wait, the tasks with their comments and the memories. No
// browser or SDK here, so the dialog and the tests share it.
import { byPriority, has, plain, search, type Kept } from './find'
import type { Ask } from './kinds/ask'
import type { Task } from './kinds/task'
import type { Update } from './kinds/update'
import { splitQuestion } from './questions'
import { memoryText } from './text'

/** How many of each to show, so every group stays in view. */
const FIRST = 6

export interface Searched { waiting: Kept<Ask>[], tasks: Kept<Task>[], comments: Kept<Update>[], memories: Kept<{ body: string, kind?: string }>[], prefix?: string }
export interface Hits {
  questions: { key: string, title: string, from: string }[]
  tasks: { task: Kept<Task>, comment?: Kept<Update> }[]
  /** How many tasks hold the words, also the ones that are not shown. */
  allTasks: number
  memories: { key: string, title: string, kind?: string }[]
}

const isOpen = (task: Kept<Task>) => task.data.status !== 'Done'

/** What holds the words. Open tasks come before finished ones, and a dropped task is left out. */
export function searchAll({ waiting, tasks, comments, memories, prefix }: Searched, words: string): Hits {
  const wanted = words.trim()
  if (!wanted) return { questions: [], tasks: [], allTasks: 0, memories: [] }
  const kept = tasks.filter((task) => task.data.status !== 'Dropped')
  const found = search(kept, comments, wanted, prefix)
  const hits = kept.filter((task) => found.has(task.key)).sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || byPriority(a, b))
  return {
    questions: waiting.filter((ask) => has(plain(ask.data.question), wanted)).slice(0, FIRST)
      .map((ask) => ({ key: ask.key, title: splitQuestion(ask.data.question).title, from: ask.data.from })),
    tasks: hits.slice(0, FIRST).map((task) => ({ task, comment: found.get(task.key) })),
    allTasks: hits.length,
    memories: memories.filter((memory) => has(memory.data.body, wanted)).slice(0, FIRST)
      .map((memory) => ({ key: memory.key, title: memoryText(memory.data.body).title, kind: memory.data.kind })),
  }
}
