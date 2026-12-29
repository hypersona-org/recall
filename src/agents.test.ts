import { describe, expect, it } from 'vitest'
import { agentInWords, agentsOf, deedsOf, lastWritten, linesOf, numbersOf, whoCame, type Traces } from './agents'
import type { Kept } from './find'
import type { Ask } from './kinds/ask'
import type { Line } from './kinds/line'
import type { Review } from './kinds/review'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'
import type { Update } from './kinds/update'

const dateCreated = '2026-01-05T09:00:00Z'
const day = (n: number) => `2026-02-${String(n).padStart(2, '0')}T09:00:00Z`
const task = (key: string, data: Partial<Task> = {}): Kept<Task> => ({ key, data: { name: `Task ${key}`, status: 'Open', from: 'you', dateCreated, ...data } })
const ask = (key: string, from: string, at: string, on?: string): Kept<Ask> & { resource: string } => ({ key, resource: `r/${key}`, data: { question: `${key}? More words.`, from, dateCreated: at, task: on } })
const run = (key: string, on: string, agent: string, started: string, more: Partial<Run> = {}): Kept<Run> & { resource: string } => ({ key, resource: `r/${key}`, data: { task: on, agent, outcome: 'Delivered', started, ended: started, ...more } })
const review = (key: string, of: string, on: string, verdict: Review['verdict'], at: string): Kept<Review> => ({ key, data: { run: of, task: on, verdict, dateCreated: at } })
const update = (key: string, from: string, at: string, more: Partial<Update> = {}): Kept<Update> & { resource: string } => ({ key, resource: `r/${key}`, data: { text: `**${key}** is done`, from, dateCreated: at, ...more } })
const line = (key: string, agents?: string[]): Kept<Line> => ({ key, data: { name: `Line ${key}`, review: 'EveryResult', from: 'you', dateCreated, agents } })
const none: Traces = { tasks: [], updates: [], asks: [], runs: [], reviews: [], memories: [], lines: [] }

describe('the agents of the board', () => {
  it('are everyone that left a trace or is named for work, and never the person', () => {
    const rows: Traces = {
      ...none,
      tasks: [task('1', { claimedBy: 'claude', status: 'Done' }), task('2', { for: 'codex' }), task('3', { for: 'you' }), task('4')],
      updates: [update('u', 'cursor', day(3), { to: 'chatgpt' }), update('v', 'you', day(4))],
      asks: [ask('a', 'claude', day(2))], runs: [run('r', '1', 'night', day(1), { ended: undefined })],
      memories: [{ key: 'm', data: { writer: 'poet', learned: day(5) } }, { key: 'n', data: {} }], lines: [line('l', ['tester']), line('k')],
    }
    // The last seen first, and by name when nobody saw them.
    expect(agentsOf(rows, [], []).map(({ name, last }) => [name, last])).toEqual([
      ['poet', day(5)], ['cursor', day(3)], ['claude', day(2)], ['night', day(1)], ['chatgpt', ''], ['codex', ''], ['tester', ''],
    ])
  })
  it('came once they did something themselves, not when the person only named them', () => {
    const named: Traces = { ...none, tasks: [task('1', { for: 'codex' }), task('2', { claimedBy: 'you' })], updates: [update('v', 'you', day(4), { to: 'chatgpt' })], memories: [{ key: 'n', data: { writer: 'you' } }, { key: 'o', data: {} }], lines: [line('l', ['tester'])] }
    expect([...whoCame(named)]).toEqual([])
    const did: Traces = { ...none, tasks: [task('1', { claimedBy: 'claude', status: 'Done' })], updates: [update('u', 'cursor', day(3))], asks: [ask('a', 'codex', day(2))], runs: [run('r', '1', 'night', day(1))], memories: [{ key: 'm', data: { writer: 'poet' } }] }
    expect([...whoCame(did)]).toEqual(['claude', 'cursor', 'codex', 'night', 'poet'])
  })
  it('stand under what they do now, with a word on what that is', () => {
    const tasks = [
      task('1', { status: 'Claimed', claimedBy: 'busy', dateModified: day(4) }), task('2', { status: 'Claimed', claimedBy: 'asker' }),
      task('3', { status: 'Review', claimedBy: 'maker' }), task('4', { status: 'Done', claimedBy: 'quiet' }),
    ]
    const asks = [ask('a', 'asker', day(1), '2'), ask('b', 'busy', day(2))]
    const agents = agentsOf({ ...none, tasks, asks }, asks, [tasks[2]!])
    expect(agents.map((one) => [one.name, one.group, agentInWords(one)])).toEqual([
      ['busy', 'Working now', 'Task 1'], ['asker', 'Waiting on you', 'Waits for your answer'], ['maker', 'Waiting on you', 'Waits for your review'], ['quiet', 'Quiet', 'Nothing in hand'],
    ])
    expect(agents[0]).toMatchObject({ last: day(4), questions: [{ key: 'b' }] })
  })
  it('gives a result to who made it, not to who has the task', () => {
    const waits = task('1', { status: 'Review', claimedBy: 'claude' })
    const agents = agentsOf({ ...none, tasks: [waits], runs: [run('r', '1', 'codex', day(1))] }, [], [waits])
    expect(agents.map((one) => [one.name, one.results.length])).toEqual([['codex', 1], ['claude', 0]])
  })
})

