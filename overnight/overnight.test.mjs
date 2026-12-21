import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises'
import { get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { ACCESS, REDIRECT_URI, agentDocument, overnightDocument, publicHalf } from './agent.mjs'
import { main, makeKey, settings } from './cli.mjs'
import { MOST, note, plan, work } from './night.mjs'
import { NightSession, askForItself, comeBack, connect } from './sign-in.mjs'

const NOW = new Date('2027-01-20T03:00:00')
const CLIENT = 'https://recall.example/overnight/client.json'
const BASE = 'https://hypersona.example'
const STORAGE = `${BASE}/p/persona-1/storage`
let made = 0
const task = (name, more = {}) => ({
  resource: `${BASE}/r/${++made}`, etag: '"1"',
  data: { name, status: 'Open', from: 'you', dateCreated: `2027-01-10T10:00:${String(made % 60).padStart(2, '0')}Z`, ...more },
})
const answer = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const keyPair = () => crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const jwk = (key) => crypto.subtle.exportKey('jwk', key)

afterEach(() => { vi.restoreAllMocks() })

describe('the plan', () => {
  test('drops the later of two tasks with one name, and says which one it kept', () => {
    const [first, second] = [task('Buy milk', { dateCreated: '2027-01-01T00:00:00Z' }), task('buy  milk.')]
    const changes = plan([second, first], NOW)
    expect(changes).toHaveLength(1)
    expect(changes[0].entity).toBe(second)
    expect(changes[0].data).toMatchObject({ status: 'Dropped', duplicateOf: first.resource, result: 'The same as "Buy milk", which is older' })
  })

  test('keeps the same name in two projects', () => {
    expect(plan([task('Write the brief', { project: 'a' }), task('Write the brief', { project: 'b' })], NOW)).toEqual([])
  })

  test('moves what was due before today to this morning, and leaves today and later alone', () => {
    const late = task('Call the dentist', { due: '2027-01-17T09:00:00.000Z' })
    const changes = plan([late, task('Lunch', { due: new Date('2027-01-20T00:00:00').toISOString() }), task('Trip', { due: '2027-02-01T09:00:00Z' })], NOW)
    expect(changes.map(({ entity }) => entity)).toEqual([late])
    expect(changes[0].data.due).toBe(new Date('2027-01-20T09:00:00').toISOString())
    expect(changes[0].why).toBe('moved "Call the dentist" to today, it was due 2027-01-17')
  })

  test('leaves the date of a task in the backlog alone', () => {
    const late = { due: '2027-01-17T09:00:00.000Z' }
    expect(plan([task('Learn Dutch', { ...late, readiness: 'Backlog' })], NOW)).toEqual([])
    expect(plan([task('Call mum', { ...late, readiness: 'Ready' })], NOW)).toHaveLength(1)
  })

  test('tidies a name, together with a late date in one change', () => {
    const [change] = plan([task(' pay  rent ', { due: '2027-01-01T09:00:00Z' })], NOW)
    expect(change.data.name).toBe('Pay rent')
    expect(change.why).toContain(' and tidied the name "Pay rent"')
  })

  test('never touches a task someone claimed, delivered or finished', () => {
    const late = { due: '2027-01-01T09:00:00Z' }
    expect(plan([task('a', { ...late, claimedBy: 'claude' }), ...['Claimed', 'Review', 'Done', 'Dropped'].map((status) => task('b', { ...late, status }))], NOW)).toEqual([])
  })
})

describe('the night', () => {
  function board(tasks, update = async () => undefined, leave = async () => undefined) {
    const notes = []
    const updated = []
    const client = {
      shape: async (shape) => shape.name === 'Task'
        ? { list: async () => tasks, update: async (entity, data) => { await update(entity); updated.push(data) } }
        : { create: async (data) => { await leave(); notes.push(data) } },
    }
    return { client, notes, updated }
  }
  const refuse = (status) => Object.assign(new Error('refused'), { status })

  test('changes the tasks and leaves one note', async () => {
    const { client, notes, updated } = board([task('buy milk'), task('Fine already')])
    const log = vi.fn()
    const { done } = await work(client, { now: NOW, log })
    expect(done).toHaveLength(1)
    expect(updated).toEqual([expect.objectContaining({ name: 'Buy milk', dateModified: NOW.toISOString() })])
    expect(notes).toEqual([{ from: 'Night shift', to: 'you', dateCreated: NOW.toISOString(), text: expect.stringContaining('I tidied 1 task last night:\n- Tidied the name "Buy milk"') }])
  })

  test('a dry run changes nothing', async () => {
    const { client, notes, updated } = board([task('buy milk')])
    const log = vi.fn()
    await work(client, { now: NOW, dryRun: true, log })
    expect([notes, updated]).toEqual([[], []])
    expect(log).toHaveBeenCalledWith('Would have tidied the name "Buy milk"')
    await work(board([]).client, { now: NOW, dryRun: true, log })
    expect(log).toHaveBeenLastCalledWith('Nothing to tidy')
  })

  test('leaves alone what the person changed or deleted meanwhile, and says so', async () => {
    const [mine, gone, other] = [task('call mum'), task('old thing'), task('buy milk')]
    const { client, notes } = board([mine, gone, other], async (entity) => {
      if (entity === mine) throw refuse(412)
      if (entity === gone) throw refuse(404)
    })
    const { done, skipped } = await work(client, { now: NOW, log: vi.fn() })
    expect([done.length, skipped.length]).toEqual([1, 2])
    expect(notes[0].text).toContain('2 changed while I worked')
  })

  test('stops at the limit and says how much is left', async () => {
    const { client, notes, updated } = board(Array.from({ length: MOST + 3 }, (_, i) => task(`task ${i}`)))
    const { left } = await work(client, { now: NOW, log: vi.fn() })
    expect([updated.length, left]).toEqual([MOST, 3])
    expect(notes[0].text).toContain('3 more could be tidied')
  })

  test('when one change is refused it stops, still leaves the note, and fails', async () => {
    let calls = 0
    const { client, notes } = board([task('one'), task('two'), task('three')], async () => {
      if (++calls === 2) throw refuse(403)
    })
    await expect(work(client, { now: NOW, log: vi.fn() })).rejects.toThrow('refused')
    expect(calls).toBe(2)
    expect(notes).toHaveLength(1)
  })

  test('when all access ends halfway it tells the first reason, and logs that there is no note', async () => {
    let calls = 0
    const ended = Object.assign(new Error('access ended'), { status: 403 })
    const { client, notes, updated } = board([task('one'), task('two'), task('three')],
      async () => { if (++calls === 2) throw ended }, async () => { throw refuse(403) })
    const log = vi.fn()
    await expect(work(client, { now: NOW, log })).rejects.toBe(ended)
    expect([updated.length, notes.length]).toEqual([1, 0])
    expect(log).toHaveBeenCalledWith('Changed: tidied the name "One"')
    expect(log).toHaveBeenLastCalledWith(expect.stringMatching(/^Could not leave a note/))
  })

  test('a night whose only failure is the note fails too', async () => {
    const { client, updated } = board([task('one')], undefined, async () => { throw refuse(500) })
    await expect(work(client, { now: NOW, log: vi.fn() })).rejects.toThrow('refused')
    expect(updated).toHaveLength(1)
  })

  test('a quiet night leaves no note', async () => {
    const { client, notes } = board([task('Fine')])
    const log = vi.fn()
    await work(client, { now: NOW, log })
    expect(notes).toEqual([])
    expect(log).toHaveBeenCalledWith('Nothing to tidy')
  })

  test('the note counts', () => {
    expect(note([{ why: 'a' }, { why: 'b' }], [], 0)).toMatch(/^I tidied 2 tasks last night:\n- A\n- B\nYou can undo/)
  })
})

describe('the identity', () => {
  test('it asks for no delete and for nothing but tasks and updates', () => {
    expect(ACCESS.flatMap(({ actions }) => actions)).toEqual(['read', 'modify', 'read', 'create'])
    expect(ACCESS.flatMap(({ datatypes }) => datatypes).map((iri) => iri.split('#')[1])).toEqual(['Task', 'Update'])
  })

  test('its document names it and holds only the public key', async () => {
    const pair = await keyPair()
    const document = agentDocument('https://recall.example', await jwk(pair.privateKey))
    expect(document).toMatchObject({ id: CLIENT, client_id: CLIENT, redirect_uris: [REDIRECT_URI] })
    const [method] = document.authentication
    expect(method).toMatchObject({ id: `${CLIENT}#key-1`, type: 'JsonWebKey', controller: CLIENT })
    expect(Object.keys(method.publicKeyJwk).sort()).toEqual(['crv', 'kty', 'x', 'y'])
  })

  test('another kind of key is refused', () => {
    expect(() => publicHalf()).toThrow('P-256')
    expect(() => publicHalf({ kty: 'EC', crv: 'P-384', x: 'x', y: 'y' })).toThrow('P-256')
  })

  test('the build writes the document only with an address and a key', async () => {
    const file = join(await mkdtemp(join(tmpdir(), 'night-')), 'key.json')
    const emitted = []
    const build = (env) => overnightDocument(env, pathToFileURL(file)).generateBundle.call({ emitFile: (one) => emitted.push(one) })
    build({ PUBLIC_URL: 'https://recall.example' })
    await writeFile(file, JSON.stringify(publicHalf(await jwk((await keyPair()).publicKey))))
    build({})
    expect(emitted).toEqual([])
    build({ PUBLIC_URL: 'https://recall.example' })
    expect(emitted[0].fileName).toBe('overnight/client.json')
    expect(JSON.parse(emitted[0].source).id).toBe(CLIENT)
  })
})

describe('signing in at night', () => {
  test('sends a token its own key signed, once per five minutes', async () => {
    const pair = await keyPair()
    let now = Date.parse('2027-01-20T03:00:00Z')
    const sent = []
    const session = new NightSession({ issuer: `${BASE}/`, clientId: CLIENT, storage: STORAGE, key: await jwk(pair.privateKey), now: () => now,
      fetch: async (url, init) => { sent.push({ url, body: init.body }); return answer({ access_token: `t${sent.length}`, expires_in: 300 }) } })
    expect(session.token()).toBeUndefined()
    expect(await Promise.all([session.fresh(), session.fresh()])).toEqual(['t1', 't1'])
    expect(session.token()).toBe('t1')
    expect(sent[0].url).toBe(`${BASE}/oauth/token`)
    expect(sent[0].body.get('resource')).toBe(STORAGE)
    expect(sent[0].body.get('subject_token_type')).toBe('urn:ietf:params:oauth:token-type:jwt')
    const [header, claims, signature] = sent[0].body.get('subject_token').split('.')
    const read = (part) => JSON.parse(Buffer.from(part, 'base64url').toString())
    expect(read(header)).toEqual({ alg: 'ES256', typ: 'JWT', kid: 'key-1' })
    expect(read(claims)).toMatchObject({ iss: CLIENT, sub: CLIENT, aud: BASE, iat: now / 1000, exp: now / 1000 + 60 })
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, Buffer.from(signature, 'base64url'), Buffer.from(`${header}.${claims}`))).toBe(true)
    now += 280_000
    expect(await session.fresh()).toBe('t2')
    expect(read(sent[1].body.get('subject_token').split('.')[1]).jti).not.toBe(read(claims).jti)
    now += 301_000
    expect(session.token()).toBeUndefined()
  })

  test('says why it is refused, without the server\'s words', async () => {
    const key = await jwk((await keyPair()).privateKey)
    const refused = (body, status) => new NightSession({ issuer: BASE, clientId: CLIENT, storage: STORAGE, key, fetch: async () => answer(body, status) }).fresh()
    await expect(refused({ error: 'invalid_grant' }, 400)).rejects.toThrow('the agent is turned off')
    await expect(refused({ error: 'server_error', error_description: 'x' }, 503)).rejects.toThrow(/\(HTTP 503\)$/)
    await expect(refused({}, 200)).rejects.toThrow('HTTP 200')
  })
})

