// Hypersona's Memory: its text is the file, and what it is about sits in the file's metadata. The SDK reads and writes
// a memory's kind (preference, fact, project or person) by its short name.
import type { FileKind } from '@hypersona-org/sdk/sync'
import { memoryDetailsShape, type MemoryDetails } from './kinds/memoryDetails'

export type MemoryKind = NonNullable<MemoryDetails['kind']>

/** It also reads the memories agents saved in notes 1.0.0, which have no details. */
export const memoryFile: FileKind<MemoryDetails> = {
  iri: 'https://hypersona.org/shapehub/notes@1.1.0#Memory', name: 'Memory', mediaType: 'text/markdown',
  details: memoryDetailsShape.properties as NonNullable<FileKind<MemoryDetails>['details']>,
}

const NAMES = Object.entries(memoryDetailsShape.properties.kind!.values!) as [MemoryKind, string][]
/**
 * The kind to show for what a row holds. Undefined for a memory without one, or with one Recall does not know, which
 * the SDK gives as its address. The device copy of Recall 1.1.2 and earlier holds the address of every kind, and a
 * memory that did not change since is not read again, so a known address gets its name here.
 */
export const kindShown = (held?: string): MemoryKind | undefined =>
  NAMES.find(([name, address]) => held === name || held === address)?.[0]
