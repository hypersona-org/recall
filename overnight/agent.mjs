// What the Night shift agent is: its name on the board, what it asks for, and the document that says who it is.
//
// The document is both things Hypersona reads at the agent's client ID: the client ID document (name, logo, redirect
// address) for the approval page, and the controlled identifier document (the public key) that lets the agent sign in
// with its own key while nobody is there. The build writes it to /overnight/client.json, next to the app, only when
// PUBLIC_URL is set and overnight/key.public.json exists, so a copy of this repository has no agent until you make a key.
import { existsSync, readFileSync } from 'node:fs'
import { address } from '../scripts/client-document.mjs'
import { taskShape } from '../src/kinds/task.ts'
import { updateShape } from '../src/kinds/update.ts'

export const AGENT = 'Night shift'
export const KEY_ID = 'key-1'
/** Where the approval page sends the person back to: `node overnight/cli.mjs connect` listens there. */
export const REDIRECT_URI = 'http://127.0.0.1:8976/'
export const PUBLIC_KEY = new URL('./key.public.json', import.meta.url)

/** It reads and changes tasks, and leaves one note. It never asks to delete, and never to read anything else. */
export const ACCESS = [
  { datatypes: [taskShape.iri], actions: ['read', 'modify'], purpose: 'Tidy your open tasks at night and leave you a note about it' },
  { datatypes: [updateShape.iri], actions: ['read', 'create'] },
]

/** Only the public half, whatever the file holds. */
export function publicHalf({ kty, crv, x, y } = {}) {
  if (kty !== 'EC' || crv !== 'P-256' || typeof x !== 'string' || typeof y !== 'string') {
    throw new Error('The key is not an EC key on P-256: make one with node overnight/cli.mjs key')
  }
  return { kty, crv, x, y }
}

/** The agent's document, for the app served at `url`. */
export function agentDocument(url, key) {
  const id = `${address(url)}/overnight/client.json`
  return {
    '@context': ['https://www.w3.org/ns/cid/v1'],
    id,
    client_id: id,
    client_name: AGENT,
    client_uri: `${url}/`,
    logo_uri: `${url}/icon-512.png`,
    tos_uri: `${url}/legal/terms`,
    policy_uri: `${url}/legal/privacy`,
    redirect_uris: [REDIRECT_URI],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
    scope: 'openid',
    authentication: [{ id: `${id}#${KEY_ID}`, type: 'JsonWebKey', controller: id, publicKeyJwk: publicHalf(key) }],
  }
}

/** A Vite plugin that adds the agent's document to a build. */
export function overnightDocument(env = process.env, file = PUBLIC_KEY) {
  return {
    name: 'overnight-document',
    apply: 'build',
    generateBundle() {
      if (!env.PUBLIC_URL || !existsSync(file)) return
      const document = agentDocument(env.PUBLIC_URL, JSON.parse(readFileSync(file, 'utf8')))
      this.emitFile({ type: 'asset', fileName: 'overnight/client.json', source: `${JSON.stringify(document, null, 2)}\n` })
    },
  }
}
