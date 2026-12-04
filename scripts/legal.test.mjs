import assert from 'node:assert/strict'
import { test } from 'vitest'
import { inline, legalPages, readAll, readLegal, render } from './legal.mjs'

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
  for (const file of emitted) {
    assert.doesNotMatch(file.source, /<script|<link|src="http/)
    assert.match(file.source, /Version 1\.0 · 4 December 2026/)
    assert.doesNotMatch(file.source, /Draft\./)
  }
})
