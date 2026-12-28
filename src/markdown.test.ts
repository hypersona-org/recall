import { describe, expect, it } from 'vitest'
import { linksIn, markdown, plainText, type Block, type Inline } from './markdown'

const line = (text: string) => (markdown(text)[0] as { of: Inline[] }).of

describe('the parts of a line', () => {
  it('marks bold, italic, code and names', () => {
    expect(line('**14 of 120** were *late*, see `npm test` @claude-code')).toEqual([
      { is: 'b', text: '14 of 120' }, ' were ', { is: 'i', text: 'late' }, ', see ', { is: 'code', text: 'npm test' }, ' ', { is: 'at', text: '@claude-code' }])
  })
  it('leaves other uses of the same signs alone', () => {
    for (const text of ['2 * 3 * 4', 'some_file_name', 'me@example.org', '**open', '`open', '[x] y', '< b > & c']) expect(line(text), text).toEqual([text])
  })
  it('makes an address a link, without the full stop after it', () => {
    expect(line('See https://example.org/a_b.')).toEqual(['See ', { is: 'a', text: 'https://example.org/a_b', href: 'https://example.org/a_b' }, '.'])
    expect(line('[the page](https://example.org/)')).toEqual([{ is: 'a', text: 'the page', href: 'https://example.org/' }])
  })
  it('opens only addresses that are safe', () => {
    for (const text of ['[x](javascript:alert`1`)', '[x](data:text/html,y)', '[x](http://example.org)', 'http://example.org/a']) {
      expect(line(text).every((it) => typeof it === 'string' || it.is !== 'a'), text).toBe(true)
    }
  })
  it('shows the real address when the name pretends to be one', () =>
    expect(line('[https://bank.example](https://other.example/)')).toEqual([{ is: 'a', text: 'https://other.example/', href: 'https://other.example/' }]))
  it('says where a name that reads as an address without https goes, also after a sign nobody sees', () => {
    const name = (text: string) => (line(text)[0] as { text: string }).text
    expect(name('[bank.example/login](https://other.example/)')).toBe('bank.example/login (other.example)')
    expect(name('[\u200Bhttps://bank.example](https://other.example/)')).toBe('https://other.example/')
    expect(name('[\u200Bbank.example](https://other.example/)')).toContain('(other.example)')
    expect(name('[other.example/a](https://other.example/a)')).toBe('other.example/a')
    expect(name('[the plan, v1.2 of it](https://other.example/)')).toBe('the plan, v1.2 of it')
  })
  it('makes an image a link, so nothing loads', () => expect(line('![shot](https://example.org/a.png)')).toEqual([{ is: 'a', text: 'shot', href: 'https://example.org/a.png' }]))
  it('keeps HTML as text', () => expect(line('<img src=x onerror=alert(1)>')).toEqual(['<img src=x onerror=alert(1)>']))
})

describe('the parts of a text', () => {
  const kinds = (text: string) => markdown(text).map((block) => block.is)

  it('reads headings, paragraphs, lists, code and quotes', () => {
    const text = '## Plan\r\nFirst\nsecond\n\n- one\n- [x] two\n  more\n\n3. three\n\n```js\nconst a = "**b**"\n```\n> said\n> - so\n---\nEnd'
    expect(kinds(text)).toEqual(['h', 'p', 'ul', 'ol', 'pre', 'quote', 'p'])
    const [, paragraph, list, numbered, code, quote] = markdown(text) as [Block, Block, Block, Block, Block, Block]
    expect(paragraph).toEqual({ is: 'p', of: ['First\nsecond'] })
    expect(list).toEqual({ is: 'ul', items: [['one'], ['☑ two\nmore']] })
    expect(numbered).toEqual({ is: 'ol', start: 3, items: [['three']] })
    expect(code).toEqual({ is: 'pre', text: 'const a = "**b**"' })
    expect(quote).toEqual({ is: 'quote', of: [{ is: 'p', of: ['said'] }, { is: 'ul', items: [['so']] }] })
  })
  it('keeps code that is never closed', () => expect(markdown('```\na')).toEqual([{ is: 'pre', text: 'a' }]))
  it('is empty without words', () => expect(markdown(' \n\n')).toEqual([]))
  it('stops at a few quotes inside each other', () => expect(JSON.stringify(markdown('>'.repeat(5000) + ' deep')).length).toBeLessThan(6000))
  it('reads a long text of only signs quickly', () => {
    const started = performance.now()
    for (const sign of ['*', '**', '_a', '`', '[', '](', '![a](', '@', 'https://', '> ', '- ', '*a ', '#', ' ']) markdown(sign.repeat(100_000 / sign.length))
    expect(performance.now() - started).toBeLessThan(3000)
  })
})

describe('linksIn and plainText', () => {
  it('finds every link with the name it was given, also in lists and quotes', () => {
    expect(linksIn('See [the plan](https://example.org/a).\n\n- https://example.org/b\n\n> [quoted](https://example.org/c)\n\n[bad](javascript:alert(1))\n\n```\nhttps://example.org/d\n```'))
      .toEqual([{ href: 'https://example.org/a', name: 'the plan' }, { href: 'https://example.org/b' }, { href: 'https://example.org/c', name: 'quoted' }])
  })
  it('gives the words on one line without the marks', () => {
    expect(plainText('# One\n**two** `three`\nfour\n\n```\nfive\n```')).toBe('One two three four five')
  })
})
