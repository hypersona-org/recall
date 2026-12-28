import { describe, expect, it } from 'vitest'
import { typing } from './keyboard'

const press = (target: object | null, more = {}) => typing({ target: target as EventTarget, metaKey: false, ctrlKey: false, altKey: false, ...more })

describe('typing', () => {
  it('leaves the keys of a field and of the browser alone', () => {
    expect(press({ tagName: 'TEXTAREA' })).toBe(true)
    expect(press({ tagName: 'DIV', isContentEditable: true })).toBe(true)
    expect(press({ tagName: 'BODY' }, { metaKey: true })).toBe(true)
  })
  it('takes the others for the page', () => {
    expect(press({ tagName: 'BUTTON' })).toBe(false)
    expect(press(null)).toBe(false)
  })
})
