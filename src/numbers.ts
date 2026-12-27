// Short task numbers. Recall and every agent take theirs from the board's one Numbering, each by writing the next number
// under the version it read, so two that ask at the same moment never get the same one (shape/board.ttl has the rule).
import { LwsError, type Collection, type Entity } from '@hypersona-org/sdk'
import type { Numbering } from './kinds/numbering'

/** How often to read again after someone else was first. */
const TRIES = 20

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
