import assert from 'node:assert/strict'
import { test } from 'vitest'
import { emailLinks, inline, legalPages, markdownLinks, readAll, readLegal, render } from './legal.mjs'

const sample = (body, status = 'published') =>
  `---\ntitle: "Sample"\nnav: "Sample"\norder: 1\nversion: "1.0"\ndate: 2026-12-04\nstatus: ${status}\n---\n\n${body}\n`

test('the documents are the three files under legal/, published, with every open value settled', () => {
  const documents = readAll('legal')
  assert.deepEqual(documents.map((document) => document.slug), ['terms', 'privacy', 'providers'])
  for (const document of documents) {
    assert.equal(document.status, 'published')
    assert.ok(document.html.startsWith(`<h1>${document.title}</h1>`), document.slug)
    // A published text has no [square bracket] left, and no dash used as punctuation.
    assert.doesNotMatch(document.html, /\[|—/, document.slug)
  }
})

test('raw HTML in a file is shown as text, and links stay on their own terms', () => {
  const html = inline('<script>x</script> See the [notice](privacy.md), [a site](https://example.test/) or help@example.org. **Bold** and *this*.')
  assert.match(html, /&lt;script&gt;/)
  assert.match(html, /<a href="privacy">notice<\/a>/)
  assert.match(html, /<a href="https:\/\/example.test\/" rel="noopener noreferrer">a site<\/a>/)
  assert.match(html, /<a href="mailto:help@example.org">help@example.org<\/a>/)
  assert.match(html, /<strong>Bold<\/strong> and <em>this<\/em>/)
  assert.throws(() => inline('[x](javascript:alert(1))'))
})

test('headings, lists and tables', () => {
  const html = render('# T\n\nOne\ntwo.\n\n- a\n- b\n\n| A | B |\n| --- | --- |\n| 1 | 2 |')
  assert.equal(html, '<h1>T</h1>\n<p>One two.</p>\n<ul><li>a</li><li>b</li></ul>\n'
    + '<div class="table"><table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table></div>')
})

test('refuses a file it cannot read', () => {
  assert.throws(() => readLegal('sample', '# No block'), /between --- marks/)
  assert.throws(() => readLegal('sample', sample('x').replace('version: "1.0"\n', '')), /misses the line "version:"/)
  assert.throws(() => readLegal('sample', sample('x', 'final')), /draft or published/)
})

test('the build writes one page per document, with no script and nothing from another site', () => {
  const emitted = []
  legalPages('Sample').generateBundle.call({ emitFile: (file) => emitted.push(file) })
  assert.deepEqual(emitted.map((file) => file.fileName), ['legal/terms.html', 'legal/privacy.html', 'legal/providers.html'])
  const versions = {
    'legal/terms.html': 'Version 1.0 · 4 December 2026',
    'legal/privacy.html': 'Version 1.2 · 5 January 2027',
    'legal/providers.html': 'Version 1.1 · 5 January 2027',
  }
  for (const file of emitted) {
    assert.doesNotMatch(file.source, /<script|<link|src="http/)
    assert.ok(file.source.includes(versions[file.fileName]), file.fileName)
    assert.doesNotMatch(file.source, /Draft\./)
  }
})

test('finds Markdown links in one pass, as the earlier pattern did', () => {
  const show = (label, href) => `<${label}|${href}>`
  assert.equal(markdownLinks('See [the notice](privacy.md) and [a](b).', show), 'See <the notice|privacy.md> and <a|b>.')
  assert.equal(markdownLinks('[a [b](c)', show), '<a [b|c>')
  assert.equal(markdownLinks('[](x) [a]() [a] (b) [a](b c) [a](b', show), '[](x) [a]() [a] (b) [a](b c) [a](b')
  assert.equal(markdownLinks('[[[[[[[[ no link', show), '[[[[[[[[ no link')
})

test('links email addresses up to the last dot with two lowercase letters after it', () => {
  const mail = (address) => `<a href="mailto:${address}">${address}</a>`
  assert.equal(emailLinks('Write to help@example.org.'), `Write to ${mail('help@example.org')}.`)
  assert.equal(emailLinks('a.b+c@mail.example.be, x@y.Zz'), `${mail('a.b+c@mail.example.be')}, x@y.Zz`)
  assert.equal(emailLinks('@example.org a@b.c a@b.coM'), `@example.org a@b.c ${mail('a@b.co')}M`)
  assert.equal(emailLinks('a@b@c.de'), `a@${mail('b@c.de')}`)
})
