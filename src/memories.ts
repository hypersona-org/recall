// Hypersona's Memory: its text is the file, and what it is about sits in the file's metadata. The SDK reads and writes
// a memory's kind (preference, fact, project or person) by its short name.
import type { Conflict, FileData, FileKind } from '@hypersona-org/sdk/sync'
import { memoryDetailsShape, type MemoryDetails } from './kinds/memoryDetails'

/** The part of a memory that a person reads and changes. */
type MemoryText = { body: string, kind?: string }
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

/** Whether a memory still says what it said when the person forgot it. One that changed since holds words they never saw. */
export const saysTheSame = (then: MemoryText, now: MemoryText) => then.body.trim() === now.body.trim() && kindShown(then.kind) === kindShown(now.kind)

/** What a kind is called on the screens, in the order they stand on the page. */
export const KINDS: { kind: MemoryKind, name: string }[] = [
  { kind: 'Preference', name: 'How you like things done' }, { kind: 'Person', name: 'People' }, { kind: 'Project', name: 'Projects' }, { kind: 'Fact', name: 'Facts' },
]
/** Memories under the name of their kind, the newest first. One without a kind stands last. */
export function byKind<T extends { data: MemoryDetails }>(memories: T[]): { name: string, items: T[] }[] {
  const sorted = [...memories].sort((a, b) => (b.data.learned ?? '').localeCompare(a.data.learned ?? ''))
  return [...KINDS, { kind: undefined, name: 'Everything else' }]
    .map(({ kind, name }) => ({ name, items: sorted.filter(({ data }) => kindShown(data.kind) === kind) })).filter(({ items }) => items.length)
}

/**
 * Keeps the kind picked here when the stored one did not change. A row from that older device copy has the address as
 * the value both started from, which the SDK would take for a change by someone else once it reads the name.
 */
export const pickedKind = ({ property, base, theirs }: Conflict<FileData<MemoryDetails>>): 'mine' | undefined => {
  if (property !== 'kind') return undefined
  const before = kindShown(base as string | undefined)
  return before !== undefined && before === kindShown(theirs as string | undefined) ? 'mine' : undefined
}
