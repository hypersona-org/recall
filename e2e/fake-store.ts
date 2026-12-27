// The app's own store over the memory in fake-sync.ts, connected when the address asks for a board and signed out
// otherwise.
import * as real from '../src/store'

const { session } = real
/** The app that wrote each update, as Hypersona would tell it. The person's own came through this app. */
const WRITTEN: Record<string, string> = { 'https://pod.example/Update/4': 'https://claude.ai/oauth/client.json' }

/** Set by a test: Hypersona cannot be reached for who wrote something. */
declare global { interface Window { unreachable?: boolean } }

export * from '../src/store'

if (new URLSearchParams(location.search).has('board')) {
  session.connection = () => ({ storage: 'https://pod.example/p/sam/storage', name: 'Sam' }) as ReturnType<typeof session.connection>
}

export const open: typeof real.open = async (...args) => {
  const board = await real.open(...args)
  return board && { ...board, writers: (resource) => (window.unreachable
    ? Promise.reject(new TypeError('Failed to fetch'))
    : Promise.resolve({ created: { person: 'https://hypersona.example/cid/o/1', app: WRITTEN[resource] ?? real.CLIENT_ID } })) }
}
