// What a line's page says: how its results went, what is on it and how often the person reviews. No browser or SDK here.
import { firstReviews } from './agents'
import type { Kept } from './find'
import { inNumber } from './foryou'
import type { Line, LineReview } from './kinds/line'
import type { Review } from './kinds/review'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'

/** How often the person reviews, as it stands in the list and as the last step of the path. */
export const REVIEWS: Record<LineReview, { title: string, text: string }> = {
  EveryResult: { title: 'You review every result', text: 'Nothing is done before you approve it.' },
  FirstResults: { title: 'You review the first five', text: 'After you approved five results, the next ones are done without you.' },
  NoReview: { title: 'You review nothing', text: 'Agents finish on their own. You can still open every result.' },
}

export const tasksOn = <T extends Kept<Task>>(line: string, tasks: T[]) => tasks.filter(({ data }) => data.line === line)
/** The tasks of a line that are not finished. */
export const openOn = <T extends Kept<Task>>(line: string, tasks: T[]) => tasksOn(line, tasks).filter(({ data }) => data.status !== 'Done' && data.status !== 'Dropped')
/** What an agent has in hand or sent to review comes before what nobody took. */
export const onItNow = <T extends Kept<Task>>(line: string, tasks: T[]) => openOn(line, tasks).sort((a, b) => Number(a.data.status === 'Open') - Number(b.data.status === 'Open'))

export interface Went { key: string, task: string, name: string, approved: boolean }
const LAST = 8
/** The last eight tasks whose result was reviewed, the oldest first, and whether the first result was approved. */
export function howItWent(line: string, rows: { tasks: Kept<Task>[], runs: Kept<Run>[], reviews: Kept<Review>[] }): Went[] {
  const onLine = new Set(rows.runs.filter(({ data }) => data.line === line).map((run) => run.key))
  return firstReviews(rows.reviews.filter(({ data }) => onLine.has(data.run))).slice(-LAST)
    .map(({ key, data }) => ({ key, task: data.task, name: rows.tasks.find((task) => task.key === data.task)?.data.name ?? 'A task that is gone', approved: data.verdict === 'Approved' }))
}
export function wentInWords(went: Went[]): string {
  const approved = went.filter((one) => one.approved).length
  const back = went.length - approved
  if (!went.length) return 'You have not reviewed a result yet.'
  if (!back || !approved) return `${['It was', 'Both were'][went.length - 1] ?? `All ${inNumber(went.length).toLowerCase()} were`} ${back ? 'sent back' : 'approved'} the first time.`
  return `${inNumber(approved)} approved the first time, ${inNumber(back).toLowerCase()} sent back.`
}

/** Who may take a line's tasks. */
export const agentsInWords = (line: Line) => (line.agents?.length ? line.agents.join(', ') : 'Any agent')
