import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

const address = (path: string) => encodeURIComponent(`https://pod.example/${path}`)
const ask = (n: number, board = 'pictures') => `/?board=${board}#/you/${address(`Ask/${n}`)}`
const question = (page: Page) => page.getByRole('region', { name: 'Question', exact: true })
const pictures = (page: Page) => page.getByRole('group', { name: 'Pictures' })
const large = (page: Page, name: string) => page.getByRole('button', { name: `${name}, open large` })
const viewer = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true })
const names = (page: Page) => pictures(page).locator('figcaption .name')
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
const answers = (page: Page) => page.evaluate(() => (window as unknown as { board: { Answer: { rows: { toArray: { data: { text: string } }[] } } } }).board.Answer.rows.toArray.map(({ data }) => data.text))

test('shows pictures in the order the question names them, with the page each was made on', async ({ page }) => {
  await page.goto(ask(1))
  await expect(names(page)).toHaveText(['The short one', 'With the amount', 'The mail on a phone'])
  await expect(pictures(page).getByRole('img', { name: 'A mail that shows the amount to pay and a button to pay it.' })).toBeVisible()
  const figma = pictures(page).getByRole('link')
  await expect(figma).toHaveCount(2)
  await expect(figma.first()).toHaveAttribute('href', 'https://www.figma.com/design/KEY123/Reminder-mail?node-id=1-3')
  await expect(figma.first()).toHaveAttribute('rel', /noopener/)
  // The frame is not a link of its own too, and neither is a picture.
  await expect(question(page).locator('.links .link-rows > *')).toHaveText([/ABC-12 Send a reminder/])
  await fits(page)
})

test('opens a picture large with the place to answer, and turns to the next one with a swipe', async ({ page }) => {
  await page.goto(ask(1))
  await large(page, 'The short one').tap()
  const open = viewer(page, 'The short one')
  await expect(open.getByText('1 of 3')).toBeVisible()
  await expect(open.getByRole('button', { name: 'Close' })).toBeFocused()
  await fits(page)
  const swipe = (from: number, to: number) => page.locator('.stage').evaluate((stage, [a, b]) => {
    const at = (x: number) => new Touch({ identifier: 1, target: stage, clientX: x, clientY: 300 })
    stage.dispatchEvent(new TouchEvent('touchstart', { touches: [at(a!)], changedTouches: [at(a!)], bubbles: true }))
    stage.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [at(b!)], bubbles: true }))
  }, [from, to])
  await swipe(300, 100)
  await expect(viewer(page, 'With the amount')).toBeVisible()
  await swipe(100, 300)
  await expect(viewer(page, 'The short one')).toBeVisible()
  await swipe(200, 220)
  await expect(viewer(page, 'The short one')).toBeVisible()
  await page.getByRole('button', { name: 'With the amount', exact: true }).first().tap()
  await expect(viewer(page, 'With the amount').getByRole('link', { name: 'Open in Figma' })).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).tap()
  await expect(page.locator('.viewer')).toHaveCount(0)
})

test('answers beside the picture, keeps the note, and goes on with the next question', async ({ page }) => {
  await page.goto(ask(1))
  await question(page).getByRole('textbox').fill('at nine')
  await large(page, 'With the amount').tap()
  const open = viewer(page, 'With the amount')
  await expect(open.getByRole('textbox')).toHaveValue('at nine')
  await open.getByRole('button', { name: 'With the amount' }).last().tap()
  await expect(page.locator('.viewer')).toHaveCount(0)
  await expect(question(page).locator('.question h1')).not.toHaveText('Which reminder shall we send?')
  await expect.poll(() => answers(page), { timeout: 12_000 }).toEqual(['With the amount: at nine'])
  // Nothing keeps the page out of reach.
  expect(await page.evaluate(() => document.getElementById('app')!.inert)).toBe(false)
})

test('opens the picture a link in the text names, not its address', async ({ page }) => {
  await page.goto(ask(1))
  await expect(names(page)).toHaveCount(3)
  await question(page).locator('.body').getByRole('link', { name: 'the second' }).tap()
  await expect(viewer(page, 'With the amount')).toBeVisible()
  expect(page.context().pages()).toHaveLength(1)
})

test('shows the first of many large and the others small, two of one thing together', async ({ page }) => {
  await page.goto(ask(2))
  await expect(names(page)).toHaveText(['Late · Laptop', 'Late · Phone'])
  await expect(page.locator('.small-ones .group .name')).toHaveText(['Paid', 'Very late'])
  await large(page, 'Very late · Phone').tap()
  await expect(viewer(page, 'Very late · Phone').getByText('6 of 6')).toBeVisible()
  await fits(page)
})