describe('connecting', () => {
  test('asks the same again for the agent itself, and touches no other request', async () => {
    const inner = vi.fn(async () => answer({}))
    const asking = askForItself(CLIENT, inner)
    await asking(`${BASE}/par`, { method: 'POST', body: new URLSearchParams({ authorization_details: '[{"type":"t"}]', state: 's' }) })
    const body = inner.mock.calls[0][1].body
    expect(JSON.parse(body.get('authorization_details'))).toEqual([{ type: 't' }, { type: 't', assignee: CLIENT }])
    expect(body.get('state')).toBe('s')
    const other = { method: 'POST', body: new URLSearchParams({ code: 'c' }) }
    await asking(`${BASE}/token`, other)
    expect(inner.mock.calls[1][1]).toBe(other)
  })

  test('the page the browser comes back to waits for its own state, whatever else asks', async () => {
    const redirect = 'http://127.0.0.1:18976/'
    const back = comeBack('s', redirect)
    const status = (path) => new Promise((resolve, reject) => {
      get({ host: '127.0.0.1', port: 18976, path }, (response) => { response.resume(); resolve(response.statusCode) }).on('error', reject)
    })
    for (const path of ['/', '//', '/?state=other&code=x', '/?code=x', '/else?state=s&code=c', '//elsewhere.example/?state=s&code=c']) {
      expect(await status(path), path).toBe(404)
    }
    expect(await (await fetch(`${redirect}?state=s&code=c`)).text()).toContain('You can close this page')
    expect(await back).toBe(`${redirect}?state=s&code=c`)
  })

  test('a server that asks for nothing we know ends the connect', async () => {
    await expect(connect({ issuer: BASE, clientId: CLIENT, show: vi.fn(), fetch: async () => answer({}, 404) })).rejects.toThrow()
  })
})

