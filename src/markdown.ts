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
  // A name that reads as an address could name another one than it opens, so the real one is shown.
  return href ? { part: { is: 'a', text: /^\s*(?:https?:|www\.)/i.test(name!) ? href : name!, href }, over: 0 } : undefined
}

const ITEM = /^\s*(?:[-*+]|(\d{1,9})[.)])\s+(.*)$/
const TICK = /^\[([ xX])\]\s+/
const FENCE = /^\s*```/
const DEEPEST_QUOTE = 3

/** The parts of a Markdown text. A single line break stays one, because people write comments that way. */
export function markdown(text: string, depth = 0): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const out: Block[] = []
  let paragraph: string[] = []
  const flush = () => { if (paragraph.length) out.push({ is: 'p', of: inline(paragraph.join('\n')) }); paragraph = [] }
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at]!
    const heading = /^#{1,6}\s+(.*)$/.exec(line)
    if (FENCE.test(line)) {
      flush()
      const code: string[] = []
      while (++at < lines.length && !FENCE.test(lines[at]!)) code.push(lines[at]!)
      out.push({ is: 'pre', text: code.join('\n') })
    } else if (heading) {
      flush()
      out.push({ is: 'h', of: inline(heading[1]!) })
    } else if (depth < DEEPEST_QUOTE && line.startsWith('>')) {
      flush()
      const quoted = [line]
      while (lines[at + 1]?.startsWith('>')) quoted.push(lines[++at]!)
      out.push({ is: 'quote', of: markdown(quoted.map((l) => l.replace(/^> ?/, '')).join('\n'), depth + 1) })
    } else if (ITEM.test(line)) {
      flush()
      const items: string[] = []
      const start = ITEM.exec(line)![1]
      for (; at < lines.length; at++) {
        const item = ITEM.exec(lines[at]!)
        if (item) items.push(item[2]!.replace(TICK, (_, x: string) => (x === ' ' ? '☐ ' : '☑ ')))
        else if (/^\s+\S/.test(lines[at]!)) items.push(`${items.pop()}\n${lines[at]!.trim()}`)
        else break
      }
      at--
      out.push({ is: start === undefined ? 'ul' : 'ol', ...(start === undefined ? {} : { start: Number(start) }), items: items.map(inline) })
    } else if (!line.trim() || /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) flush()
    else paragraph.push(line)
  }
  flush()
  return out
}
