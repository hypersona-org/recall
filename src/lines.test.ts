import { describe, expect, it } from 'vitest'
import type { Kept } from './find'
import type { Line } from './kinds/line'
import type { Review } from './kinds/review'
import type { Run } from './kinds/run'
import type { Task } from './kinds/task'
import { agentsInWords, howItWent, onItNow, openOn, wentInWords, type Went } from './lines'

const dateCreated = '2026-01-05T09:00:00Z'
const task = (key: string, status: Task['status'], line?: string): Kept<Task> => ({ key, data: { name: `Task ${key}`, status, from: 'you', dateCreated, line } })
const run = (key: string, on: string, line?: string): Kept<Run> => ({ key, data: { task: on, agent: 'claude', outcome: 'Delivered', started: dateCreated, line } })
const review = (of: string, on: string, verdict: Review['verdict'], day: number): Kept<Review> => ({ key: `v${of}`, data: { run: of, task: on, verdict, dateCreated: `2026-02-${String(day).padStart(2, '0')}T09:00:00Z` } })
const went = (...approved: boolean[]): Went[] => approved.map((one, i) => ({ key: String(i), task: 'a', name: 'A', approved: one }))

describe('the tasks of a line', () => {
  const tasks = [task('a', 'Open', 'l'), task('b', 'Done', 'l'), task('c', 'Dropped', 'l'), task('d', 'Review', 'l'), task('e', 'Open', 'k'), task('f', 'Claimed', 'l'), task('g', 'Open')]
  it('are open until they are done or dropped', () => expect(openOn('l', tasks).map((one) => one.key)).toEqual(['a', 'd', 'f']))
  it('start with what somebody took', () => expect(onItNow('l', tasks).map((one) => one.key)).toEqual(['d', 'f', 'a']))
})

describe('how a line went', () => {
  it('takes the first review of each task on it, the oldest first', () => {
    const rows = {
      tasks: [task('a', 'Done', 'l'), task('b', 'Done', 'l')], runs: [run('1', 'a', 'l'), run('2', 'a', 'l'), run('3', 'b', 'l'), run('4', 'x', 'k'), run('5', 'gone', 'l')],
      reviews: [review('3', 'b', 'Approved', 9), review('2', 'a', 'Approved', 3), review('1', 'a', 'SentBack', 2), review('4', 'x', 'Approved', 1), review('5', 'gone', 'Approved', 10)],
    }
    expect(howItWent('l', rows).map(({ name, approved }) => [name, approved])).toEqual([['Task a', false], ['Task b', true], ['A task that is gone', true]])
  })
  it('shows the last eight', () => {
    const ten = Array.from({ length: 10 }, (_, i) => String(i))
    expect(howItWent('l', { tasks: [], runs: ten.map((key) => run(key, key, 'l')), reviews: ten.map((key, i) => review(key, key, 'Approved', i + 1)) }).map((one) => one.task)).toEqual(ten.slice(2))
  })
  it('is told in a sentence', () => {
    expect([went(), went(true), went(false), went(true, true), went(false, false, false), went(true, false, true)].map(wentInWords)).toEqual([
      'You have not reviewed a result yet.', 'It was approved the first time.', 'It was sent back the first time.', 'Both were approved the first time.',
      'All three were sent back the first time.', 'Two approved the first time, one sent back.',
    ])
  })
})

it('says who may take a line', () => {
  const line = (agents?: string[]): Line => ({ name: 'L', review: 'NoReview', from: 'you', dateCreated, agents })
  expect([line(), line([]), line(['claude', 'codex'])].map(agentsInWords)).toEqual(['Any agent', 'Any agent', 'claude, codex'])
})
