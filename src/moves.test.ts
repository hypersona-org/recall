import { describe, expect, test } from 'vitest'
import { MOVES, canMoveTo, moved, planned } from './moves'

const now = new Date('2026-12-22T10:00:00Z')
const dateModified = '2026-12-22T10:00:00.000Z'

describe('moving a task', () => {
  test('to To do opens it for any agent', () => {
    const change = moved('Open', now)
    expect(change).toEqual({ status: 'Open', dateModified, claimedBy: undefined })
    // The key is there, as an update only removes a field it names.
    expect(Object.keys(change)).toContain('claimedBy')
  })

  test('to Working gives it to the person', () => {
    expect(moved('Working', now)).toEqual({ status: 'Claimed', dateModified, claimedBy: 'you' })
  })

  test('to Done keeps who worked on it', () => {
    const change = moved('Done', now)
    expect(change).toEqual({ status: 'Done', dateModified })
    expect(Object.keys(change)).not.toContain('claimedBy')
  })

  test('to Backlog keeps it for later, and out of it takes away that it waits there', () => {
    const later = moved('Backlog', now)
    expect(later).toEqual({ status: 'Open', readiness: 'Backlog', dateModified, claimedBy: undefined })
    const held = { name: 'A', status: 'Open', from: 'you', dateCreated: dateModified, readiness: 'Backlog', onHold: true } as const
    for (const to of ['Open', 'Working', 'Done'] as const) expect(Object.entries(moved(to, now, held)).filter(([, value]) => value === undefined).map(([name]) => name)).toEqual(expect.arrayContaining(['readiness', 'onHold']))
    // What an agent said about it stays when it was not kept for later.
    expect(moved('Open', now, { ...held, readiness: 'Waiting', onHold: undefined })).not.toHaveProperty('readiness')
  })

  test('back to To do keeps work without a week in the one that runs', () => {
    const inHand = { name: 'A', status: 'Claimed', from: 'you', dateCreated: dateModified } as const
    expect(moved('Open', now, inHand, 'w2')).toMatchObject({ cycle: 'w2' })
    // A week that this device does not know stays too.
    for (const [task, some] of [[{ ...inHand, cycle: 'not read yet' }, 'w2'], [{ ...inHand, status: 'Open', readiness: 'Backlog' }, 'w2'], [inHand, undefined]] as const) expect(moved('Open', now, task, some)).not.toHaveProperty('cycle')
    for (const to of ['Backlog', 'Working', 'Done'] as const) expect(moved(to, now, inHand, 'w2')).not.toHaveProperty('cycle')
  })

  test('a week takes a task out of the backlog, but never off hold', () => {
    const idea = { name: 'A', status: 'Open', from: 'you', dateCreated: dateModified, readiness: 'Backlog' } as const
    expect(Object.keys(planned(idea, 'w2'))).toEqual(['cycle', 'readiness'])
    for (const [task, week] of [[{ ...idea, onHold: true }, 'w2'], [idea, undefined]] as const) expect(Object.keys(planned(task, week))).toEqual(['cycle'])
  })

  test('goes to the columns a person fills, never to an ask or a review', () => {
    expect(MOVES.map((move) => move.label)).toEqual(['Backlog', 'To do', 'Working', 'Done'])
    expect(['Backlog', 'Open', 'Working', 'Done'].every(canMoveTo)).toBe(true)
    expect(['Waiting on you', 'Review'].some(canMoveTo)).toBe(false)
  })
})
