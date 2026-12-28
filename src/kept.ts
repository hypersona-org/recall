// Memories that are still there although the person forgot them: one that changed just before the deletion reached
// Hypersona, or that Hypersona does not delete. The SDK holds on to that, for every page and after a reload, until the
// person has seen it. No browser here.
import type { FileData, Synced } from '@hypersona-org/sdk/sync'
import { shallowRef, type ShallowRef } from 'vue'
import type { Held } from './answering'
import type { MemoryDetails } from './kinds/memoryDetails'
import { memoryText } from './text'

type Why = 'changed' | 'refused'
type Memories = Pick<Synced<FileData<MemoryDetails>>, 'rows' | 'ready' | 'currentKey' | 'conflict' | 'failure' | 'dismiss' | 'remove' | 'onStatus'>

export interface Kept {
  /** What to tell the person, in the shape of an answer that was not sent. */
  list: ShallowRef<Held[]>
  remove(key: string): void
  /** The person has seen it, so no page tells it any more. */
  see(key: string): void
}

export function keptMemories(memories: Memories): Kept {
  const list = shallowRef<Held[]>([])
  /** What this page deleted, until it knows how that ended. */
  const sent = new Set<string>()
  /** What this page deleted in vain. It tells that itself, also when it was seen on another page before the memory is back
   * here: the person must not find it in the list again without a word. */
  const own = new Map<string, Why>()
  const why = (key: string): Why | undefined => {
    if (memories.failure(key)?.kind === 'delete') return 'refused'
    return memories.conflict(key)?.kind === 'delete' ? 'changed' : undefined
  }
  const look = () => {
    for (const key of sent) {
      const how = why(key)
      if (!how) continue
      own.set(key, how)
      sent.delete(key)
    }
    const now = memories.rows.toArray.flatMap(({ key, data }): Held[] => {
      const how = own.get(key) ?? why(key)
      return how ? [{ key, to: '', text: memoryText(data.body).title, typed: '', unsent: 'new', forget: { body: data.body, kind: data.kind, ...(how === 'refused' ? { refused: true } : {}) } }] : []
    })
    if (now.length || list.value.length) list.value = now
  }
  // A refusal is told a moment before the memory is back among the rows, so both count.
  memories.onStatus(look)
  memories.rows.subscribeChanges(look)
  void memories.ready.then(look, () => undefined)
  return {
    list,
    remove(key) {
      own.delete(key)
      sent.add(key)
      memories.remove(key)
    },
    see(given) {
      const key = memories.currentKey(given)
      own.delete(key)
      if (why(key)) memories.dismiss(key)
      look()
    },
  }
}
