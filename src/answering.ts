// The person's answers and reviews, held for a few seconds before they are written. Agents act on them as soon as they
// read them, so nothing is stored while the person can still take it back.
import { shallowRef, type ShallowRef } from 'vue'
import type { Notes } from './notes'
import type { ReviewVerdict } from './kinds/review'

/** How long an answer can be taken back. */
export const UNDO_MS = 8000

export interface Held {
  /** The ask that is answered, the task whose result is reviewed, or the memory that is forgotten. */
  key: string
  /** The agent that gets it. */
  to: string
  /** What is written when the time is over. For an approved result, the name of its task. */
  text: string
  /** What the person had typed, to put back when they take it back. */
  typed: string
  /** Only for a review, with the run the person looked at. */
  verdict?: ReviewVerdict
  run?: string
  /** When the person gave it. It is stored with this time, so a page that finishes it knows which part is stored already. */
  at?: string
  /** It could not be done any more: the result was reviewed elsewhere, the agent sent a newer one, or the memory says
   * something else now. `seen` says that the person knows. */
  unsent?: 'new' | 'seen'
  /** Only for a memory that is forgotten, with what it said then. Nobody gets it: it is deleted when the time is over, and
   * `text` is its title. `refused` says that Hypersona did not delete it, for another reason than a change. */
  forget?: { body: string, kind?: string, refused?: true }
}

export interface Answering {
  /** The answers that can still be taken back, the last one given last. */
  held: ShallowRef<Held[]>
  /** What was not done: reviews whose words were not sent, kept until the person sends the words in another way or leaves
   * them, and memories that are not forgotten because they changed. */
  unsent: ShallowRef<Held[]>
  give(answer: Held): void
  /** Takes back the last answer. */
  undo(): Held | undefined
  /** Writes everything held now, such as when the page is left. */
  settle(): void
  /** Writes one that a page left behind, and resolves when it is safe. */
  finish(one: Held): Promise<void>
  /** Keeps one that was not written, for the person to see. */
  leave(one: Held): void
  /** The person has seen that it was not sent, or is done with it. */
  see(one: Held): void
  forget(one: Held): void
}

/** What is still to be written of a review, which is up to three writes, or nothing when it must not be written any more.
 * `waits` says that the task still waits for a review of this result; `said` and `reviewed` what is stored of it already. */
export function reviewLeft(one: Held, { waits, said, reviewed }: { waits: boolean, said: boolean, reviewed: boolean }) {
  if (!waits && !said && !reviewed) return undefined
  return { words: !!one.typed.trim() && !said, review: !!one.run && !reviewed, task: waits }
}

/** `write` resolves once the answer is safe without its note. It gives nothing back when that can't be done any more. */
export function answering(write: (one: Held) => Promise<unknown> | undefined, notes: Pick<Notes, 'keep' | 'drop'>, wait = UNDO_MS): Answering {
  const held = shallowRef<Held[]>([])
  const unsent = shallowRef<Held[]>([])
  const without = (key: string) => unsent.value.filter((one) => one.key !== key)
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const release = (key: string) => {
    clearTimeout(timers.get(key))
    timers.delete(key)
    held.value = held.value.filter((one) => one.key !== key)
  }
  const leave = (one: Held) => {
    notes.keep(one)
    unsent.value = [...without(one.key), one]
  }
  const finish = async (one: Held) => {
    // Written first, so the question does not come back on the screen for a moment.
    const stored = write(one)
    if (!stored) leave({ ...one, unsent: 'new' })
    release(one.key)
    if (!stored) return
    await stored
    // Refused meanwhile, it has a note of its own.
    if (without(one.key).length === unsent.value.length) notes.drop(one.key)
  }
  return {
    held, unsent, finish, leave,
    give(given) {
      if (timers.has(given.key)) return
      const answer = { ...given, at: new Date().toISOString() }
      notes.keep(answer)
      timers.set(answer.key, setTimeout(() => { void finish(answer) }, wait))
      held.value = [...held.value, answer]
    },
    undo() {
      const last = held.value.at(-1)
      if (last) {
        notes.drop(last.key)
        release(last.key)
      }
      return last
    },
    settle() { held.value.forEach((one) => { void finish(one) }) },
    see(one) { if (one.unsent === 'new') leave({ ...one, unsent: 'seen' }) },
    forget(one) {
      notes.drop(one.key)
      unsent.value = without(one.key)
    },
  }
}

/** What an answer says: the option the person pressed with their note, or their own words. */
export const answerText = (option: string | undefined, note: string) => [option, note.trim()].filter(Boolean).join(': ')
