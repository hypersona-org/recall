// The app's legal documents (terms, privacy notice, providers), written into the build as plain pages.
//
// The text is Markdown under legal/, one file per document, so a change to a text is a reviewable change to one .md
// file. The file name is the address: legal/terms.md becomes /legal/terms.html, which GitHub Pages serves at
// /legal/terms. The pages need no script and load nothing from another site. The lines between the --- marks at the
// top of a file name the document and its version.
//
// Only the Markdown these texts use is read: headings, paragraphs, lists, tables, bold, italics, links and email
// addresses. Raw HTML in a file is shown as text, never run.

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
  'November', 'December']

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 2026-12-04 as "4 December 2026". */
export function longDate(date) {
  const [year, month, day] = date.split('-').map(Number)
  return `${day} ${MONTHS[month - 1]} ${year}`
}

/** One line of text: escaped first, then links, email addresses, bold and italics. */
export function inline(text) {
  const links = []
  let out = markdownLinks(escape(text), (label, href) => {
    const file = /^([a-z][a-z-]*)\.md$/.exec(href)
    const target = file ? `${file[1]}` : href
    if (!file && !/^(https:|mailto:)/.test(target)) throw new Error(`legal: a link goes to ${href}; use https or a .md file`)
    links.push(`<a href="${target}"${file ? '' : ' rel="noopener noreferrer"'}>${label}</a>`)
    return `\u0000${links.length - 1}\u0000`
  })
  out = emailLinks(out)
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>')
  // eslint-disable-next-line no-control-regex -- NUL marks the placeholder of a link already rendered
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => links[Number(i)])
}

/**
 * Replaces each Markdown link `[label](href)` with what `render` returns. A label has no `]`, an address no `)` and no
 * white space, and neither is empty. One pass over the text: a regular expression for this backtracks on a long run
 * of `[` without a link.
 */
export function markdownLinks(text, render) {
  let out = ''
  let done = 0
  let from = 0
  for (let open = text.indexOf('[', from); open !== -1; open = text.indexOf('[', from)) {
    const close = text.indexOf(']', open + 1)
    if (close === -1) break
    let end = close + 2
    while (end < text.length && text[end] !== ')' && !/\s/.test(text[end])) end++
    // Every [ before this ] meets the same ] and the same address, so the search goes on after it.
    from = close + 1
    if (close === open + 1 || text[close + 1] !== '(' || end === close + 2 || text[end] !== ')') continue
    out += text.slice(done, open) + render(text.slice(open + 1, close), text.slice(close + 2, end))
    done = end + 1
    from = done
  }
  return out + text.slice(done)
}

const LOCAL = /[A-Za-z0-9._%+-]/
const DOMAIN = /[A-Za-z0-9.-]/
const LOWER = /[a-z]/

/**
 * Links each email address: a name of letters, digits and `._%+-`, an `@`, and a domain that ends in a dot and two or
 * more lowercase letters (`help@example.org`, without the full stop of a sentence after it). One pass from each `@`.
 */
export function emailLinks(text) {
  let out = ''
  let done = 0
  let at = text.indexOf('@')
  while (at !== -1) {
    let start = at
    while (start > done && LOCAL.test(text[start - 1])) start--
    let run = at + 1
    while (run < text.length && DOMAIN.test(text[run])) run++
    const end = start < at ? domainEnd(text, at + 1, run) : -1
    if (end === -1) {
      at = text.indexOf('@', at + 1)
      continue
    }
    const mail = text.slice(start, end)
    out += `${text.slice(done, start)}<a href="mailto:${mail}">${mail}</a>`
    done = end
    at = text.indexOf('@', end)
  }
  return out + text.slice(done)
}

/** Where a domain from `from` to `to` ends: after the lowercase letters behind its last dot that has two or more. */
function domainEnd(text, from, to) {
  for (let dot = text.lastIndexOf('.', to - 1); dot > from; dot = text.lastIndexOf('.', dot - 1)) {
    let end = dot + 1
    while (end < to && LOWER.test(text[end])) end++
    if (end - dot > 2) return end
  }
  return -1
}

const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim())

