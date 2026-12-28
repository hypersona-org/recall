import type { Authors } from '@hypersona-org/sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, shallowRef } from 'vue'
import { useWritten, type Signed } from './written'

const OWN = 'https://app.example/client.json'
const by = (created: string, modified?: string) => ({ created: { app: created }, ...(modified ? { modified: { app: modified } } : {}) }) as Authors

describe('useWritten', () => {
  let online: () => void = () => {}
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('addEventListener', (_: string, listener: () => void) => { online = listener })
    vi.stubGlobal('removeEventListener', () => { online = () => {} })
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  const settle = () => vi.advanceTimersByTimeAsync(0)
  const start = (writers: (resource: string) => Promise<Authors>, first: Signed[]) => {
    const signed = shallowRef(first)
    const scope = effectScope()
    const written = scope.run(() => useWritten(writers, OWN, signed))!
    return { signed, scope, written }
  }

  it('names the other app that wrote or changed a text, and nothing for this app', async () => {
    const answers: Record<string, Authors> = { a: by('https://claude.ai/x.json'), b: by(OWN), c: by(OWN, 'https://claude.ai/x.json'), d: by(OWN, 'https://claude.ai/x.json') }
    const { written } = start((r) => Promise.resolve(answers[r]!), [{ key: 'a', resource: 'a', text: '' }, { key: 'b', resource: 'b', text: '' }, { key: 'c', resource: 'c', text: '' }, { key: 'd', resource: 'd', text: '', madeOnly: true }])
    await settle()
    expect([...written.value]).toEqual([['a', { how: 'written', by: 'Claude' }], ['c', { how: 'changed', by: 'Claude' }]])
  })

  it('asks once for a text, and again when it changed', async () => {
    const writers = vi.fn(() => Promise.resolve(by(OWN)))
    const { signed } = start(writers, [{ key: 'a', resource: 'a', text: 'one' }])
    signed.value = [{ key: 'a', resource: 'a', text: 'one' }]
    await nextTick()
    expect(writers).toHaveBeenCalledTimes(1)
    signed.value = [{ key: 'a', resource: 'a', text: 'two' }]
    await nextTick()
    expect(writers).toHaveBeenCalledTimes(2)
  })

  it('asks again until it knows, later each time, at once with a connection, and never after it is closed', async () => {
    const writers = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    const { scope } = start(writers, [{ key: 'a', resource: 'a', text: '' }])
    await settle()
    await vi.advanceTimersByTimeAsync(5000)
    expect(writers).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(5000)
    expect(writers).toHaveBeenCalledTimes(2)
    online()
    expect(writers).toHaveBeenCalledTimes(3)
    await settle()
    scope.stop()
    await vi.advanceTimersByTimeAsync(600_000)
    expect(writers).toHaveBeenCalledTimes(3)
  })
})
