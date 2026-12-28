import { describe, expect, it } from 'vitest'
import type { Kept } from './find'
import type { Project } from './kinds/project'
import type { Task } from './kinds/task'
import { agentsAtWork, openProjects, placeOf, savedState } from './places'

const dateCreated = '2026-01-05T09:00:00Z'
const task = (key: string, data: Partial<Task> = {}): Kept<Task> => ({ key, data: { name: key, status: 'Open', from: 'you', dateCreated, ...data } })
const project = (key: string, name: string, stage: Project['stage'] = 'Building'): Kept<Project> => ({ key, data: { name, stage, from: 'you', dateCreated } })

describe('the place a page belongs to', () => {
  it('counts the list, the board and a project under Tasks', () => {
    for (const page of ['tasks', 'board', 'projects', 'project']) expect(placeOf(page), page).toBe('tasks')
  })
  it('counts results under For you', () => expect(placeOf('review')).toBe('you'))
  it('counts one line under Lines', () => expect([placeOf('line'), placeOf('lines')]).toEqual(['lines', 'lines']))
  it('is the page itself for the others', () => {
    for (const page of ['today', 'you', 'agents', 'memory', 'timeline', 'more']) expect(placeOf(page)).toBe(page)
  })
  it('is no place for an address nobody made', () => expect(placeOf('constructor')).toBeUndefined())
})

describe('the projects in the navigation', () => {
  it('are those that go on, by name, with their tasks that are not finished', () => {
    const tasks = [task('1', { project: 'a' }), task('2', { project: 'a', status: 'Claimed' }), task('3', { project: 'a', status: 'Done' }), task('4', { project: 'a', status: 'Dropped' }), task('5')]
    expect(openProjects([project('b', 'Shop'), project('c', 'Attic', 'Finished'), project('a', 'Garden')], tasks))
      .toEqual([{ key: 'a', name: 'Garden', open: 2 }, { key: 'b', name: 'Shop', open: 0 }])
  })
})

describe('what stands beside a name', () => {
  it('counts each agent at work once, and not the person', () => {
    expect(agentsAtWork([
      task('1', { status: 'Claimed', claimedBy: 'claude' }), task('2', { status: 'Claimed', claimedBy: 'claude' }), task('3', { status: 'Claimed', claimedBy: 'codex' }),
      task('4', { status: 'Claimed', claimedBy: 'you' }), task('5', { status: 'Done', claimedBy: 'cursor' }), task('6', { status: 'Claimed' }),
    ])).toBe(2)
  })
  it('says what is not saved yet', () => expect([0, 1, 3].map(savedState)).toEqual(['Everything saved', '1 change not saved yet', '3 changes not saved yet']))
})
