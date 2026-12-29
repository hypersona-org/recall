// Pictures an agent kept in the person's Hypersona and attached: what is written about them, their order, and which belong
// together. No browser or SDK here.
import { Parser } from 'n3'
import { shownLink } from './links'
import { linksIn } from './markdown'

/** The kinds of picture every browser draws, and that hold nothing a browser runs. */
export const DRAWN = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export const isDrawn = (mediaType: string | undefined) => DRAWN.includes(mediaType?.split(';')[0]!.trim().toLowerCase() ?? '')

const DCTERMS = 'http://purl.org/dc/terms/'
export interface About { title?: string, description?: string, source?: string }
/** What a thing's metadata says about it. Metadata in another form than Turtle, or that does not parse, says nothing. */
export function aboutIn(metadata: string, base: string, thing: string): About {
  try {
    const said = new Parser({ baseIRI: base }).parse(metadata).filter((q) => q.subject.value === thing)
    const word = (name: string) => said.find((q) => q.predicate.value === DCTERMS + name)?.object.value.trim() || undefined
    return { title: word('title'), description: word('description'), source: word('source') }
  } catch {
    return {}
  }
}

/** Why a picture is not on the screen: it is gone, the file is no picture, or it could not be fetched now. */
export type Lost = 'gone' | 'broken' | 'later'
/** What was found when a picture was fetched: where the browser has it and how wide it is for its height, or why not. */
export type Drawn = { url: string, ratio: number } | { lost: Lost }
export interface Picture {
  iri: string
  name: string
  /** For who can't see it. */
  description?: string
  /** Where it was made, such as a frame in Figma. */
  source?: { href: string, figma: boolean, open: string }
  url?: string
  ratio: number
  lost?: Lost
}
export const LOST: Record<Lost, string> = {
  gone: 'This picture can’t be shown. It was removed, or Recall may not see it.',
  broken: 'This can’t be shown. The file is not a picture.',
  later: 'This picture can’t be loaded right now.',
}

/** Before a picture is there, it has the place of one that a laptop shows. */
const USUAL = 1.6
export function pictureOf(iri: string, about: About, given: string | undefined, drawn: Drawn | undefined): Picture {
  const link = shownLink(about.source ?? '')
  const figma = link?.kind === 'figma'
  const name = about.title ?? given ?? 'Picture'
  return {
    iri, name: name.charAt(0).toUpperCase() + name.slice(1), description: about.description,
    source: link && { href: link.href, figma, open: figma ? 'Open in Figma' : `Open on ${new URL(link.href).hostname.replace(/^www\./, '')}` },
    ratio: USUAL, ...drawn,
  }
}

/** Pictures in the order the text names them. The ones it does not name come after, by name, as attachments have no order. */
export function inOrder<T extends { iri: string, name: string }>(pictures: T[], text: string): T[] {
  const named = linksIn(text).map((link) => link.href)
  const place = ({ iri }: T) => (named.includes(iri) ? named.indexOf(iri) : named.length)
  return [...pictures].sort((a, b) => place(a) - place(b) || a.name.localeCompare(b.name, 'en', { numeric: true }))
}

/** One thing with its pictures. `index` is a picture's place among all of them, as they stand on the page. */
export interface Group { name: string, pictures: (Picture & { index: number })[] }
/** `Late · Laptop` and `Late · Phone` are two pictures of one thing, so they stand together. */
export function grouped(pictures: Picture[]): Group[] {
  const groups = new Map<string, Picture[]>()
  for (const picture of pictures) {
    const [head, ...rest] = picture.name.split(' · ')
    const key = rest.length ? head! : picture.iri
    groups.set(key, [...(groups.get(key) ?? []), picture])
  }
  let index = 0
  return [...groups].map(([head, of]) => ({ name: of.length > 1 ? head : of[0]!.name, pictures: of.map((picture) => ({ ...picture, index: index++ })) }))
}
/** The same pictures, one after another as `grouped` puts them. */
export const inGroups = (pictures: Picture[]): Picture[] => grouped(pictures).flatMap((group) => group.pictures)
