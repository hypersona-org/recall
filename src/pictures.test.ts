import { expect, test } from 'vitest'
import { aboutIn, grouped, inGroups, inOrder, isDrawn, pictureOf, type Picture } from './pictures'

const THING = 'https://app.hypersona.org/p/sam/r/1'
const META = 'https://app.hypersona.org/p/sam/m/1'
const FRAME = 'https://www.figma.com/design/KEY123/Reminder-mail?node-id=1-3'
const named = (...names: string[]): Picture[] => names.map((name, i) => ({ iri: `${THING}${i}`, name, ratio: 1 }))

test('draws only the kinds of picture that hold nothing a browser runs', () => {
  expect(['image/png', 'IMAGE/JPEG; q=1', 'image/webp', 'image/gif'].every(isDrawn)).toBe(true)
  expect(['image/svg+xml', 'text/html', '', undefined].some(isDrawn)).toBe(false)
})

test('reads what the metadata says about the picture, and nothing it says about something else', () => {
  const metadata = `@prefix dcterms: <http://purl.org/dc/terms/> .
    <${THING}> dcterms:title "With the amount" ; dcterms:description " A mail with a button. " ; dcterms:source <${FRAME}> .
    <> dcterms:title "Its metadata" .`
  expect(aboutIn(metadata, META, THING)).toEqual({ title: 'With the amount', description: 'A mail with a button.', source: FRAME })
  expect(aboutIn('', META, THING)).toEqual({})
  expect(aboutIn('{"@id": "', META, THING)).toEqual({})
})

test('takes its name from its title, then from the text, and links only to an address the screens may open', () => {
  const drawn = { url: 'blob:1', ratio: 1.6 }
  expect(pictureOf(THING, { title: 'With the amount', source: FRAME }, 'the second', drawn)).toMatchObject({ name: 'With the amount', url: 'blob:1', source: { href: FRAME, figma: true, open: 'Open in Figma' } })
  expect(pictureOf(THING, { source: 'https://www.example.org/page' }, 'the second', undefined)).toMatchObject({ name: 'The second', source: { figma: false, open: 'Open on example.org' } })
  expect(pictureOf(THING, { source: 'javascript:alert(1)' }, undefined, { lost: 'broken' })).toMatchObject({ name: 'Picture', source: undefined, lost: 'broken' })
})

test('stands in the order the text names them, and then by name', () => {
  const [a, b, c, d] = named('Late 10', 'Late 2', 'The short one', 'With the amount')
  const text = `First [this](${d!.iri}) and then ${c!.iri}.`
  expect(inOrder([a!, b!, c!, d!], text).map((p) => p.name)).toEqual(['With the amount', 'The short one', 'Late 2', 'Late 10'])
})

test('keeps the pictures of one thing together, and counts them as they stand', () => {
  const all = named('Late · Laptop', 'Paid', 'Late · Phone', 'Sent · Phone')
  expect(grouped(all).map((g) => [g.name, g.pictures.map((p) => [p.name, p.index])])).toEqual([
    ['Late', [['Late · Laptop', 0], ['Late · Phone', 1]]], ['Paid', [['Paid', 2]]], ['Sent · Phone', [['Sent · Phone', 3]]],
  ])
  expect(inGroups(all).map((p) => p.name)).toEqual(['Late · Laptop', 'Late · Phone', 'Paid', 'Sent · Phone'])
})
