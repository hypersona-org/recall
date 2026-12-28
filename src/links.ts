// What a link is called on the screen. A question's links are stored as addresses only, so their names come from the
// question's own text or from the address. Where a link goes is always read from the address itself.
import { safeLink } from './text'

export type LinkKind = 'figma' | 'linear' | 'github' | 'chat' | 'page'
export interface ShownLink { href: string, kind: LinkKind, name: string, where: string }

/** A part of an address as people write it. One with a stray % sign stays as it is. */
export function decoded(part: string): string {
  try { return decodeURIComponent(part) } catch { return part }
}
/** What an address ends with, such as the name of a file. */
export const lastPart = (address: string) => decoded(new URL(address).pathname.split('/').filter(Boolean).at(-1) ?? address)
/** The words in a part of an address, such as `launch-posts`. */
function words(part: string | undefined): string {
  const text = decoded(part ?? '').replace(/[-_+\s]+/g, ' ').trim()
  return text.charAt(0).toUpperCase() + text.slice(1)
}
/** A name without the id that some addresses end with. */
const withoutId = (part: string | undefined) => part?.replace(/-[0-9a-f]{12}$/, '')

type Read = { kind: LinkKind, name: string, where: string }
const SITES: Record<string, (path: string[]) => Read> = {
  'figma.com': ([, , title]) => ({ kind: 'figma', name: words(title) || 'Design', where: 'Figma' }),
  'linear.app': ([, what, id, title]) => {
    const name = what === 'issue' ? [id, words(title)].filter(Boolean).join(' ') : words(withoutId(id))
    return { kind: 'linear', name: name || 'Linear', where: 'Linear' }
  },
  'github.com': ([owner, repository, what, id, tag]) => {
    const names: Record<string, string> = { pull: `Pull request ${id}`, issues: `Issue ${id}`, releases: tag ? `Release ${words(tag)}` : 'Releases' }
    const known = what && (id || what === 'releases') && Object.hasOwn(names, what) ? names[what] : undefined
    const whole = [owner, repository].filter(Boolean).join('/')
    return { kind: 'github', name: known ?? (whole || 'GitHub'), where: known && repository ? `GitHub · ${repository}` : 'GitHub' }
  },
  'claude.ai': ([first, second]) => (['chat', 'code', 'project', 'share'].includes(first ?? '')
    ? { kind: 'chat', name: second === 'project' || first !== 'code' ? 'Conversation' : 'Coding session', where: 'claude.ai' }
    : { kind: 'page', name: 'Page', where: 'claude.ai' }),
}

/** A longer host may not fit in the name, and its end says whose site it is. */
const LONG = 28
/** A link as a row shows it, or nothing for an address the screens may not open. */
export function shownLink(address: string, given?: string): ShownLink | undefined {
  const href = safeLink(address)
  // A name from the middle of a sentence starts a row here.
  const title = given && given.charAt(0).toUpperCase() + given.slice(1)
  if (!href) return undefined
  const { hostname, pathname } = new URL(href)
  const host = hostname.replace(/^www\./, '')
  const read = Object.hasOwn(SITES, host) ? SITES[host]!(pathname.split('/').filter(Boolean)) : undefined
  if (!read) return { href, kind: 'page', name: title ?? `${host}${pathname.replace(/\/$/, '')}`, where: given || host.length > LONG ? host : '' }
  return { href, kind: read.kind, name: title ?? read.name, where: read.where }
}
