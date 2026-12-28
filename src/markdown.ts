// The Markdown agents and people write, read into a tree of plain parts. Markdown.vue draws each part as an element with
// text in it, so nothing a task or comment holds ever becomes HTML. No browser or SDK here.
import { safeLink } from './text'

export type Inline = string | { is: 'b' | 'i' | 'code' | 'at', text: string } | { is: 'a', text: string, href: string }
export type Block =
  | { is: 'p' | 'h', of: Inline[] }
  | { is: 'ul' | 'ol', start?: number, items: Inline[][] }
  | { is: 'pre', text: string }
  | { is: 'quote', of: Block[] }

// Each part runs to the next mark of its kind on the same line and has a largest length, so a long text stays quick to read.
const PARTS = [
  '`(?<code>[^`\\n]{1,1000})`',
  '\\*\\*(?<b>[^*\\n]{1,1000})\\*\\*',
  '(?<![*\\w])\\*(?<i>[^*\\s](?:[^*\\n]{0,998}[^*\\s])?)\\*(?![*\\w])',
  '(?<!\\w)_(?<u>[^_\\s](?:[^_\\n]{0,998}[^_\\s])?)_(?!\\w)',
  '!?\\[(?<name>[^[\\]\\n]{1,500})\\]\\((?<to>[^()\\s]{1,2000})\\)',
  '(?<url>https?://[^\\s<>"`]{1,2000})',
  '(?<![\\w@/.])@(?<at>[\\w-]{1,60})',
]
const INLINE = new RegExp(PARTS.join('|'), 'gu')
/** Signs that end a sentence rather than the address before them. */
const AFTER_ADDRESS = '.,;:!?)]\'*_'

function inline(text: string): Inline[] {
  const out: Inline[] = []
  let done = 0
  for (const match of text.matchAll(INLINE)) {
    const found = part(match.groups!)
    if (!found) continue
    if (match.index > done) out.push(text.slice(done, match.index))
    out.push(found.part)
    done = match.index + match[0].length - found.over
  }
  if (done < text.length) out.push(text.slice(done))
  return out
}
/** One marked part, and how many signs at its end do not belong to it. Undefined leaves the text as it was written. */
function part(groups: Record<string, string | undefined>): { part: Inline, over: number } | undefined {
  const { code, b, i, u, name, to, url, at } = groups
  if (code) return { part: { is: 'code', text: code }, over: 0 }
  if (b) return { part: { is: 'b', text: b }, over: 0 }
  if (i ?? u) return { part: { is: 'i', text: (i ?? u)! }, over: 0 }
  if (at) return { part: { is: 'at', text: `@${at}` }, over: 0 }
  if (url) {
    let end = url.length
    while (AFTER_ADDRESS.includes(url[end - 1]!)) end--
    const href = safeLink(url.slice(0, end))
    return href ? { part: { is: 'a', text: url.slice(0, end), href }, over: url.length - end } : undefined
  }
  const href = safeLink(to)
  return href ? { part: { is: 'a', text: honest(name!, href), href }, over: 0 } : undefined
}
/** A name that reads as an address could name another one than it opens, so where it goes is shown too. */
function honest(name: string, href: string): string {
  const read = name.replace(/[\p{Cf}\p{DI}]/gu, '').trim()
  if (/^(?:https?:|www\.)/i.test(read)) return href
  const host = /^[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+(?=[/:?#]|$)/u.exec(read)?.[0]
  const to = new URL(href).hostname
  return host && host.toLowerCase() !== to ? `${name} (${to})` : name
}

const ITEM = /^\s*(?:[-*+]|(\d{1,9})[.)])\s+(\S.*)?$/
const HEADING = /^#{1,6}\s+(\S.*)?$/
const TICK = /^\[([ xX])\]\s+/
const FENCE = /^\s*```/
const DEEPEST_QUOTE = 3

/** The parts of a Markdown text. A single line break stays one, because people write comments that way. */
export function markdown(text: string, depth = 0): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const out: Block[] = []
  let paragraph: string[] = []
  const flush = () => { if (paragraph.length) out.push({ is: 'p', of: inline(paragraph.join('\n')) }); paragraph = [] }
  let at = 0
  /** The lines from here on that pass, taken out of the text. */
  const take = (passes: (line: string) => boolean) => {
    const from = at
    while (at < lines.length && passes(lines[at]!)) at++
    return lines.slice(from, at)
  }
  while (at < lines.length) {
    const line = lines[at]!
    const heading = HEADING.exec(line)
    const item = ITEM.exec(line)
    if (FENCE.test(line)) {
      flush()
      at++
      out.push({ is: 'pre', text: take((l) => !FENCE.test(l)).join('\n') })
      at++
    } else if (heading) {
      flush()
      out.push({ is: 'h', of: inline(heading[1] ?? '') })
      at++
    } else if (depth < DEEPEST_QUOTE && line.startsWith('>')) {
      flush()
      const quoted = take((l) => l.startsWith('>')).map((l) => l.replace(/^> ?/, ''))
      out.push({ is: 'quote', of: markdown(quoted.join('\n'), depth + 1) })
    } else if (item) {
      flush()
      const of = items(take((l) => ITEM.test(l) || /^\s+\S/.test(l))).map(inline)
      out.push(item[1] === undefined ? { is: 'ul', items: of } : { is: 'ol', start: Number(item[1]), items: of })
    } else {
      if (!line.trim() || /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) flush()
      else paragraph.push(line)
      at++
    }
  }
  flush()
  return out
}
/** The items of a list. A line that is moved in belongs to the item above it. */
function items(lines: string[]): string[] {
  const out: string[] = []
  for (const line of lines) {
    const item = ITEM.exec(line)
    if (item) out.push((item[2] ?? '').replace(TICK, (_, x: string) => (x === ' ' ? '☐ ' : '☑ ')))
    else out.push(`${out.pop()}\n${line.trim()}`)
  }
  return out
}

export interface Named { href: string, name?: string }

const childrenOf = (block: Block): Inline[] => {
  switch (block.is) {
    case 'pre': return [block.text]
    case 'quote': return block.of.flatMap(childrenOf)
    case 'ul': case 'ol': return block.items.flat()
    default: return block.of
  }
}
/** The links in a text, each with the name the writer gave it. An address on its own has none. */
export function linksIn(text: string): Named[] {
  return markdown(text).flatMap(childrenOf).flatMap((it) => (typeof it !== 'string' && it.is === 'a'
    ? [{ href: it.href, ...(/^https?:/i.test(it.text) ? {} : { name: it.text }) }] : []))
}
/** The words of a text on one line, without its marks. */
export const plainText = (text: string) => markdown(text)
  .map((block) => childrenOf(block).map((it) => (typeof it === 'string' ? it : it.text)).join('')).join(' ').replace(/\s+/g, ' ').trim()
