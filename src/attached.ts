// What an agent attached to a question, a result or a task, split into the pictures to show and the links to open.
import { computed, onScopeDispose, shallowRef, watch, type ComputedRef } from 'vue'
import { own } from './base'
import type { Named } from './markdown'
import { inGroups, inOrder, isDrawn, pictureOf, type Drawn, type Picture } from './pictures'
import type { Board } from './store'
import type { Attachment } from './things'

const isPicture = (a: Attachment) => (a.kind === 'Image' || a.kind === 'Photo') && isDrawn(a.mediaType)

export interface Attached {
  pictures: ComputedRef<Picture[]>
  /** The rest, without the page a picture was made on: the picture leads there itself. */
  links: ComputedRef<Named[]>
  /** How many attached things Recall can't open while it was not allowed to see pictures. */
  closed: ComputedRef<number>
  /** Fetches the pictures again that could not be loaded. */
  again(): void
}

/** `text` names the pictures in the order to show them. */
export function useAttached(board: Pick<Board, 'describe' | 'picture' | 'picturesClosed'>, all: () => Named[], text: () => string): Attached {
  const known = shallowRef(new Map<string, Attachment>())
  const drawn = shallowRef(new Map<string, Drawn>())
  const refused = shallowRef(false)
  const mine = computed(() => [...new Set(all().map((link) => link.href).filter(own))])
  let over = false
  onScopeDispose(() => { over = true })
  const draw = async (iri: string) => {
    const found = await board.picture(iri)
    if (!over) drawn.value = new Map(drawn.value).set(iri, found)
  }
  const read = async (iri: string) => {
    const attachment = await board.describe(iri)
    if (over) return
    known.value = new Map(known.value).set(iri, attachment)
    if (isPicture(attachment)) await draw(iri)
    else if (attachment.gone && await board.picturesClosed()) refused.value = true
  }
  watch(() => mine.value.join(' '), () => { mine.value.filter((iri) => !known.value.has(iri)).forEach((iri) => void read(iri)) }, { immediate: true })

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
  return {
    pictures,
    links: computed(() => {
      const elsewhere = new Set([...pictures.value.flatMap((p) => [p.iri, p.source?.href]), ...shut.value])
      return all().filter((link) => !elsewhere.has(link.href))
    }),
    closed: computed(() => shut.value.size),
    again() {
      const later = [...drawn.value].filter(([, one]) => 'lost' in one && one.lost === 'later').map(([iri]) => iri)
      drawn.value = new Map([...drawn.value].filter(([iri]) => !later.includes(iri)))
      later.forEach((iri) => void draw(iri))
    },
  }
}
