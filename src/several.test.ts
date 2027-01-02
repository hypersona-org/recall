import { describe, expect, it } from 'vitest'
import type { Kept } from './find'
import type { Task } from './kinds/task'
import { plan, told, untouched, type Change } from './several'

const NOW = new Date('2026-01-08T09:00:00Z')
const dateModified = NOW.toISOString()
const task = (key: string, data: Partial<Task> = {}): Kept<Task> => ({ key, data: { name: key, status: 'Open', from: 'you', dateCreated: '2026-01-05T09:00:00Z', ...data } })
const COLUMNS: Record<string, string> = { Claimed: 'Working' }
const columnOf = (t: Kept<Task>) => (t.key === 'asked' ? 'Waiting on you' : COLUMNS[t.data.status] ?? t.data.status)
const run = (tasks: Kept<Task>[], change: Change) => plan(tasks, columnOf, change, NOW)
const patches = (tasks: Kept<Task>[], change: Change) => Object.fromEntries(run(tasks, change).steps.map((s) => [s.key, s.patch]))

describe('changing several tasks', () => {
  it('moves them like the open card does, and leaves asks and results waiting', () => {
    const tasks = [task('a', { status: 'Claimed', claimedBy: 'claude' }), task('b', { status: 'Done' }), task('asked', { status: 'Claimed' }), task('c', { status: 'Review' })]
    const { steps, waiting } = run(tasks, { what: 'status', to: 'Done', name: 'Done' })
    expect(steps).toEqual([{ key: 'a', patch: { status: 'Done', dateModified }, before: { status: 'Claimed', dateModified: undefined } }])
    expect(waiting).toBe(2)
  })
  it('sets a priority, cycle or project only where it differs', () => {
    expect(patches([task('a', { priority: 'Low' }), task('b', { priority: 'High' })], { what: 'priority', to: 'High' })).toEqual({ a: { priority: 'High', dateModified } })
    expect(patches([task('a'), task('b', { cycle: 'c2' })], { what: 'cycle', to: 'c2', name: 'Cycle 2' })).toEqual({ a: { cycle: 'c2', dateModified } })
    expect(patches([task('a', { project: 'p1' })], { what: 'project', to: 'p2', name: 'Shop' })).toEqual({ a: { project: 'p2', dateModified } })
  })
  it('plans an idea for later with its week, and takes the milestone off with its project', () => {
    const [idea] = run([task('a', { cycle: 'c2', readiness: 'Backlog' })], { what: 'cycle', to: 'c2', name: 'Cycle 2' }).steps
    expect(Object.entries(idea!.patch)).toEqual([['cycle', 'c2'], ['readiness', undefined], ['dateModified', dateModified]])
    expect(idea!.before).toMatchObject({ readiness: 'Backlog' })
    const [other] = run([task('a', { project: 'p1', milestone: 'm1' })], { what: 'project', to: 'p2', name: 'Shop' }).steps
    expect(Object.entries(other!.patch)).toContainEqual(['milestone', undefined])
    expect(other!.before).toMatchObject({ project: 'p1', milestone: 'm1' })
  })
  it('keeps work that is given to another agent in the week that runs', () => {
    const weeks = { now: 'w2', has: (week?: string) => week === 'w1' }
    const tasks = [task('a', { status: 'Claimed', claimedBy: 'claude' }), task('b', { status: 'Claimed', claimedBy: 'claude', cycle: 'w1' }), task('c')]
    expect(plan(tasks, columnOf, { what: 'give', to: 'codex' }, NOW, weeks).steps.map(({ patch }) => patch.cycle)).toEqual(['w2', undefined, undefined])
  })
  it('adds a label and keeps the others', () => {
    expect(patches([task('a', { labels: ['bug'] }), task('b'), task('c', { labels: ['docs'] })], { what: 'label', to: 'docs', name: 'Docs' }))
      .toEqual({ a: { labels: ['bug', 'docs'], dateModified }, b: { labels: ['docs'], dateModified } })
  })
  it('gives work to an agent, also what another one works on, but not what is done or in review', () => {
    const tasks = [task('a'), task('b', { status: 'Claimed', claimedBy: 'claude' }), task('c', { status: 'Claimed', claimedBy: 'codex' }), task('d', { for: 'codex' }), task('e', { status: 'Done' }), task('f', { status: 'Review' })]
    const given = { status: 'Open', for: 'codex', claimedBy: undefined, dateModified }
    expect(run(tasks, { what: 'give', to: 'codex' })).toMatchObject({ steps: [{ key: 'a', patch: given }, { key: 'b', patch: given }], waiting: 2 })
  })
  it('gives work back to any agent', () => {
    const tasks = [task('a'), task('b', { for: 'codex' }), task('c', { status: 'Claimed', claimedBy: 'you' })]
    expect(run(tasks, { what: 'give' }).steps.map((s) => s.key)).toEqual(['b', 'c'])
  })
})

describe('taking a change back', () => {
  const before = task('a', { status: 'Claimed', claimedBy: 'claude', dateModified: '2026-01-06T09:00:00Z' })
  const [step] = run([before], { what: 'give', to: 'codex' }).steps

  it('knows what stood there before', () => expect(step!.before).toEqual({ status: 'Claimed', for: undefined, claimedBy: 'claude', dateModified: '2026-01-06T09:00:00Z' }))
  it('sees that somebody went on with the task since', () => {
    // The sync leaves a field out once it is empty.
    const { claimedBy: _, ...after } = { ...before.data, ...step!.patch }
    expect(untouched(after, step!)).toBe(true)
    expect(untouched({ ...after, status: 'Claimed', claimedBy: 'codex' }, step!)).toBe(false)
  })
})

describe('telling what happened', () => {
  it('names the change and how many tasks it took', () => {
    expect(told({ what: 'cycle', to: 'c', name: 'Cycle 14' }, 3, 0)).toBe('3 tasks moved to Cycle 14')
    expect(told({ what: 'priority', to: 'High' }, 1, 0)).toBe('1 task set to High')
    expect(told({ what: 'label', to: 'l', name: 'Bug' }, 2, 0)).toBe('Bug added to 2 tasks')
    expect(told({ what: 'give', to: 'codex' }, 2, 0)).toBe('2 tasks given to codex')
    expect(told({ what: 'give' }, 2, 1)).toBe('2 tasks given to any agent. 1 task left as it was')
  })
  it('says what stayed', () => {
    const done = { what: 'status', to: 'Done', name: 'Done' } as const
    expect(told(done, 1, 2)).toBe('1 task moved to Done. 2 tasks left as they were, waiting for your answer or review')
    expect(told(done, 0, 1)).toBe('1 task left as it was, waiting for your answer or review')
    expect(told(done, 0, 0)).toBe('Nothing to change')
  })
})
