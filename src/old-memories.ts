// Recall 1.0.1 and earlier read the memories of notes 1.0.0 apart, in a read with a device copy and waiting writes of
// its own. Recall reads every memory in one place now (memories.ts), so nothing opens that read any more: here it sends
// what it still holds and removes its copy, or a disconnect would leave every memory's text on the device.
import type { Client } from '@hypersona-org/sdk'
import { openFileSync, type FileData, type FileKind, type SyncOptions } from '@hypersona-org/sdk/sync'

export const MEMORY_1_0 = 'https://hypersona.org/shapehub/notes@1.0.0#Memory'
type None = Record<string, never>
/** The kind and options of that read: the SDK finds its device copy by them, so they stay as 1.0.1 had them. */
export const oldMemoryFile: FileKind<None> = { iri: MEMORY_1_0, name: 'Memory', mediaType: 'text/markdown' }

export interface OldMemories {
  /** Settles once this visit's try is over. It never fails: what it could not do waits for the next visit. */
  readonly tried: Promise<void>
  /** Removes the copy and what waits in it, for a disconnect. */
  disconnect(): Promise<void>
}

/**
 * Clears the old read once per device and storage. It starts after `after`, so the board is read first, and keeps
 * the copy while a change in it is not stored yet.
 */
export function clearOldMemories(
  client: Client, storage: string, after: Promise<unknown>, done: Pick<Storage, 'getItem' | 'setItem'>,
  options: Partial<SyncOptions<FileData<None>>> = {},
): OldMemories {
  const mark = `recall:old-memories-cleared ${storage}`
  const openOld = () => openFileSync(client, oldMemoryFile, { live: false, ...options, anywhere: true })
  let old: ReturnType<typeof openOld> | undefined
  let leaving = false

  const clear = async () => {
    await after
    if (leaving || done.getItem(mark) !== null) return
    old = openOld()
    await old.ready
    await old.flush()
    if (leaving || old.pending() > 0) return
    await old.disconnect()
    done.setItem(mark, 'yes')
  }

  return {
    tried: clear().catch(() => undefined),
    async disconnect() {
      leaving = true
      // Also after the mark: a tab that still ran 1.0.1 may have written the copy again.
      const last = old ?? openOld()
      last.ready.catch(() => undefined)
      await last.disconnect()
    },
  }
}
