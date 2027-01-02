// How the person sorts their questions, and which ones they set aside until tomorrow. It is a matter of this device and
// says nothing to the agents, so it stays here and is not written to the board.
import type { Sorting } from './foryou'
import { ORDERS } from './foryou'

export interface Sorter {
  read(): Sorting
  keep(sorting: Sorting): void
  /** The questions that are set aside today. One that is needed again tomorrow comes back by itself. */
  aside(now?: Date): Set<string>
  setAside(key: string, now?: Date): void
  takeBack(key: string): void
  forget(): void
}

const FIRST: Sorting = { order: 'needed', group: 'date' }
const GROUPS = ['date', 'project', 'kind']

/** `scope` names the persona, so each board has its own. */
export function sorterIn(store: Storage, scope: string): Sorter {
  const entry = `recall.questions ${scope}`
  type Kept = Partial<Sorting> & { aside?: Record<string, string> }
  const kept = (): Kept => { try { return (JSON.parse(store.getItem(entry) ?? '{}') as Kept | null) ?? {} } catch { return {} } }
  // A full device: the order holds until the page is closed.
  const write = (one: Kept) => { try { store.setItem(entry, JSON.stringify(one)) } catch { /* nothing to do */ } }
  const only = (all: Kept['aside'], now: Date) => Object.fromEntries(Object.entries(all ?? {}).filter(([, day]) => day === now.toDateString()))
  return {
    read() {
      const { order, group } = kept()
      return { order: order && Object.hasOwn(ORDERS, order) ? order : FIRST.order, group: group && GROUPS.includes(group) ? group : FIRST.group }
    },
    keep(sorting) { write({ ...kept(), ...sorting }) },
    aside: (now = new Date()) => new Set(Object.keys(only(kept().aside, now))),
    setAside(key, now = new Date()) { write({ ...kept(), aside: { ...only(kept().aside, now), [key]: now.toDateString() } }) },
    takeBack(key) { const one = kept(); write({ ...one, aside: Object.fromEntries(Object.entries(one.aside ?? {}).filter(([other]) => other !== key)) }) },
    forget() { store.removeItem(entry) },
  }
}
