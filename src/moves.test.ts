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

  test('goes to the three columns a person fills, never to an ask or a review', () => {
    expect(MOVES.map((move) => move.label)).toEqual(['To do', 'Working', 'Done'])
    expect(['Open', 'Working', 'Done'].every(canMoveTo)).toBe(true)
    expect(['Waiting on you', 'Review'].some(canMoveTo)).toBe(false)
  })
})
