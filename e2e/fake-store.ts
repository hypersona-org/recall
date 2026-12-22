// The app's own store over the memory in fake-sync.ts, connected when the address asks for a board and signed out
// otherwise.
import { session } from '../src/store'

export * from '../src/store'

if (new URLSearchParams(location.search).has('board')) {
  session.connection = () => ({ storage: 'https://pod.example/p/sam/storage', name: 'Sam' }) as ReturnType<typeof session.connection>
}
