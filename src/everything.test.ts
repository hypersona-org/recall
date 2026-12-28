import { describe, expect, it } from 'vitest'
import { searchAll, type Searched } from './everything'
import type { Task } from './kinds/task'

const dateCreated = '2026-01-05T09:00:00Z'
const task = (key: string, data: Partial<Task> = {}) => ({ key, data: { name: key, status: 'Open' as const, from: 'you', dateCreated, ...data } })
const board = (given: Partial<Searched> = {}): Searched => ({ waiting: [], tasks: [], comments: [], memories: [], ...given })

describe('the search of the whole board', () => {
  it('finds nothing without words', () => {
    expect(searchAll(board({ tasks: [task('Seeds')] }), '  ')).toEqual({ questions: [], tasks: [], allTasks: 0, memories: [] })
  })
  it('finds questions, tasks and memories', () => {
    const hits = searchAll(board({
      waiting: [{ key: 'q', data: { question: 'Which **seeds** first? Both are in stock.', from: 'claude', dateCreated } }, { key: 'r', data: { question: 'Paint it?', from: 'codex', dateCreated } }],
      tasks: [task('Order seeds'), task('Paint')],
      memories: [{ key: 'm', data: { body: 'Prefers local seeds', kind: 'Preference' } }, { key: 'n', data: { body: 'Wakes early' } }],
    }), ' SEEDS ')
    expect(hits.questions).toMatchObject([{ key: 'q', from: 'claude' }])
    expect(hits.questions[0]!.title).toContain('first?')
    expect(hits.questions[0]!.title).not.toContain('in stock')
    expect(hits.tasks.map(({ task: found }) => found.key)).toEqual(['Order seeds'])
    expect(hits.memories).toEqual([{ key: 'm', title: 'Prefers local seeds', kind: 'Preference' }])
  })
  it('gives the comment that holds the words', () => {
    const said = { key: 'u', data: { text: 'The seeds came in', from: 'claude', task: 'Shed', dateCreated } }
    expect(searchAll(board({ tasks: [task('Shed')], comments: [said] }), 'seeds').tasks).toEqual([{ task: task('Shed'), comment: said }])
  })
  it('puts open tasks before finished ones, the most urgent first, and leaves a dropped one out', () => {
    const tasks = [task('Seeds done', { status: 'Done', priority: 'Urgent' }), task('Seeds low', { priority: 'Low' }), task('Seeds high', { priority: 'High' }), task('Seeds gone', { status: 'Dropped' })]
    expect(searchAll(board({ tasks }), 'seeds').tasks.map(({ task: found }) => found.key)).toEqual(['Seeds high', 'Seeds low', 'Seeds done'])
  })
  it('shows six of a kind and counts them all', () => {
    const tasks = Array.from({ length: 9 }, (_, i) => task(`Seeds ${i}`))
    const hits = searchAll(board({ tasks }), 'seeds')
    expect([hits.tasks.length, hits.allTasks]).toEqual([6, 9])
  })
})
