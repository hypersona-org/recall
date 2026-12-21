// One night of work: which open tasks to tidy, and the changes themselves.
//
// The rules are plain code, not a model, so a recording comes out the same every time and the README can say exactly
// what the agent does. It only ever changes a task and never deletes one, so every change can be undone from Activity.
import { taskShape } from '../src/kinds/task.ts'
import { updateShape } from '../src/kinds/update.ts'
import { AGENT } from './agent.mjs'

/** A night that wants to change more than this stops here and says so: a tidy-up is small. */
export const MOST = 20

const tidyName = (name) => {
  const text = name.trim().replaceAll(/\s+/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
const withoutEndMarks = (text) => {
  let end = text.length
  while (end > 0 && '.!'.includes(text[end - 1])) end--
  return text.slice(0, end)
}
const sameTask = (task) => `${task.project ?? ''}\n${withoutEndMarks(tidyName(task.name).toLowerCase())}`
const byAge = (a, b) => a.data.dateCreated.localeCompare(b.data.dateCreated) || a.resource.localeCompare(b.resource)

/** Nine in the morning, local time, on the day of `now`. */
function thisMorning(now) {
  const morning = new Date(now)
  morning.setHours(9, 0, 0, 0)
  return morning
}

/**
 * What to change, oldest task first. Only open tasks nobody claimed are looked at:
 * - a second task with the same name in the same project is dropped, pointing at the first;
 * - a task that was due before today is moved to this morning, unless it waits in the backlog;
 * - a name with loose spaces or a small first letter is tidied.
 */
export function plan(tasks, now) {
  const open = tasks.filter(({ data }) => data.status === 'Open' && !data.claimedBy).sort(byAge)
  const first = new Map()
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const changes = []
  for (const entity of open) {
    const { data } = entity
    const name = tidyName(data.name)
    const earlier = first.get(sameTask(data))
    if (earlier) {
      changes.push({
        entity,
        data: {
          ...data, status: 'Dropped', duplicateOf: earlier.resource,
          result: `The same as "${tidyName(earlier.data.name)}", which is older`,
        },
        why: `dropped "${name}", it was on the list twice`,
      })
      continue
    }
    first.set(sameTask(data), entity)
    const next = { ...data }
    const reasons = []
    if (data.due && data.readiness !== 'Backlog' && new Date(data.due) < today) {
      next.due = thisMorning(now).toISOString()
      reasons.push(`moved "${name}" to today, it was due ${data.due.slice(0, 10)}`)
    }
    if (name !== '' && name !== data.name) {
      next.name = name
      reasons.push(`tidied the name "${name}"`)
    }
    if (reasons.length > 0) changes.push({ entity, data: next, why: reasons.join(' and ') })
  }
  return changes
}

/** The note the person finds in the morning. */
export function note(done, skipped, left) {
  const lines = done.map(({ why }) => `- ${why.charAt(0).toUpperCase()}${why.slice(1)}`)
  const count = done.length === 1 ? '1 task' : `${done.length} tasks`
  const more = [
    skipped.length > 0 ? `${skipped.length} changed while I worked, so I left them alone.` : '',
    left > 0 ? `${left} more could be tidied. I stop at ${MOST} a night.` : '',
  ].filter(Boolean)
  return [`I tidied ${count} last night:`, ...lines, ...more,
    'You can undo each change under Activity in Hypersona.'].join('\n')
}

/** True when the server says the task is no longer the one that was read. */
const changedMeanwhile = (error) => error?.status === 412 || error?.status === 404

/** Does the night's work with `client`, or only says what it would do with `dryRun`. */
export async function work(client, { now = new Date(), dryRun = false, log = console.log } = {}) {
  const tasks = await client.shape(taskShape, { container: 'Tasks' })
  const wanted = plan(await tasks.list(), now)
  const tonight = wanted.slice(0, MOST)
  const left = wanted.length - tonight.length
  if (dryRun) {
    for (const { why } of tonight) log(`Would have ${why}`)
    if (tonight.length === 0) log('Nothing to tidy')
    return { done: [], skipped: [], left }
  }
  const done = []
  const skipped = []
  let failure
  for (const change of tonight) {
    try {
      // The write names the version that was read, so a task the person changed meanwhile is never overwritten.
      await tasks.update(change.entity, { ...change.data, dateModified: now.toISOString() })
      done.push(change)
      log(`Changed: ${change.why}`)
    } catch (error) {
      if (!changedMeanwhile(error)) {
        // Stop, but still tell the person what did change before it went wrong.
        failure = error
        break
      }
      skipped.push(change)
      log('Left alone: a task that changed meanwhile')
    }
  }
  if (done.length > 0) {
    try {
      const updates = await client.shape(updateShape, { container: 'Updates' })
      await updates.create({ text: note(done, skipped, left), from: AGENT, to: 'you', dateCreated: now.toISOString() })
    } catch (error) {
      // When the person turned the agent off during the night, the note is refused too. The first reason is the one to tell.
      log('Could not leave a note. The changes are above and under Activity in Hypersona')
      failure ??= error
    }
  }
  if (failure) throw failure
  if (tonight.length === 0) log('Nothing to tidy')
  return { done, skipped, left }
}