describe('what an agent did', () => {
  const rows: Traces = {
    ...none,
    tasks: [task('1', { status: 'Done', claimedBy: 'claude', dateModified: day(9) }), task('2', { status: 'Review' }), task('3', { status: 'Done', claimedBy: 'claude', dateModified: '2026-01-09T09:00:00Z' })],
    runs: [
      run('r1', '1', 'claude', day(1)), run('r2', '1', 'claude', day(2)), run('r3', '2', 'claude', day(3)), run('r4', '2', 'claude', day(4), { outcome: 'Running' }),
      run('r5', 'gone', 'claude', day(5), { outcome: 'Failed', ended: undefined }), run('r6', '2', 'codex', day(6)),
    ],
    reviews: [review('v2', 'r2', '1', 'Approved', day(3)), review('v1', 'r1', '1', 'SentBack', day(2)), review('v3', 'r3', '2', 'Approved', day(4)), review('v4', 'r6', '2', 'Approved', day(7))],
    updates: [update('u1', 'claude', day(7), { task: '1' }), update('u2', 'claude', day(8)), update('u3', 'codex', day(8))],
    asks: [ask('a1', 'claude', day(9)), ask('a2', 'codex', day(9))],
    memories: [{ key: 'm1', data: { body: '# Trains over planes', writer: 'claude', learned: day(10) } }, { key: 'm2', data: { body: 'No day', writer: 'claude' } }],
    lines: [line('l1', ['claude']), line('l2'), line('l3')],
  }
  it('is told in sentences, the newest first', () => {
    expect(deedsOf('claude', rows).map(({ before, name = '', after = '' }) => before + name + after)).toEqual([
      'Remembered: Trains over planes', 'Asked: a1?', 'u2 is done', 'On Task 1: u1 is done', 'Could not finish a task that is gone.',
      'Finished Task 2. You approved it.', 'Finished Task 1. You approved it.', 'Sent Task 1 to review. You sent it back.',
    ])
    expect(deedsOf('codex', { ...rows, reviews: [] }).at(-1)).toMatchObject({ before: 'Sent ', name: 'Task 2', after: ' to review, third try.', task: '2' })
  })
  it('is finished without a word on a review when there was none', () => {
    const [deed] = deedsOf('claude', { ...none, tasks: [task('1', { status: 'Done' })], runs: [run('r1', '1', 'claude', day(1))] })
    expect(deed).toMatchObject({ before: 'Finished ', after: '.' })
  })
  it('is counted for this month, and for the first review of each task', () => {
    expect(numbersOf('claude', rows, new Date(day(20)))).toEqual({ finished: 1, approved: 1, reviewed: 2, questions: 1, memories: 2 })
    expect(numbersOf('nobody', rows, new Date(day(20)))).toEqual({ finished: 0, approved: 0, reviewed: 0, questions: 0, memories: 0 })
  })
  it('names the lines it may take or worked on', () => {
    const worked = { ...rows, runs: [run('r', '1', 'claude', day(1), { line: 'l3' })] }
    expect(linesOf('claude', worked).map((one) => one.key)).toEqual(['l1', 'l3'])
  })
  it('knows the last thing it wrote on the board', () => {
    expect(lastWritten('claude', rows)).toBe('r/a1')
    expect(lastWritten('nobody', rows)).toBeUndefined()
  })
})
