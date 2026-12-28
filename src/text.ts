// Pure helpers for text and links that agents and people write, with no browser or SDK dependency.

/**
 * A memory as a person reads it: a title and the text under it. A memory saved as Markdown may open with YAML front
 * matter (between two lines of `---`). Its `title`, `name` or `description` is then the title, and the front matter is
 * not shown. Otherwise the title is the first line with words, without Markdown marks (`#`, `>`, `*`,
 * `-`), which is how Hypersona names a text file.
 */
export function memoryText(body: string | undefined): { title: string, text: string } {
  let rest = (body ?? '').replace(/^\uFEFF/, '')
  let named: string | undefined
  const front = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(rest)
  if (front) {
    rest = rest.slice(front[0].length)
    const field = (key: string) => new RegExp(`^${key}:[ \\t]*(.*)$`, 'mi').exec(front[1])?.[1].trim().replace(/^(['"])(.*)\1$/, '$2')
    // A `name` can be a slug (`launch-plans`); a one-line `description` then reads better.
    const name = field('name')
    const slug = name && !/\s/.test(name) ? name : undefined
    named = field('title') || (slug ? undefined : name) || field('description') || slug?.replace(/[-_]+/g, ' ') || undefined
  }
  const lines = rest.split(/\r?\n/).map((l) => l.replace(/^[#>*\-\s]+/, '').trim()).filter(Boolean)
  const title = named ?? lines[0] ?? ''
  const text = (named ? lines : lines.slice(1)).join(' ')
  return { title: title.length > 120 ? `${title.slice(0, 119).trimEnd()}…` : title, text }
}

/**
 * A link from agent-written data that the screens may open: https only, or http on this machine. Anything else, such as
 * a javascript: or data: address, which a shape's uri type still accepts, gives undefined and is not shown as a link.
 */
export function safeLink(url: string | undefined): string | undefined {
  if (!url) return undefined
  try {
    const u = new URL(url)
    if (u.protocol === 'https:') return u.href
    if (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) return u.href
  } catch { /* not an address */ }
  return undefined
}

/**
 * The targets of an HTTP `Link` header, each between `<` and the next `>`, in order (RFC 8288). Empty targets are left
 * out. One pass over the header.
 */
export function linkTargets(header: string): string[] {
  const targets: string[] = []
  for (let open = header.indexOf('<'); open !== -1; ) {
    const close = header.indexOf('>', open + 1)
    if (close === -1) break
    if (close > open + 1) targets.push(header.slice(open + 1, close))
    open = header.indexOf('<', close + 1)
  }
  return targets
}

/** The day a date field holds, or undefined while someone is still typing the year: then it is the year 2, 20 or 20289. */
export const wholeDay = (value: string): string | undefined => (/^2\d{3}-\d\d-\d\d$/.test(value) ? value : undefined)

const DAY_AND_TIME = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
/** When something was, in a line of text: `11:38` today, `yesterday, 11:38`, or `24 Dec, 11:38`. */
export function moment(iso: string, now = new Date()): string {
  const at = new Date(iso)
  const time = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (at.toDateString() === now.toDateString()) return time
  return `${at.toDateString() === yesterday.toDateString() ? 'yesterday' : DAY_AND_TIME.format(at)}, ${time}`
}
/** The same after a word such as asked: `at 11:09`, or `yesterday, 10:39`. */
export const sayTime = (iso: string, now = new Date()) => (new Date(iso).toDateString() === now.toDateString() ? `at ${moment(iso, now)}` : moment(iso, now))

const TIMES = ['dateCreated', 'dateModified', 'started', 'ended', 'learned']
/** A row with its times in UTC, as Recall writes them. An agent may write one with an offset (`17:09+01:00`), and the
 * screens sort times as text. A due day and an event keep theirs, where the offset says which day is meant. */
export function inUtc<T extends object>(data: T): T {
  const held = data as Record<string, unknown>
  const other = TIMES.filter((name) => typeof held[name] === 'string' && !/\.\d{3}Z$/.test(held[name] as string) && !Number.isNaN(Date.parse(held[name] as string)))
  return other.length ? { ...data, ...Object.fromEntries(other.map((name) => [name, new Date(held[name] as string).toISOString()])) } : data
}
