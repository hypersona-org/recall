// node overnight/cli.mjs key | connect | run [--dry-run]
//
// The private key and the storage it may work in are kept in RECALL_NIGHT_HOME (by default ~/.config/recall-overnight),
// readable by you only and outside the repository. Neither is ever printed.
import { existsSync } from 'node:fs'
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createClient } from '@hypersona-org/sdk'
import { AGENT, PUBLIC_KEY, publicHalf } from './agent.mjs'
import { work } from './night.mjs'
import { NightSession, connect } from './sign-in.mjs'

const USAGE = 'Use: node overnight/cli.mjs key | connect | run [--dry-run]'

export function settings(env = process.env) {
  return {
    issuer: env.VITE_HYPERSONA ?? 'https://app.hypersona.org',
    clientId: env.RECALL_NIGHT_CLIENT_ID ?? 'https://recall.hypersona.org/overnight/client.json',
    home: env.RECALL_NIGHT_HOME ?? join(homedir(), '.config', 'recall-overnight'),
    publicKey: PUBLIC_KEY,
  }
}

const files = (home) => ({ key: join(home, 'key.json'), storage: join(home, 'storage.json') })

async function keep(file, value) {
  await writeFile(file, `${JSON.stringify(value)}\n`, { mode: 0o600 })
  await chmod(file, 0o600)
}

async function kept(file, missing) {
  if (!existsSync(file)) throw new Error(missing)
  return JSON.parse(await readFile(file, 'utf8'))
}

/** Makes the agent's key once: the private half stays here, the public half goes in the repository. */
export async function makeKey({ home, publicKey }, log = console.log) {
  const { key } = files(home)
  if (existsSync(key)) throw new Error(`There is a key already in ${home}. Remove it first to make another`)
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  await mkdir(home, { recursive: true, mode: 0o700 })
  await keep(key, await crypto.subtle.exportKey('jwk', pair.privateKey))
  const open = publicHalf(await crypto.subtle.exportKey('jwk', pair.publicKey))
  await writeFile(publicKey, `${JSON.stringify(open, null, 2)}\n`)
  log('Made a key. Commit overnight/key.public.json: it is the public half, and the next release publishes it.')
}

export async function main(args, { env = process.env, log = console.log, show = log, fetch: inner = fetch, back } = {}) {
  const [command, ...flags] = args
  const { issuer, clientId, home, publicKey } = settings(env)
  const { key, storage } = files(home)
  if (command === 'key' && flags.length === 0) return makeKey({ home, publicKey }, log)
  if (command === 'connect' && flags.length === 0) {
    await mkdir(home, { recursive: true, mode: 0o700 })
    const chosen = await connect({ issuer, clientId, back, fetch: inner,
      show: (url) => show(`Open this address, choose a persona and leave "Works while you're away" on:\n${url}`) })
    await keep(storage, { storage: chosen })
    return log(`${AGENT} is connected`)
  }
  if (command === 'run' && flags.every((flag) => flag === '--dry-run')) {
    const place = await kept(storage, 'Not connected yet: node overnight/cli.mjs connect')
    const session = new NightSession({ issuer, clientId, storage: place.storage, fetch: inner,
      key: await kept(key, 'No key yet: node overnight/cli.mjs key') })
    return work(createClient({ storage: place.storage, auth: session, fetch: inner }), { dryRun: flags.length > 0, log })
  }
  throw new Error(USAGE)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
