// An agent can sign a text as the person. Hypersona knows through which app each was written, so a screen that shows
// what is signed as the person asks it, and says so when that was another app.
import type { Authors } from '@hypersona-org/sdk'
import { onScopeDispose, shallowRef, watch, type Ref, type ShallowRef } from 'vue'
import { notByYou, type Written } from './writers'

/** Something signed as the person. With `madeOnly` it does not matter who changed it later. */
export interface Signed { key: string, resource: string, text: string, madeOnly?: boolean }

/** How long to wait after a check that failed, longer each time. */
const FIRST_WAIT = 5_000
const LONGEST_WAIT = 60_000

/** What another app than this one wrote or changed, by key. `writers` asks Hypersona which apps those were. */
export function useWritten(writers: (resource: string) => Promise<Authors>, ownClientId: string, signed: Ref<Signed[]>): ShallowRef<Map<string, Written>> {
  const written = shallowRef(new Map<string, Written>())
  const asked = new Set<string>()
  let wait = FIRST_WAIT
  let retry: ReturnType<typeof setTimeout> | undefined
  let closed = false
  function later() {
    if (closed || retry !== undefined) return
    retry = setTimeout(() => { retry = undefined; check() }, wait)
    wait = Math.min(wait * 2, LONGEST_WAIT)
  }
  const check = () => signed.value.forEach(async ({ key, resource, text, madeOnly }) => {
    // Again when the text changed: that can be another app too.
    const version = JSON.stringify([key, text])
    if (asked.has(version)) return
    asked.add(version)
    let authors
    try {
      authors = await writers(resource)
    } catch {
      // Without a connection, say. Until it is known the name stands without a mark, so it is asked again.
      asked.delete(version)
      later()
      return
    }
    // Agents change a task as they work on it, so for the task only who made it counts.
    const by = notByYou(madeOnly ? { created: authors.created } : authors, ownClientId)
    if (by) written.value = new Map(written.value).set(key, by)
  })
  watch(signed, check, { immediate: true })
  const online = () => { wait = FIRST_WAIT; check() }
  addEventListener('online', online)
  onScopeDispose(() => { closed = true; clearTimeout(retry); removeEventListener('online', online) })
  return written
}
