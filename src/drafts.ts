import type { Held } from './answering'

/** What the person started to write and did not send, kept while Recall is open: a comment by its task, a note by its question or review. */
export const drafts = new Map<string, string>()
/** Where the note of a review is kept, apart from a comment on the same task. */
export const reviewDraft = (task: string) => `review ${task}`
/** The name a draft has. One of a row that was new when they typed it has the key from before it was stored. */
export const draftOf = (what: string, key: string, currentKey: (key: string) => string) =>
  [...drafts.keys()].find((name) => name.startsWith(`${what} `) && currentKey(name.slice(what.length + 1)) === key) ?? `${what} ${key}`
/** Adds words that were not sent to what is there, first, so that neither is lost. */
export const joined = (unsent: string, now = '') => [unsent.trim(), now].filter(Boolean).join('\n\n')
/** Puts back what the person had typed with something they took back. */
export function putBack({ key, typed, verdict }: Held) {
  if (typed) drafts.set(verdict ? reviewDraft(key) : key, typed)
}
