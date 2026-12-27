// Short task numbers. Recall and every agent take theirs from the board's one Numbering, each by writing the next number
// under the version it read, so two that ask at the same moment never get the same one (shape/board.ttl has the rule).
import { LwsError, type Collection, type Entity } from '@hypersona-org/sdk'
import type { Numbering } from './kinds/numbering'

/** How often to read again after someone else was first. */
const TRIES = 20
/** How long to wait before asking again when Hypersona could not give a number, longer each time. */
const FIRST_WAIT = 5_000
const LONGEST_WAIT = 60_000

/** The Numbering that counts: the one made first. The address settles a tie, so every reader picks the same one. */
export function numberingOf<T extends Pick<Entity<Numbering>, 'resource' | 'data'>>(all: T[]): T | undefined {
  const made = (one: T) => Date.parse(one.data.dateCreated)
  return [...all].sort((a, b) => made(a) - made(b) || (a.resource < b.resource ? -1 : 1))[0]
}

/**
 * Takes the next number, before the task that carries it is made. A number whose task never gets made stays unused.
 * Undefined when the board has no Numbering, so its tasks have no numbers.
 */
export async function takeNumber(numberings: Pick<Collection<Numbering>, 'list' | 'read' | 'update'>): Promise<number | undefined> {
  let current = numberingOf(await numberings.list())
  if (!current) return undefined
  for (let tries = 0; tries < TRIES; tries++) {
    try {
      await numberings.update(current, { ...current.data, next: current.data.next + 1 })
      return current.data.next
    } catch (error) {
      if (!(error instanceof LwsError && error.status === 412)) throw error
      current = await numberings.read(current.resource)
    }
  }
  throw new Error('Too many others are taking a number at the moment. Try again.')
}

interface Numbered { rows: { get(key: string): { data: { number?: number } } | undefined }, currentKey(key: string): string, update(key: string, patch: { number: number }): void }

/**
 * Gives new tasks their number, one after another. A task shows at once and its number follows, so a task can be made
 * without a connection too: those get theirs later, by themselves or at once with `retry`. When this app may not take numbers, or the board has none, the
 * tasks stay without one.
 */
export function numberer(take: () => Promise<number | undefined>, tasks: Numbered) {
  const waiting: string[] = []
  let busy = false
  let wait = FIRST_WAIT
  let again: ReturnType<typeof setTimeout> | undefined
  async function retry() {
    if (busy) return
    busy = true
    clearTimeout(again)
    try {
      while (waiting.length) {
        const number = await take()
        wait = FIRST_WAIT
        const key = tasks.currentKey(waiting.shift()!)
        const task = tasks.rows.get(key)
        if (number !== undefined && task && task.data.number === undefined) tasks.update(key, { number })
      }
    } catch (error) {
      if (error instanceof LwsError && [403, 404].includes(error.status)) waiting.length = 0
      else {
        again = setTimeout(() => void retry(), wait)
        wait = Math.min(wait * 2, LONGEST_WAIT)
      }
    } finally {
      busy = false
    }
  }
  return { give(key: string) { waiting.push(key); void retry() }, retry }
}