test('says so when a file is no picture, and keeps its name and description', async ({ page }) => {
  await page.goto(ask(3))
  const lost = pictures(page).locator('.lost')
  await expect(lost).toContainText('A page that calls itself a picture')
  await expect(lost).toContainText('Somebody saved a web page as a picture.')
  await expect(lost).toContainText('The file is not a picture.')
  await expect(question(page).locator('.link-rows')).toContainText('Not found, or not open to Recall')
})

test('loads a picture again when the connection was gone', async ({ page }) => {
  await page.addInitScript(() => { window.unreachable = 'files' })
  await page.goto(ask(1))
  await expect(pictures(page).getByText('This picture can’t be loaded right now.').first()).toBeVisible()
  await page.evaluate(() => { window.unreachable = false })
  await pictures(page).getByRole('button', { name: 'Try again' }).first().tap()
  await expect(pictures(page).getByRole('img')).toHaveCount(3)
})

test('knows what is attached once the connection is back, also when it was opened without one', async ({ page }) => {
  await page.addInitScript(() => { window.unreachable = true })
  await page.goto(ask(1))
  const note = question(page).getByText('What came with this question can’t be loaded right now')
  await expect(note).toBeVisible()
  await expect(question(page).locator('.links .link-rows > *')).toHaveCount(2)
  await fits(page)
  await question(page).getByRole('button', { name: 'Try again' }).tap()
  await expect(note).toBeVisible()
  await page.evaluate(() => { window.unreachable = false; dispatchEvent(new Event('online')) })
  await expect(names(page)).toHaveText(['The short one', 'With the amount', 'The mail on a phone'])
  await expect(note).toHaveCount(0)
})

test('shows an attached task and memory it has on the device without a connection', async ({ page }) => {
  await page.addInitScript(() => { window.unreachable = true })
  await page.goto(ask(1))
  await expect(question(page).getByText('can’t be loaded right now')).toBeVisible()
  await page.evaluate(() => {
    const own = (name: string) => `https://app.hypersona.org/p/sam/r/${name}`
    const { Ask, Task, Memory } = (window as unknown as { board: Record<string, { insert(data: object): { key: string }, stored(key: string, now: string): void, update(key: string, data: object): void }> }).board
    Task!.stored('https://pod.example/Task/2', own('task'))
    Memory!.stored(Memory!.insert({ body: 'Mails go out at nine', metadata: {} }).key, own('memory'))
    Ask!.update('https://pod.example/Ask/1', { attachments: [own('task'), own('memory')] })
  })
  await expect(question(page).locator('.links .where')).toHaveText([/^HYP-/, 'Memory', 'GitHub · invoices'])
  await expect(question(page).getByText('can’t be loaded right now')).toHaveCount(0)
})

