// The person's answers, held for a few seconds before they are written. Agents act on an answer as soon as they read it,
// so nothing is stored while the person can still take it back.
import { shallowRef, type ShallowRef } from 'vue'
import type { Notes } from './notes'

/** How long an answer can be taken back. */
export const UNDO_MS = 8000

export interface Held {
  ask: string
  /** What is written when the time is over. */
  text: string
  /** What the person had typed, to put back when they take the answer back. */
  typed: string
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
export function answering(write: (answer: Held) => Promise<unknown>, notes: Pick<Notes, 'keep' | 'drop'>, wait = UNDO_MS): Answering {
  const held = shallowRef<Held[]>([])
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const release = (ask: string) => {
    clearTimeout(timers.get(ask))
    timers.delete(ask)
    held.value = held.value.filter((one) => one.ask !== ask)
  }
  const finish = (one: Held) => {
    // Written first, so the question does not come back on the screen for a moment.
    void write(one).then(() => notes.drop(one.ask))
    release(one.ask)
  }
  return {
    held,
    give(answer) {
      if (timers.has(answer.ask)) return
      notes.keep(answer)
      timers.set(answer.ask, setTimeout(() => finish(answer), wait))
      held.value = [...held.value, answer]
    },
    undo() {
      const last = held.value.at(-1)
      if (last) {
        notes.drop(last.ask)
        release(last.ask)
      }
      return last
    },
    settle() { held.value.forEach(finish) },
  }
}

/** What an answer says: the option the person pressed with their note, or their own words. */
export const answerText = (option: string | undefined, note: string) => [option, note.trim()].filter(Boolean).join(': ')
