// The things in the person's Hypersona that an agent attaches: what kind each is, what it is called, and a picture's file.
import { compatibleWith, links } from '@hypersona-org/sdk'
import { own } from './base'
import { lastPart } from './links'
import { aboutIn, isDrawn, type About, type Drawn } from './pictures'
import { linkTargets } from './text'

/** The kinds an attachment can be, so the Open with menu knows which apps read it. A photo is an image too, so it goes first. */
export const FILE_KINDS = {
  Deck: 'https://hypersona.org/shapehub/docs@1.0.0#Deck',
  Document: 'https://hypersona.org/shapehub/docs@1.0.0#Document',
  Photo: 'https://hypersona.org/shapehub/journal@1.0.0#Photo',
  Image: 'https://hypersona.org/shapehub/files@1.1.0#Image',
}

export interface Attachment {
  iri: string
  title: string
  kind?: keyof typeof FILE_KINDS
  mediaType?: string
  /** Its title is only the end of its address. */
  untitled?: true
  description?: string
  /** Where it was made, such as a frame in Figma. */
  source?: string
  /** It was deleted, or Recall may not read it. */
  gone?: true
  /** It could not be asked now, without a connection, so nothing is known about it yet. */
  later?: true
}

/** A HEAD request says what an attached thing is, by its kind in the Link header. Its metadata says what it is called. */
export async function describe(fetcher: typeof fetch, iri: string): Promise<Attachment> {
  const nameless: Attachment = { iri, title: lastPart(iri), untitled: true }
  if (!own(iri)) return nameless
  const later: Attachment = { ...nameless, later: true }
  try {
    const response = await fetcher(iri, { method: 'HEAD', cache: 'no-store', credentials: 'omit' })
    if (response.status === 404 || response.status === 410) return { iri, title: 'Not found, or not open to Recall', untitled: true, gone: true }
    if (!response.ok) return response.status >= BUSY ? later : nameless
    // The server names a kind in either spelling, todo/1.0.0#Todo or todo@1.0.0#Todo: compare as shapes.
    const linked = linkTargets(response.headers.get('Link') ?? '')
    const kind = (Object.keys(FILE_KINDS) as (keyof typeof FILE_KINDS)[])
      .find((k) => linked.some((target) => compatibleWith(target, FILE_KINDS[k])))
    const about = await aboutThing(fetcher, iri, links(response.headers, 'describedby')[0])
    return {
      iri, kind, mediaType: response.headers.get('Content-Type') ?? undefined, description: about.description, source: about.source,
      ...(about.title ? { title: about.title.replace(/\.(md|markdown)$/, '') } : { title: nameless.title, untitled: true }),
    }
  } catch {
    return later
  }
}
/** From here on a status is about Hypersona at this moment, not about the thing. */
const BUSY = 500
async function aboutThing(fetcher: typeof fetch, iri: string, metadata: string | undefined): Promise<About> {
  if (!metadata || !own(metadata)) return {}
  const response = await fetcher(metadata, { cache: 'no-store', credentials: 'omit' })
  if (response.status >= BUSY) throw new Error('Hypersona could not answer now')
  return response.ok ? aboutIn(await response.text(), metadata, iri) : {}
}

/** Fetches a picture and has the browser draw it once, which says how large it is, and whether it is a picture at all. */
export async function drawn(fetcher: typeof fetch, iri: string): Promise<Drawn> {
  try {
    const response = await fetcher(iri, { cache: 'no-store', credentials: 'omit' })
    if ([403, 404, 410].includes(response.status)) return { lost: 'gone' }
    if (!response.ok) return { lost: 'later' }
    const type = response.headers.get('Content-Type') ?? ''
    if (!isDrawn(type)) return { lost: 'broken' }
    const url = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type }))
    const image = Object.assign(new Image(), { src: url })
    try {
      await image.decode()
      return { url, ratio: image.naturalWidth / image.naturalHeight }
    } catch {
      URL.revokeObjectURL(url)
      return { lost: 'broken' }
    }
  } catch {
    return { lost: 'later' }
  }
}
