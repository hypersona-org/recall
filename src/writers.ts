// Who really wrote something that is signed as the person. The name in `from` is what the writer put there, and an agent
// can put `you`. Hypersona keeps which app each write came through, and no app can change that.
import type { Authors } from '@hypersona-org/sdk'

/** Another app than this one wrote it, or changed it after. */
export interface Written { how: 'written' | 'changed', by: string }

const KNOWN: [RegExp, string][] = [[/(^|\.)(claude\.ai|claude\.com|anthropic\.com)$/, 'Claude'], [/(^|\.)(chatgpt\.com|openai\.com)$/, 'ChatGPT'], [/(^|\.)cursor\.(com|sh)$/, 'Cursor']]

/** What to call an app: its client ID is an address for most, and then its host says whose it is. */
export function appName(clientId: string): string {
  try {
    const { protocol, hostname, pathname } = new URL(clientId)
    if (protocol === 'https:') {
      // Recall's own agent that works overnight is a client next to the app (overnight/README.md).
      if (hostname === 'recall.hypersona.org' && pathname === '/overnight/client.json') return 'Night shift'
      return KNOWN.find(([host]) => host.test(hostname))?.[1] ?? hostname
    }
  } catch { /* not an address */ }
  return 'another app'
}

/** What stands beside a text signed as the person, or nothing when it came through this app or Hypersona does not know. */
export function notByYou(authors: Authors | undefined, ownClientId: string): Written | undefined {
  const { created, modified } = authors ?? {}
  if (created?.app && created.app !== ownClientId) return { how: 'written', by: appName(created.app) }
  if (modified?.app && modified.app !== ownClientId) return { how: 'changed', by: appName(modified.app) }
  return undefined
}
