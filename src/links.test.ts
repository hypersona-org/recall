import { describe, expect, it } from 'vitest'
import { lastPart, shownLink } from './links'

const read = (address: string, given?: string) => { const link = shownLink(address, given); return link && [link.kind, link.name, link.where] }

describe('shownLink', () => {
  it.each([
    ['https://www.figma.com/design/KEY/Reminder-mail?node-id=1-3', ['figma', 'Reminder mail', 'Figma']],
    ['https://www.figma.com/design/KEY', ['figma', 'Design', 'Figma']],
    ['https://linear.app/example/issue/ABC-12/send-a-reminder', ['linear', 'ABC-12 Send a reminder', 'Linear']],
    ['https://linear.app/example/project/launch-week-0123456789ab', ['linear', 'Launch week', 'Linear']],
    ['https://linear.app/', ['linear', 'Linear', 'Linear']],
    ['https://github.com/example/invoices/pull/48', ['github', 'Pull request 48', 'GitHub · invoices']],
    ['https://github.com/example/invoices/releases/tag/v1.2.0', ['github', 'Release V1.2.0', 'GitHub · invoices']],
    ['https://github.com/example/invoices/releases', ['github', 'Releases', 'GitHub · invoices']],
    ['https://github.com/example/invoices/tree/main', ['github', 'example/invoices', 'GitHub']],
    ['https://claude.ai/artifact/abc', ['page', 'Page', 'claude.ai']],
    ['https://claude.ai/code/project/chan_1?thread=2', ['chat', 'Conversation', 'claude.ai']],
    ['https://claude.ai/code/session_1', ['chat', 'Coding session', 'claude.ai']],
    ['https://example.org/a/b/', ['page', 'example.org/a/b', '']],
    ['https://github.com/a/b/constructor/1', ['github', 'a/b', 'GitHub']],
  ])('names %s', (address, expected) => { expect(read(address)).toEqual(expected) })

  it('takes the name the writer gave, and still says where the link goes', () => {
    expect(read('https://example.org/x', 'words of the mail')).toEqual(['page', 'Words of the mail', 'example.org'])
    expect(read('https://github.com/example/invoices/pull/48', 'The change')).toEqual(['github', 'The change', 'GitHub · invoices'])
  })
  it('does not take another host for a site it knows', () => {
    expect(read('https://figma.com.example.org/design/KEY/Plan')).toEqual(['page', 'figma.com.example.org/design/KEY/Plan', ''])
    expect(read('https://constructor/a')).toEqual(['page', 'constructor/a', ''])
  })
  it('says the host on its own when it is too long to be read in the name', () => {
    const host = 'accounts.google.com.login-login.example.net'
    expect(read(`https://${host}/x`)).toEqual(['page', `${host}/x`, host])
  })
  it('takes what an address ends with, also with a stray % sign', () => {
    expect(lastPart('https://pod.example/r/Meeting%20notes')).toBe('Meeting notes')
    expect(lastPart('https://pod.example/r/50%')).toBe('50%')
    expect(lastPart('https://pod.example/')).toBe('https://pod.example/')
  })
  it('has no link for an address the screens may not open', () => {
    expect(shownLink('javascript:alert(1)')).toBeUndefined()
    expect(shownLink('http://example.org')).toBeUndefined()
  })
  it('keeps a part it cannot decode', () => { expect(read('https://www.figma.com/design/KEY/50%-off')).toEqual(['figma', '50% off', 'Figma']) })
})
