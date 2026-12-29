// Asks again what could not be answered without a connection: after a while, longer each time, and when it is back.
import { onScopeDispose } from 'vue'

const FIRST_WAIT = 5_000
const LONGEST_WAIT = 60_000

/** Runs `check` once more after `later()`, and whenever the browser is back online, until the screen that asked is closed. */
export function askAgain(check: () => void): { later(): void } {
  let wait = FIRST_WAIT
  let retry: ReturnType<typeof setTimeout> | undefined
  let closed = false
  const online = () => { wait = FIRST_WAIT; check() }
  addEventListener('online', online)
  onScopeDispose(() => { closed = true; clearTimeout(retry); removeEventListener('online', online) })
  return {
    later() {
      if (closed || retry !== undefined) return
      retry = setTimeout(() => { retry = undefined; check() }, wait)
      wait = Math.min(wait * 2, LONGEST_WAIT)
    },
  }
}
