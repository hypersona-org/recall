// What an agent attached to a question, a result or a task, split into the pictures to show and the links to open.
import { computed, onScopeDispose, shallowRef, watch, type ComputedRef } from 'vue'
import { askAgain } from './again'
import { own } from './base'
import type { Named } from './markdown'
import { inGroups, inOrder, isDrawn, pictureOf, type Drawn, type Picture } from './pictures'
import type { Board } from './store'
import type { Attachment } from './things'

const isPicture = (a: Attachment) => (a.kind === 'Image' || a.kind === 'Photo') && isDrawn(a.mediaType)

const isLater = (one: Drawn) => 'lost' in one && one.lost === 'later'

export interface Attached {
  pictures: ComputedRef<Picture[]>
  /** The rest, without the page a picture was made on: the picture leads there itself. */
  links: ComputedRef<Named[]>
  /** How many attached things Recall can't open while it was not allowed to see pictures. */
  closed: ComputedRef<number>
  /** How many attached things could not be asked for now, so nobody knows yet whether they are pictures. */
  waiting: ComputedRef<number>
  /** Fetches again what could not be loaded. It also happens by itself once the connection is back. */
  again(): void
}

type Rows = Record<'tasks' | 'memories', { value: { key: string }[] }>
/** An address in the person's Hypersona that has to be asked for. Recall has its tasks and memories on the device already. */
export const toAsk = (rows: Rows, href: string) => own(href) && !(['tasks', 'memories'] as const).some((kind) => rows[kind].value.some((row) => row.key === href))

/** `text` names the pictures in the order to show them. */
export function useAttached(board: Pick<Board, 'describe' | 'picture' | 'picturesClosed'> & { rows: Rows }, all: () => Named[], text: () => string): Attached {
  const known = shallowRef(new Map<string, Attachment>())
  const drawn = shallowRef(new Map<string, Drawn>())
  const failed = shallowRef(new Set<string>())
  const refused = shallowRef(false)
  const mine = computed(() => [...new Set(all().map((link) => link.href).filter((href) => toAsk(board.rows, href)))])
  let over = false
  onScopeDispose(() => { over = true })
  const draw = async (iri: string) => {
    const found = await board.picture(iri)
    if (over) return
    drawn.value = new Map(drawn.value).set(iri, found)
    if (isLater(found)) retry.later()
  }
  const read = async (iri: string) => {
    const attachment = await board.describe(iri)
    if (over) return
    if (attachment.later) {
      failed.value = new Set(failed.value).add(iri)
      return retry.later()
    }
    known.value = new Map(known.value).set(iri, attachment)
    if (isPicture(attachment)) await draw(iri)
    else if (attachment.gone && await board.picturesClosed()) refused.value = true
  }
  const check = () => {
    mine.value.filter((iri) => !known.value.has(iri)).forEach((iri) => void read(iri))
    drawn.value.forEach((one, iri) => { if (isLater(one)) void draw(iri) })
  }
  const retry = askAgain(check)
  watch(() => mine.value.join(' '), check, { immediate: true })

  const pictures = computed(() => {
    const named = new Map(all().map((link) => [link.href, link.name]))
    const found = mine.value.flatMap((iri) => {
      const attachment = known.value.get(iri)
      if (!attachment || !isPicture(attachment)) return []
      const { title, untitled, description, source } = attachment
      return [pictureOf(iri, { title: untitled ? undefined : title, description, source }, named.get(iri), drawn.value.get(iri))]
    })
    return inGroups(inOrder(found, text()))
  })
  const shut = computed(() => new Set(refused.value ? mine.value.filter((iri) => known.value.get(iri)?.gone) : []))
  const unread = computed(() => new Set(mine.value.filter((iri) => failed.value.has(iri) && !known.value.has(iri))))
  return {
    pictures,
    links: computed(() => {
      const elsewhere = new Set([...pictures.value.flatMap((p) => [p.iri, p.source?.href]), ...shut.value, ...unread.value])
      return all().filter((link) => !elsewhere.has(link.href))
    }),
    closed: computed(() => shut.value.size),
    waiting: computed(() => unread.value.size),
    again: check,
  }
}
