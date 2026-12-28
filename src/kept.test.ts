import { describe, expect, it } from 'vitest'
import { keptMemories } from './kept'

type Data = { body: string, kind?: string }
type How = 'conflict' | 'failure'
/** One memory as two pages see it: what is refused is shared, the rows are each page's own. */
function pages() {
  const refused = new Map<string, How>()
  const all: { tell(): void }[] = []
  const page = () => {
    const rows = new Map<string, Data>([['m', { body: 'Noor pays\n\nAlways.', kind: 'Fact' }], ['n', { body: 'Other' }]])
    const status: (() => void)[] = []
    const changes: (() => void)[] = []
    const why = (how: How) => (key: string) => (refused.get(key) === how ? { kind: 'delete' } : undefined)
    const memories = {
      rows: { get toArray() { return [...rows].map(([key, data]) => ({ key, data })) }, subscribeChanges: (run: () => void) => { changes.push(run) } },
      ready: Promise.resolve(), currentKey: (key: string) => (key === 'new' ? 'm' : key),
      conflict: why('conflict'), failure: why('failure'),
      dismiss(key: string) { refused.delete(key); all.forEach((one) => one.tell()) },
      remove(key: string) { rows.delete(key) },
      onStatus(run: () => void) { status.push(run) },
    } as unknown as Parameters<typeof keptMemories>[0]
    const tell = () => status.forEach((run) => run())
    all.push({ tell })
    return { kept: keptMemories(memories), tell, back(body = 'Noor pays\n\nAlways.') { rows.set('m', { body, kind: 'Fact' }); changes.forEach((run) => run()) } }
  }
  return { page, refuse(how: How) { refused.set('m', how); all.forEach((one) => one.tell()) }, refused }
}

describe('a memory that Hypersona keeps', () => {
  it('is told where it was forgotten and on every other page, until the person has seen it', () => {
    const { page, refuse, refused } = pages()
    const [here, there] = [page(), page()]
    here.kept.remove('m')
    // The refusal comes a moment before the memory is back on this page.
    refuse('failure')
    expect(here.kept.list.value).toEqual([])
    expect(there.kept.list.value).toMatchObject([{ key: 'm', text: 'Noor pays', unsent: 'new', forget: { kind: 'Fact', refused: true } }])
    here.back()
    expect(here.kept.list.value).toHaveLength(1)
    here.kept.see('new')
    expect([here.kept.list.value, there.kept.list.value, [...refused]]).toEqual([[], [], []])
  })
  it('is told where it was forgotten, also when another page showed it first', () => {
    const { page, refuse } = pages()
    const [here, there] = [page(), page()]
    here.kept.remove('m')
    refuse('failure')
    there.kept.see('m')
    here.back()
    expect(there.kept.list.value).toEqual([])
    expect(here.kept.list.value).toMatchObject([{ key: 'm', forget: { refused: true } }])
    here.kept.see('m')
    expect(here.kept.list.value).toEqual([])
  })
  it('has its new words when it changed, and is not told while it is being deleted again', () => {
    const { page, refuse, refused } = pages()
    const { kept, back } = page()
    kept.remove('m')
    refuse('conflict')
    back('Sam pays')
    expect(kept.list.value).toMatchObject([{ text: 'Sam pays', forget: { body: 'Sam pays' } }])
    expect(kept.list.value[0]!.forget).not.toHaveProperty('refused')
    refused.clear()
    kept.remove('m')
    back('Sam pays')
    expect(kept.list.value).toEqual([])
  })
  it('is told by a page that opens later', async () => {
    const { page, refuse } = pages()
    refuse('failure')
    const { kept } = page()
    await Promise.resolve()
    expect(kept.list.value).toHaveLength(1)
  })
})