/** The body of a document as HTML. */
export function render(markdown) {
  const html = []
  const lines = markdown.split('\n')
  for (let i = 0; i < lines.length;) {
    const line = lines[i]
    if (line.trim() === '') { i++; continue }
    const heading = /^(#{1,3}) (.*)$/.exec(line)
    if (heading) {
      html.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`)
      i++
    } else if (line.startsWith('- ')) {
      const items = []
      while (i < lines.length && lines[i].startsWith('- ')) items.push(`<li>${inline(lines[i++].slice(2))}</li>`)
      html.push(`<ul>${items.join('')}</ul>`)
    } else if (line.startsWith('|')) {
      const rows = []
      while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++])
      if (rows.length < 2 || !/^\|[\s|:-]+\|$/.test(rows[1].trim())) throw new Error('legal: a table needs a header row and a --- row')
      const head = cells(rows[0]).map((cell) => `<th>${inline(cell)}</th>`).join('')
      const body = rows.slice(2).map((row) => `<tr>${cells(row).map((cell) => `<td>${inline(cell)}</td>`).join('')}</tr>`).join('')
      html.push(`<div class="table"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`)
    } else {
      const text = []
      while (i < lines.length && lines[i].trim() !== '' && !/^(#|- |\|)/.test(lines[i])) text.push(lines[i++].trim())
      html.push(`<p>${inline(text.join(' '))}</p>`)
    }
  }
  return html.join('\n')
}

/** Reads one file under legal/. It throws, and so fails the build, on a file it cannot read. */
export function readLegal(slug, source) {
  const parts = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source.replaceAll('\r\n', '\n'))
  if (!parts) throw new Error(`legal/${slug}.md must start with a block of lines between --- marks`)
  const meta = new Map()
  for (const line of parts[1].split('\n')) {
    const colon = line.indexOf(':')
    if (colon < 1) continue
    const value = line.slice(colon + 1).trim()
    meta.set(line.slice(0, colon).trim(), value.length > 1 && value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value)
  }
  const field = (name) => {
    const value = meta.get(name)
    if (!value) throw new Error(`legal/${slug}.md misses the line "${name}:"`)
    return value
  }
  const status = field('status')
  if (status !== 'draft' && status !== 'published') throw new Error(`legal/${slug}.md: status is draft or published`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(field('date'))) throw new Error(`legal/${slug}.md: date is yyyy-mm-dd`)
  return { slug, title: field('title'), nav: field('nav'), order: Number(field('order')), version: field('version'),
    date: field('date'), status, html: render(parts[2]) }
}

/** Every document under `folder`, in the order they are listed. legal/README.md is about the folder, not a document. */
export function readAll(folder) {
  return readdirSync(folder).filter((name) => name.endsWith('.md') && name !== 'README.md')
    .map((name) => readLegal(name.slice(0, -3), readFileSync(join(folder, name), 'utf8')))
    .sort((a, b) => a.order - b.order)
}

const STYLE = `
:root { color-scheme: light dark; --ink: #1d1b22; --soft: #5c5866; --line: #e4e1ea; --page: #f8f7fa; --link: #4b3fb5; }
@media (prefers-color-scheme: dark) { :root { --ink: #ecebf0; --soft: #a9a5b3; --line: #34313c; --page: #16151a; --link: #b3aaff; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--page); color: var(--ink); font: 400 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 46rem; margin: 0 auto; padding: 24px 16px 64px; }
nav { display: flex; flex-wrap: wrap; gap: 6px 18px; margin-bottom: 24px; font-size: 14px; }
nav a[aria-current] { font-weight: 600; color: var(--ink); text-decoration: none; }
a { color: var(--link); }
h1 { font-size: 28px; line-height: 1.25; margin: 0 0 4px; }
h2 { font-size: 19px; margin: 32px 0 8px; }
.version, .draft { color: var(--soft); font-size: 14px; margin: 0 0 20px; }
.table { overflow-x: auto; margin: 12px 0; }
table { border-collapse: collapse; font-size: 14px; min-width: 32rem; }
th, td { text-align: left; vertical-align: top; padding: 8px 10px; border-bottom: 1px solid var(--line); }
footer { margin-top: 40px; color: var(--soft); font-size: 14px; }
`

/** The whole page of one document, with the list of all of them. */
export function page(app, document, documents) {
  const nav = [`<a href="../">Back to ${escape(app)}</a>`, ...documents.map((other) =>
    `<a href="${other.slug}"${other.slug === document.slug ? ' aria-current="page"' : ''}>${escape(other.nav)}</a>`)]
  const [first, ...rest] = document.html.split('\n')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escape(document.nav)} · ${escape(app)}</title>
${document.status === 'draft' ? '<meta name="robots" content="noindex" />\n' : ''}<style>${STYLE}</style>
</head>
<body>
<main>
<nav aria-label="Legal documents">${nav.join('')}</nav>
${first}
<p class="version">Version ${escape(document.version)} · ${longDate(document.date)}</p>
${document.status === 'draft' ? '<p class="draft"><strong>Draft.</strong> This text is being reviewed and is not in force yet.</p>\n' : ''}${rest.join('\n')}
<footer>Hypersona's own documents are at <a href="https://hypersona.org/legal/summary" rel="noopener noreferrer">hypersona.org/legal</a>.</footer>
</main>
</body>
</html>
`
}

/** A Vite plugin that writes legal/{name}.html for every document under legal/ into the build. */
export function legalPages(app, folder = 'legal') {
  return {
    name: 'legal-pages',
    generateBundle() {
      const documents = readAll(folder)
      for (const document of documents) {
        this.emitFile({ type: 'asset', fileName: `legal/${document.slug}.html`, source: page(app, document, documents) })
      }
    },
  }
}
