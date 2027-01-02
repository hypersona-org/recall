import { weekWords } from '../src/weeks'

const day = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
/** What the screens call a week of `?board=sorted`, where the 13th is the one of today. */
export const weekOf = (n: number, long = false) => weekWords({ key: `Cycle/${n}`, data: { name: `Cycle ${n}`, starts: day((n - 13) * 7 - 3), ends: day((n - 13) * 7 + 3), dateCreated: '' } }, long)
