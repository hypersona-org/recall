// The app's own store over the memory in fake-sync.ts, connected when the address asks for a board and signed out
// otherwise.
import * as real from '../src/store'
import { numberer } from '../src/numbers'
import { drawn } from '../src/things'
import type { Numbering } from '../src/kinds/numbering'
import type { Synced } from '@hypersona-org/sdk/sync'

const { session } = real
/** The app that wrote each update, as Hypersona would tell it. The person's own came through this app. */
const WRITTEN: Record<string, string> = { 'https://pod.example/Ask/3': 'https://claude.ai/oauth/client.json', 'https://pod.example/Update/4': 'https://claude.ai/oauth/client.json' }
const BOARD = new URLSearchParams(location.search).get('board')
if (BOARD === 'asking') WRITTEN['https://pod.example/Update/2'] = 'https://claude.ai/oauth/client.json'

/** Set by a test: Hypersona cannot be reached for who wrote something or for what is attached, or only not for the `files`. */
declare global { interface Window { unreachable?: boolean | 'files' } }

const CLOSED = BOARD === 'closed'
/** The person's pictures: what each is called, how large it is and a colour to draw it in. */
const FRAME = 'https://www.figma.com/design/KEY123/Reminder-mail?node-id=1-3'
const KEPT: Record<string, { title?: string, description?: string, source?: string, size?: [number, number], colour?: string }> = {
  'mail-amount': { title: 'With the amount', description: 'A mail that shows the amount to pay and a button to pay it.', source: FRAME, size: [1440, 900], colour: '#7a4fe8' },
  'mail-short': { title: 'The short one', source: FRAME, size: [1440, 900], colour: '#3b6fe0' },
  'mail-phone': { source: 'javascript:alert(1)', size: [390, 844], colour: '#2f9a54' },
  'no-picture': { title: 'A page that calls itself a picture', description: 'Somebody saved a web page as a picture.' },
  long: { title: 'A page elsewhere', source: 'https://www.figma.com.a-long-name.evil.example/x', size: [1440, 900], colour: '#3b6fe0' },
  before: { title: 'Before', size: [1280, 720], colour: '#8a84a3' },
  after: { title: 'After', source: 'https://example.org/changed', size: [1280, 720], colour: '#2f9a54' },
  ...Object.fromEntries(['Late', 'Very late', 'Paid'].flatMap((name, i) => [['Laptop', 1440, 900], ['Phone', 390, 844]]
    .map(([on, w, h]) => [`${on}-${i}`.toLowerCase(), { title: `${name} · ${on}`, size: [w, h] as [number, number], colour: ['#d9730d', '#d8447a', '#2f9a54'][i] }]))),
}
// The person went to Hypersona to allow pictures, and came back.
if (CLOSED) session.start = async () => ({ href: '/?board=closed&state=x' }) as Awaited<ReturnType<typeof session.start>>
const nameOf = (iri: string) => iri.split('/').at(-1)!
const describe = async (iri: string): Promise<real.Attachment> => {
  if (!real.own(iri)) return { iri, title: nameOf(iri), untitled: true }
  if (window.unreachable === true) return { iri, title: nameOf(iri), untitled: true, later: true }
  const kept = KEPT[nameOf(iri)]
  if (CLOSED || !kept) return { iri, title: 'Not found, or not open to Recall', untitled: true, gone: true }
  const { title, description, source } = kept
  return { iri, title: title ?? nameOf(iri), ...(title ? {} : { untitled: true }), kind: 'Image', mediaType: 'image/png', description, source }
}
/** What Hypersona sends for a picture, which the app then draws itself. */
const file = async (iri: RequestInfo | URL) => {
  const { size, colour } = KEPT[nameOf(String(iri))]!
  const headers = { 'Content-Type': 'image/png' }
  if (window.unreachable) throw new TypeError('Failed to fetch')
  if (!size) return new Response('<h1>No picture</h1><script>alert(1)</script>', { headers })
  const canvas = Object.assign(document.createElement('canvas'), { width: size[0], height: size[1] })
  const pen = canvas.getContext('2d')!
  pen.fillStyle = colour!
  pen.fillRect(0, 0, ...size)
  pen.fillStyle = '#fff'
  pen.fillRect(40, 40, size[0] - 80, 120)
  return new Response(await new Promise<Blob>((resolve) => canvas.toBlob((made) => resolve(made!))), { headers })
}

export * from '../src/store'

if (BOARD !== null) {
  session.connection = () => ({ storage: 'https://pod.example/p/sam/storage', name: 'Sam' }) as ReturnType<typeof session.connection>
}

export const open: typeof real.open = async (...args) => {
  const board = await real.open(...args)
  if (!board) return board
  const numberings = (window as unknown as { board: { Numbering: Synced<Numbering> } }).board.Numbering
  const numbering = numberer(async () => {
    const held = numberings.rows.toArray[0]
    if (held) numberings.update(held.key, { next: held.data.next + 1 })
    return held?.data.next
  }, board.tasks)
  return { ...board, describe, picture: (iri) => drawn(file, iri), picturesClosed: async () => CLOSED, addTask(task) { const { key } = board.tasks.insert(task); numbering.give(key); return key }, writers: (resource) => (window.unreachable === true
    ? Promise.reject(new TypeError('Failed to fetch'))
    : Promise.resolve({ created: { person: 'https://hypersona.example/cid/o/1', app: WRITTEN[resource] ?? real.CLIENT_ID } })) }
}
