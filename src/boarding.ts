// How the person looks at the board and the backlog: which rows, and which of them are folded. It is a matter of this
// device and says nothing to the agents, so it stays here and is not written to the board.
import { ROWS, type RowsBy } from './lanes'

/** How the backlog is ordered within a group. */
export const BACKLOG_ORDERS = [{ value: 'priority', name: 'Priority', note: 'Urgent first' }, { value: 'date', name: 'Date', note: 'What is due first' }, { value: 'newest', name: 'Newest first', note: 'What came in last' }]
export interface Boarding {
  rows: RowsBy
  /** Rows without a task stay out of sight. */
  hide: boolean
  /** Whether every row starts folded to one line. Without it only the areas do. */
  folded: boolean
  /** The rows that the person folded or opened, against how they start. */
  turned: string[]
  /** How the backlog is grouped and ordered. */
  group: RowsBy
  order: string
}
const FIRST: Boarding = { rows: 'project', hide: true, folded: false, turned: [], group: 'project', order: 'priority' }

/** `scope` names the persona, so each board has its own. */
export function boardingIn(store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, scope: string) {
  const entry = `recall.board ${scope}`
  return {
    read(): Boarding {
      let kept: Partial<Boarding> = {}
      try { kept = (JSON.parse(store.getItem(entry) ?? '{}') as Partial<Boarding> | null) ?? {} } catch { /* as if nothing was kept */ }
      return {
        rows: ROWS.some(({ by }) => by === kept.rows) ? kept.rows! : FIRST.rows,
        hide: kept.hide ?? FIRST.hide, folded: kept.folded ?? FIRST.folded, turned: Array.isArray(kept.turned) ? kept.turned : [],
        group: ROWS.some(({ by }) => by === kept.group) ? kept.group! : FIRST.group,
        order: BACKLOG_ORDERS.some(({ value }) => value === kept.order) ? kept.order! : FIRST.order,
      }
    },
    // A full device: it holds until the page is closed.
    keep(boarding: Boarding) { try { store.setItem(entry, JSON.stringify(boarding)) } catch { /* nothing to do */ } },
    forget() { store.removeItem(entry) },
  }
}
/** Whether a row is one line now. An area starts so, since the board is about what has an end. */
export const isFolded = (row: { id: string, area?: boolean }, { rows, folded, turned }: Boarding) => (folded || !!row.area) !== turned.includes(`${rows} ${row.id}`)
export function turn(row: { id: string }, boarding: Boarding): Boarding {
  const name = `${boarding.rows} ${row.id}`
  return { ...boarding, turned: boarding.turned.includes(name) ? boarding.turned.filter((one) => one !== name) : [...boarding.turned, name] }
}
