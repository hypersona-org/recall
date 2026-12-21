// The agent's two sign-ins: once with the person there, who decides on Hypersona's approval page, and every night with
// the agent's own key.
//
// SDK 0.13 has neither half yet. Its next release brings `whileAway` on OAuthSession and `ServiceSession`; this file then
// becomes two constructor calls.
import { createServer } from 'node:http'
import { OAuthSession } from '@hypersona-org/sdk'
import { ACCESS, KEY_ID, REDIRECT_URI } from './agent.mjs'

const encode = (value) => Buffer.from(value).toString('base64url')

/** Asks the same access a second time for the agent itself, which puts "Works while you're away" on the approval page. */
export function askForItself(clientId, inner = fetch) {
  return (input, init) => {
    const asked = init?.body instanceof URLSearchParams && init.body.get('authorization_details')
    if (!asked) return inner(input, init)
    const body = new URLSearchParams(init.body)
    const details = JSON.parse(asked)
    body.set('authorization_details', JSON.stringify([...details, ...details.map((one) => ({ ...one, assignee: clientId }))]))
    return inner(input, { ...init, body })
  }
}

/** The address asked for, when it is the answer to the sign-in with this `state`. */
function answerTo(state, asked, redirect) {
  try {
    const url = new URL(asked, redirect)
    return url.origin === new URL(redirect).origin && url.pathname === '/' && url.searchParams.get('state') === state ? url.href : undefined
  } catch {
    return undefined
  }
}

/**
 * Waits for the browser to come back to REDIRECT_URI with the `state` the sign-in began with, and answers the address it
 * came back with. Any page open in the browser can send a request here meanwhile, so everything else is a 404 and the
 * wait goes on.
 */
export function comeBack(state, redirect = REDIRECT_URI) {
  const { port, hostname } = new URL(redirect)
  return new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      const answer = answerTo(state, request.url, redirect)
      if (!answer) {
        response.writeHead(404).end()
        return
      }
      response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' })
      response.end('Done. You can close this page and go back to the terminal.')
      server.close()
      resolve(answer)
    })
    server.on('error', reject)
    server.listen(Number(port), hostname)
  })
}

/** Lets the person decide, and answers the address of the storage they chose. The person's own tokens are not kept. */
export async function connect({ issuer, clientId, show, back = comeBack, fetch: inner = fetch }) {
  const session = new OAuthSession({
    issuer, clientId, redirectUri: REDIRECT_URI, access: ACCESS, fetch: askForItself(clientId, inner),
  })
  const { href, state } = await session.start()
  const returned = back(state)
  show(href)
  await session.complete(await returned)
  const connection = session.connection()
  if (!connection) throw new Error('The sign-in did not name a storage')
  return connection.storage
}

/** A token source for createClient that signs in with the agent's own key and renews before the token ends. */
export class NightSession {
  #options
  #current
  #pending

  constructor({ issuer, clientId, storage, key, fetch: inner = fetch, now = Date.now }) {
    this.#options = { issuer: issuer.replace(/\/$/, ''), clientId, storage, key, inner, now }
  }

  token() {
    return this.#current && this.#current.until > this.#options.now() ? this.#current.token : undefined
  }

  async fresh() {
    if (this.#current && this.#current.until - 30_000 > this.#options.now()) return this.#current.token
    this.#pending ??= this.#exchange().finally(() => { this.#pending = undefined })
    return this.#pending
  }

  async #exchange() {
    const { issuer, clientId, storage, inner, now } = this.#options
    const response = await inner(`${issuer}/oauth/token`, {
      method: 'POST',
      redirect: 'error',
      headers: { Accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
        subject_token: await this.#signed(),
        subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
        resource: storage,
        client_id: clientId,
      }),
    })
    const answer = await response.json().catch(() => ({}))
    if (!response.ok || typeof answer.access_token !== 'string') {
      throw new Error(answer.error === 'invalid_grant'
        ? 'Hypersona refused the sign-in: the agent is turned off, may not work while the person is away, or its public key is not published yet'
        : `Hypersona refused the sign-in (HTTP ${response.status})`)
    }
    this.#current = { token: answer.access_token, until: now() + (Number(answer.expires_in) || 60) * 1000 }
    return this.#current.token
  }

  /** A token of one minute that only this server accepts, and accepts once. */
  async #signed() {
    const { issuer, clientId, key, now } = this.#options
    const at = Math.floor(now() / 1000)
    const input = [
      { alg: 'ES256', typ: 'JWT', kid: KEY_ID },
      { iss: clientId, sub: clientId, aud: issuer, iat: at, exp: at + 60, jti: crypto.randomUUID() },
    ].map((part) => encode(JSON.stringify(part))).join('.')
    const algorithm = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' }
    const signer = await crypto.subtle.importKey('jwk', key, algorithm, false, ['sign'])
    return `${input}.${encode(new Uint8Array(await crypto.subtle.sign(algorithm, signer, Buffer.from(input))))}`
  }
}
