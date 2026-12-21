// A memory's kind (preference, fact, project or person) sits in the file's metadata as an address. The SDK carries
// addresses there, not enumerations, so Recall keeps the address in the row and the screens name it through here.
import type { FileKind } from '@hypersona-org/sdk/sync'
import { memoryDetailsShape, type MemoryDetails } from './kinds/memoryDetails'

export type MemoryKind = NonNullable<MemoryDetails['kind']>
/** A memory's details as its row holds them: the kind by its address. */
export type StoredDetails = Omit<MemoryDetails, 'kind'> & { kind?: string }

type Details = NonNullable<FileKind<StoredDetails>['details']>
const properties = memoryDetailsShape.properties as Details
const kindProperty = properties.kind
const ADDRESSES = kindProperty.values as Record<MemoryKind, string>

/** Hypersona's Memory. It also reads the memories agents saved in notes 1.0.0, which have no details. */
export const memoryFile: FileKind<StoredDetails> = {
  iri: 'https://hypersona.org/shapehub/notes@1.1.0#Memory', name: 'Memory', mediaType: 'text/markdown',
  details: { ...properties, kind: { iri: kindProperty.iri, kind: 'iri', required: false } },
}

export const kindAddress = (kind: MemoryKind): string => ADDRESSES[kind]
/** The kind an address names. Undefined for a memory without one, or with one Recall does not know. */
export const kindNamed = (address?: string): MemoryKind | undefined =>
  (Object.keys(ADDRESSES) as MemoryKind[]).find((kind) => ADDRESSES[kind] === address)
