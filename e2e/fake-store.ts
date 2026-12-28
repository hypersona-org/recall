// The app's own store over the memory in fake-sync.ts, connected when the address asks for a board and signed out
// otherwise.
import * as real from '../src/store'
import { numberer } from '../src/numbers'
import type { Numbering } from '../src/kinds/numbering'
import type { Synced } from '@hypersona-org/sdk/sync'

const { session } = real
/** The app that wrote each update, as Hypersona would tell it. The person's own came through this app. */
const WRITTEN: Record<string, string> = { 'https://pod.example/Ask/3': 'https://claude.ai/oauth/client.json', 'https://pod.example/Update/4': 'https://claude.ai/oauth/client.json' }
const BOARD = new URLSearchParams(location.search).get('board')
if (BOARD === 'asking') WRITTEN['https://pod.example/Update/2'] = 'https://claude.ai/oauth/client.json'

/** Set by a test: Hypersona cannot be reached for who wrote something. */
declare global { interface Window { unreachable?: boolean } }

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
  return { ...board, addTask(task) { const { key } = board.tasks.insert(task); numbering.give(key); return key }, writers: (resource) => (window.unreachable
    ? Promise.reject(new TypeError('Failed to fetch'))
    : Promise.resolve({ created: { person: 'https://hypersona.example/cid/o/1', app: WRITTEN[resource] ?? real.CLIENT_ID } })) }
}
