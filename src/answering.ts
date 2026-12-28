// The person's answers and reviews, held for a few seconds before they are written. Agents act on them as soon as they
// read them, so nothing is stored while the person can still take it back.
import { shallowRef, type ShallowRef } from 'vue'
import type { Notes } from './notes'
import type { ReviewVerdict } from './kinds/review'

/** How long an answer can be taken back. */
export const UNDO_MS = 8000

export interface Held {
  /** The ask that is answered, or the task whose result is reviewed. */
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
}

export interface Answering {
  /** The answers that can still be taken back, the last one given last. */
  held: ShallowRef<Held[]>
  give(answer: Held): void
  /** Takes back the last answer. */
  undo(): Held | undefined
  /** Writes everything held now, such as when the page is left. */
  settle(): void
}

/** `write` resolves once the answer is safe without its note. */
export function answering(write: (one: Held) => Promise<unknown>, notes: Pick<Notes, 'keep' | 'drop'>, wait = UNDO_MS): Answering {
  const held = shallowRef<Held[]>([])
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const release = (key: string) => {
    clearTimeout(timers.get(key))
    timers.delete(key)
    held.value = held.value.filter((one) => one.key !== key)
  }
  const finish = (one: Held) => {
    // Written first, so the question does not come back on the screen for a moment.
    void write(one).then(() => notes.drop(one.key))
    release(one.key)
  }
  return {
    held,
    give(answer) {
      if (timers.has(answer.key)) return
      notes.keep(answer)
      timers.set(answer.key, setTimeout(() => finish(answer), wait))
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
    settle() { held.value.forEach(finish) },
  }
}

/** What an answer says: the option the person pressed with their note, or their own words. */
export const answerText = (option: string | undefined, note: string) => [option, note.trim()].filter(Boolean).join(': ')