describe('the command line', () => {
  const home = async () => mkdtemp(join(tmpdir(), 'night-'))

  test('makes a key once, readable by its owner only, and prints none of it', async () => {
    const folder = join(await home(), 'deep')
    const publicKey = join(await home(), 'key.public.json')
    const log = vi.fn()
    await makeKey({ home: folder, publicKey }, log)
    const kept = JSON.parse(await readFile(join(folder, 'key.json'), 'utf8'))
    expect((await stat(join(folder, 'key.json'))).mode & 0o777).toBe(0o600)
    expect(Object.keys(JSON.parse(await readFile(publicKey, 'utf8')))).toEqual(['kty', 'crv', 'x', 'y'])
    expect(JSON.stringify(log.mock.calls)).not.toContain(kept.d)
    await expect(makeKey({ home: folder, publicKey }, log)).rejects.toThrow('There is a key already')
  })

  test('says what is missing and how to use it', async () => {
    const folder = await home()
    const env = { RECALL_NIGHT_HOME: folder }
    await expect(main(['run'], { env })).rejects.toThrow('Not connected yet')
    await writeFile(join(folder, 'storage.json'), JSON.stringify({ storage: STORAGE }))
    await expect(main(['run'], { env })).rejects.toThrow('No key yet')
    for (const args of [[], ['sleep'], ['run', '--now'], ['key', 'x']]) await expect(main(args, { env })).rejects.toThrow('Use: node')
    expect(settings({})).toMatchObject({ issuer: 'https://app.hypersona.org', clientId: 'https://recall.hypersona.org/overnight/client.json' })
  })

  test('a refused sign-in at night changes nothing', async () => {
    const folder = await home()
    await makeKey({ home: folder, publicKey: join(folder, 'public.json') }, vi.fn())
    await writeFile(join(folder, 'storage.json'), JSON.stringify({ storage: STORAGE }))
    const asked = []
    const run = main(['run'], { env: { RECALL_NIGHT_HOME: folder, VITE_HYPERSONA: BASE }, log: vi.fn(),
      fetch: async (input) => { asked.push(String(input?.url ?? input)); return answer({ error: 'invalid_grant' }, 400) } })
    await expect(run).rejects.toThrow('the agent is turned off')
    expect(new Set(asked)).toEqual(new Set([`${BASE}/oauth/token`]))
  })

  /** A Hypersona that lets a person connect the agent, then lets the agent exchange its own token. */
  function hypersona() {
    const seen = { exchanges: [], listed: 0 }
    let nonce
    const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const respond = async (input, init) => {
      const url = new URL(String(input?.url ?? input))
      const body = init?.body
      if (url.pathname.startsWith('/.well-known/')) {
        return answer({ issuer: BASE, authorization_endpoint: `${BASE}/oauth/authorize`, token_endpoint: `${BASE}/oauth/token`,
          pushed_authorization_request_endpoint: `${BASE}/oauth/par`, code_challenge_methods_supported: ['S256'] })
      }
      if (url.pathname === '/oauth/par') {
        nonce = body.get('nonce')
        seen.state = body.get('state')
        seen.details = JSON.parse(body.get('authorization_details'))
        return answer({ request_uri: 'urn:request:1', expires_in: 60 }, 201)
      }
      if (url.pathname === '/oauth/token' && body.get('grant_type') === 'authorization_code') {
        const id = `${b64({ alg: 'ES256' })}.${b64({ iss: BASE, aud: CLIENT, sub: `${BASE}/cid/persona-1`, nonce })}.x`
        return answer({ access_token: 'persons-own-token', token_type: 'Bearer', expires_in: 300, id_token: id, refresh_token: 'persons-refresh' })
      }
      if (url.pathname === '/oauth/token') {
        seen.exchanges.push(body.get('resource'))
        return answer({ access_token: 'agents-token', expires_in: 300 })
      }
      if (url.pathname === '/cid/persona-1') {
        return answer({ id: `${BASE}/cid/persona-1`, service: [{ type: 'https://www.w3.org/ns/lws#Storage', serviceEndpoint: STORAGE }] })
      }
      seen.bearer = new Headers(init?.headers ?? input?.headers).get('Authorization')
      return answer({ title: 'Not Found', status: 404 }, 404)
    }
    return { seen, respond }
  }

  test('connects once with the person, keeps only the storage, and signs in alone at night', async () => {
    const folder = await home()
    const env = { RECALL_NIGHT_HOME: folder, VITE_HYPERSONA: BASE, RECALL_NIGHT_CLIENT_ID: CLIENT }
    await makeKey({ home: folder, publicKey: join(folder, 'public.json') }, vi.fn())
    const { seen, respond } = hypersona()
    const show = vi.fn()
    const log = vi.fn()
    const back = vi.fn(async (state) => `${REDIRECT_URI}?code=c&state=${state}&iss=${encodeURIComponent(BASE)}`)
    await main(['connect'], { env, log, show, fetch: respond, back })
    expect(back).toHaveBeenCalledWith(seen.state)
    expect(show.mock.calls[0][0]).toContain(`${BASE}/oauth/authorize?client_id=${encodeURIComponent(CLIENT)}&request_uri=`)
    expect(seen.details.map(({ assignee }) => assignee)).toEqual([undefined, undefined, CLIENT, CLIENT])
    expect(log).toHaveBeenCalledWith('Night shift is connected')
    const kept = await readFile(join(folder, 'storage.json'), 'utf8')
    expect(JSON.parse(kept)).toEqual({ storage: STORAGE })
    expect((await stat(join(folder, 'storage.json'))).mode & 0o777).toBe(0o600)

    await expect(main(['run', '--dry-run'], { env, log, fetch: respond })).rejects.toThrow()
    expect(seen.exchanges).toEqual([STORAGE])
    expect(seen.bearer).toBe('Bearer agents-token')
  })
})
