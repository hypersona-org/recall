// The browser tests' stand-in for the SDK's sync: each kind kept in memory. Vite swaps it in when RECALL_E2E is set
// (vite.config.ts); the built app never contains it. `?board=busy` opens a small board, `?board=empty` one with
// nothing on it, and `?board=slow` an empty one that is never read.
import type { Row, Synced } from '@hypersona-org/sdk/sync'

const BOARD = new URLSearchParams(location.search).get('board')
const address = (name: string) => `https://pod.example/${name}`
const EARLIER = '2026-01-05T09:00:00.000Z'
const BUSY: Record<string, Record<string, unknown>[]> = {
  Project: [{ name: 'Garden planner app', from: 'you', stage: 'Building', dateCreated: EARLIER }],
  Task: [
    { name: 'Order the seed catalogue', status: 'Open', from: 'you', project: address('Project/1'), dateCreated: EARLIER },
    { name: 'Compare three quotes', status: 'Claimed', claimedBy: 'claude', from: 'you', dateCreated: EARLIER },
    { name: 'Add frost dates', status: 'Review', claimedBy: 'claude', from: 'you', dateCreated: EARLIER },
  ],
}

function memory<T>(name: string): Synced<T> {
  const rows = new Map<string, Row<T>>()
  const listeners = new Set<() => void>()
  const changed = () => listeners.forEach((listener) => listener())
  const listen = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }
  const add = (data: T) => {
    const key = address(`${name}/${rows.size + 1}`)
    const row = { key, resource: key, data } as Row<T>
    rows.set(key, row)
    queueMicrotask(changed)
    return row
  }
  if (BOARD === 'busy') BUSY[name]?.forEach((data) => add(data as T))
  return {
    rows: {
      get toArray() { return [...rows.values()] },
      get: (key: string) => rows.get(key),
      subscribeChanges: (listener: () => void) => ({ unsubscribe: listen(listener) }),
    },
    ready: BOARD === 'slow' ? new Promise(() => {}) : Promise.resolve(),
    fresh: true,
    live: true,
    insert: add,
    update(key: string, patch: Partial<T>) {
      const row = rows.get(key)
      if (!row) return
      const data = Object.fromEntries(Object.entries({ ...row.data, ...patch }).filter(([, value]) => value !== undefined))
      rows.set(key, { ...row, data: data as T })
      queueMicrotask(changed)
    },
    currentKey: (key: string) => key,
    status: () => 'synced',
    pending: () => 0,
    onStatus: listen,
    retryNow() {},
    flush: () => Promise.resolve(),
    disconnect: () => Promise.resolve(),
  } as unknown as Synced<T>
}

const kindOf = (shape: { iri: string }) => shape.iri.split('#')[1]!
/** For tests that read what a screen wrote. */
const board: Record<string, Synced<unknown>> = {}
;(window as unknown as { board: typeof board }).board = board
const keep = <T>(name: string): Synced<T> => { board[name] = memory(name); return board[name] as Synced<T> }
export const openSync = (_client: unknown, shape: { iri: string }) => keep(kindOf(shape))
export const openFileSync = (_client: unknown, shape: { iri: string }) => keep(kindOf(shape))