test('gives the place to answer back when the pictures go away while one is open', async ({ page }) => {
  await page.goto(ask(1))
  await large(page, 'The short one').tap()
  await viewer(page, 'The short one').getByRole('textbox').fill('at nine')
  const detach = (kind: 'Ask' | 'Task', n: number) => page.evaluate(([kind, key]) => {
    (window as unknown as { board: Record<string, { update(key: string, data: object): void }> }).board[kind!]!.update(key!, { attachments: [] })
  }, [kind, `https://pod.example/${kind}/${n}`])
  await detach('Ask', 1)
  await expect(page.locator('.viewer')).toHaveCount(0)
  await expect(question(page).getByRole('textbox')).toHaveValue('at nine')
  await page.goto(`/?board=pictures#/review/${address('Task/4')}`)
  await large(page, 'After').tap()
  await detach('Task', 4)
  await expect(page.locator('.viewer')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible()
})

test('says where a page elsewhere leads by the end of its name', async ({ page }) => {
  await page.goto(ask(4))
  const link = pictures(page).getByRole('link', { name: 'Open on figma.com.a-long-name.evil.example' })
  const whole = () => page.locator('a.page bdi').last().evaluate((name) => {
    const [cut, all] = [name.parentElement!.getBoundingClientRect(), name.getBoundingClientRect()]
    return all.right <= cut.right + 1 && cut.width > 60
  })
  for (const width of [320, 412, 800, 1440]) {
    await page.setViewportSize({ width, height: 860 })
    await expect(link).toBeVisible()
    expect(await whole(), `on the page at ${width}`).toBe(true)
    expect((await link.locator('svg').boundingBox())!.width).toBe(16)
    await large(page, 'A page elsewhere').tap()
    expect(await whole(), `opened at ${width}`).toBe(true)
    await fits(page)
    await page.keyboard.press('Escape')
  }
})

test('gives an opened picture the height of a phone held sideways, with the answer beside it', async ({ page }) => {
  for (const [width, height] of [[844, 390], [740, 360], [667, 375], [568, 320]] as const) {
    await page.setViewportSize({ width, height })
    await page.goto(ask(1))
    const small = (await large(page, 'With the amount').boundingBox())!
    await large(page, 'With the amount').tap()
    const open = viewer(page, 'With the amount')
    const shown = (await open.locator('.stage img').boundingBox())!
    expect(shown.width, `at ${width}`).toBeGreaterThan(small.width)
    expect(shown.height, `at ${width}`).toBeGreaterThan(0.65 * height)
    expect(shown.y + shown.height).toBeLessThanOrEqual(height)
    await expect(open.getByRole('textbox')).toBeVisible()
    await open.getByRole('button', { name: 'Next picture' }).tap()
    await expect(viewer(page, 'The mail on a phone')).toBeVisible()
    await fits(page)
    await page.keyboard.press('Escape')
  }
})

test('offers to let Recall see pictures, and comes back to the same question', async ({ page }) => {
  await page.goto(ask(1, 'closed'))
  await expect(question(page).getByText('There may be pictures with this question')).toBeVisible()
  await expect(question(page).getByText('Recall can’t open 3 of the things attached.')).toBeVisible()
  await expect(question(page).locator('.links .link-rows > *')).toHaveCount(2)
  await fits(page)
  await question(page).getByRole('textbox').fill('at nine')
  await question(page).getByRole('button', { name: 'Let Recall see pictures' }).tap()
  // Hypersona's page is left out here: the stand-in comes straight back with an answer.
  await page.waitForURL(/state=x/)
  await expect(question(page).getByText('There may be pictures with this question')).toBeVisible()
  await expect(question(page).getByRole('textbox')).toHaveValue('at nine')
  expect(await page.evaluate(() => sessionStorage.getItem('recall back'))).toBeNull()
})

test('a task shows what is attached to it, with its pictures', async ({ page }) => {
  await page.goto('/?board=pictures#/tasks')
  await page.getByRole('button', { name: /Checkout button hides/ }).first().tap()
  await page.getByRole('button', { name: 'Attachments 2' }).tap()
  await expect(names(page)).toHaveText(['With the amount'])
  await expect(page.locator('.sheet .link-rows > *')).toHaveCount(1)
  await large(page, 'With the amount').tap()
  await expect(viewer(page, 'With the amount').getByRole('textbox')).toHaveCount(0)
  await page.keyboard.press('Escape')
  // Only the picture closes, not the task under it.
  await expect(page.locator('.viewer')).toHaveCount(0)
  await expect(page.locator('.sheet')).toBeVisible()
})

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

  test('turns with the arrow keys, answers with the numbers and leaves the page behind alone', async ({ page }) => {
    await page.goto(ask(1))
    await large(page, 'The short one').click()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect(viewer(page, 'The mail on a phone')).toBeVisible()
    await expect(viewer(page, 'The mail on a phone').getByRole('button', { name: 'Next picture' })).toHaveCount(0)
    await page.keyboard.press('ArrowLeft')
    await page.getByRole('button', { name: 'Full size' }).click()
    expect(await page.locator('.stage img').evaluate((img) => (img as HTMLElement).offsetWidth)).toBe(1440)
    await page.keyboard.press('n')
    await page.keyboard.press('/')
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(large(page, 'The short one')).toBeFocused()
    await large(page, 'With the amount').click()
    await page.waitForTimeout(600)
    await page.keyboard.press('2')
    await expect(page.getByRole('status').filter({ hasText: 'claude-code gets “With the amount”' })).toBeVisible()
  })

  test('shows before and after of a result side by side, and approves beside them', async ({ page }) => {
    await page.goto(`/?board=pictures#/review/${address('Task/4')}`)
    await expect(names(page)).toHaveText(['Before', 'After'])
    const [before, after] = [(await large(page, 'Before').boundingBox())!, (await large(page, 'After').boundingBox())!]
    expect(before.y).toBe(after.y)
    expect(Math.round(before.height)).toBe(Math.round(after.height))
    await expect(pictures(page).getByRole('link', { name: 'After, Open on example.org' })).toBeVisible()
    await large(page, 'After').click()
    await viewer(page, 'After').getByRole('button', { name: 'Approve' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Rounding is off by a cent' })).toBeVisible()
  })
})
