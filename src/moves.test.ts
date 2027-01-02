import { describe, expect, test } from 'vitest'
import { MOVES, canMoveTo, moved } from './moves'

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
    const weeks = { now: 'w2', has: (week?: string) => week === 'w1' || week === 'w2' }
    const inHand = { name: 'A', status: 'Claimed', from: 'you', dateCreated: dateModified } as const
    expect(moved('Open', now, inHand, weeks)).toMatchObject({ cycle: 'w2' })
    expect(moved('Open', now, { ...inHand, cycle: 'gone' }, weeks)).toMatchObject({ cycle: 'w2' })
    for (const [task, some] of [[{ ...inHand, cycle: 'w1' }, weeks], [{ ...inHand, status: 'Open', readiness: 'Backlog' }, weeks], [inHand, { ...weeks, now: undefined }]] as const) expect(moved('Open', now, task, some)).not.toHaveProperty('cycle')
    for (const to of ['Backlog', 'Working', 'Done'] as const) expect(moved(to, now, inHand, weeks)).not.toHaveProperty('cycle')
  })

  test('goes to the columns a person fills, never to an ask or a review', () => {
    expect(MOVES.map((move) => move.label)).toEqual(['Backlog', 'To do', 'Working', 'Done'])
    expect(['Backlog', 'Open', 'Working', 'Done'].every(canMoveTo)).toBe(true)
    expect(['Waiting on you', 'Review'].some(canMoveTo)).toBe(false)
  })
})
