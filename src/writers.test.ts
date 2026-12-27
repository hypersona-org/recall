import { describe, expect, it } from 'vitest'
import { appName, notByYou } from './writers'

const OWN = 'https://recall.hypersona.org/client.json'
const by = (app?: string) => ({ person: 'https://app.hypersona.org/cid/o/1', ...(app ? { app } : {}) })

describe('who wrote what is signed as the person', () => {
  it('is quiet about what came through this app, and when nobody knows', () => {
    expect(notByYou({ created: by(OWN), modified: by(OWN) }, OWN)).toBeUndefined()
    expect(notByYou({ created: by() }, OWN)).toBeUndefined()
    expect(notByYou({}, OWN)).toBeUndefined()
    expect(notByYou(undefined, OWN)).toBeUndefined()
  })
  it('names the app that wrote it', () => expect(notByYou({ created: by('https://claude.ai/oauth/client.json'), modified: by(OWN) }, OWN)).toEqual({ how: 'written', by: 'Claude' }))
  it('names the app that changed what the person wrote', () => expect(notByYou({ created: by(OWN), modified: by('https://chatgpt.com/x') }, OWN)).toEqual({ how: 'changed', by: 'ChatGPT' }))
})

describe('the name of an app', () => {
  it('goes by the host, and never takes a lookalike for a known one', () => {
    expect(appName('https://notes.example/client.json')).toBe('notes.example')
    expect(appName('https://notclaude.ai/client.json')).toBe('notclaude.ai')
    expect(appName('https://claude.ai.evil.example/')).toBe('claude.ai.evil.example')
    expect(appName('https://recall.hypersona.org/overnight/client.json')).toBe('Night shift')
  })
  it('says another app for a client ID that is no address', () => {
    expect(appName('0f3c')).toBe('another app')
    expect(appName('urn:uuid:0f3c')).toBe('another app')
  })
})
