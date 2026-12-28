// Answers and reviews that were given but are not stored yet, noted on this device from the moment they are given. A page that is
// reloaded or closed loses what it only has in memory, so the next page that opens Recall finds the note and finishes it.
import type { Held } from './answering'

export interface Notes {
  /** `sent` says that the write has begun. Then it may be stored already, or another page may still store it. */
  keep(one: Held, sent?: boolean): void
  drop(key: string): void
  /** Hands over each note whose page is gone. One of the open pages gets it, and it is a note of that page from then on.
   * Asked again, it looks after the pages that made a note since. */
  adopt(take: (one: Held, sent: boolean) => void): void
  /** Forgets every note, such as when Recall is disconnected. */
  clear(): void
}

type Note = Held & { page: string, sent: boolean }
type Locks = Pick<LockManager, 'request'>

/** `scope` names the persona, so an answer never goes to another one. */
export function notesIn(store: Storage, scope: string, page: string = crypto.randomUUID(), locks: Locks | null = navigator.locks ?? null): Notes {
  // One entry for each question or task: two pages that write at the same moment do not write over each other.
  const start = `recall.held ${scope} `
  const lock = (of: string) => `recall.page ${of}`
  const read = (key: string): Note | undefined => {
    try { return JSON.parse(store.getItem(key) ?? 'null') as Note ?? undefined } catch { return undefined }
  }
  const all = () => Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((key) => key.startsWith(start))
  const write = (one: Held, sent = false) => {
    // A full device: the answer is still written when its time is over, as long as the page stays.
    try { store.setItem(start + one.key, JSON.stringify({ ...one, page, sent })) } catch { /* nothing to do */ }
  }
  // The page has this lock for as long as it lives. Whoever gets it knows that the page is gone.
  void locks?.request(lock(page), () => new Promise(() => {}))?.catch(() => undefined)
  const known = new Set([page])
  let first = true
  return {
    keep: write,
    drop(key) { if (read(start + key)?.page === page) store.removeItem(start + key) },
    adopt(take) {
      const from = (gone: string) => {
        for (const entry of all()) {
          const note = read(entry)
          if (note?.page !== gone) continue
          const { page: _, sent, ...one } = note
          write(one, sent)
          take(one, sent)
        }
      }
      for (const other of all().map((key) => read(key)?.page)) {
        if (!other || known.has(other)) continue
        known.add(other)
        if (locks) void locks.request(lock(other), () => from(other)).catch(() => undefined)
        // Without locks nothing says whether that page still lives, so only a page that opens takes over.
        else if (first) from(other)
      }
      first = false
    },
    clear() { all().forEach((key) => store.removeItem(key)) },
  }
}
