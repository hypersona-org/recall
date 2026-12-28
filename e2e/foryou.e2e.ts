import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

const address = (path: string) => `https://pod.example/${path}`
const LATE = `/?board=asking#/you/${encodeURIComponent(address('Ask/3'))}`
const question = (page: Page) => page.getByRole('region', { name: 'Question', exact: true })
const title = (page: Page) => question(page).locator('.question h1')
const note = (page: Page) => page.getByRole('textbox', { name: 'Your note or answer' })
const press = (page: Page, option: string) => question(page).getByRole('button', { name: option }).click()
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' })
/** The answers written to Hypersona since the page opened. */
const written = (page: Page) => page.evaluate(() => (window as unknown as { board: { Answer: { rows: { toArray: { data: { ask: string, text: string } }[] } } } }).board.Answer.rows.toArray.slice(1).map(({ data }) => [data.ask, data.text]))
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

test.describe('For you', () => {
  test('lists what holds up other work first, and opens a question on a page of its own', async ({ page }) => {
    await page.goto('/?board=asking#/today')
    await page.getByRole('link', { name: /^For you/ }).filter({ visible: true }).tap()
    const list = page.getByRole('region', { name: 'Questions' })
    await expect(list.getByRole('heading', { level: 3 })).toHaveText(['Other work waits for these', 'The rest'])
    await expect(list.locator('.item .what')).toHaveText(['Late invoices: may the reminder go out after seven days?', 'May the shop name two example customers?', 'Have you called the accountant?', 'Studio move: which floor plan do you want?'])
    await expect(list.locator('.item').first()).toContainText('Invoices app · 1 task waits')
    await fits(page)
    await list.locator('.item').first().tap()
    await expect(list).toBeHidden()
    await expect(title(page)).toHaveText('Late invoices: may the reminder go out after seven days?')
    await expect(page.getByText('Question 1 of 4')).toBeVisible()
    await fits(page)
    await page.getByRole('link', { name: 'Next question' }).tap()
    await expect(title(page)).toHaveText('May the shop name two example customers?')
    await page.getByRole('link', { name: 'All questions' }).tap()
    await expect(list).toBeVisible()
  })

  test('names its links, opens a task of the board here, and leaves out an address it may not open', async ({ page }) => {
    await page.goto(LATE)
    const links = question(page).locator('.links').first()
    await expect(links.getByRole('link')).toHaveText([/^Words of the mail\s*claude\.ai$/, /^Reminder mail\s*Figma$/, /^ABC-12 Send a reminder\s*Linear$/, /^Pull request 48\s*GitHub · invoices$/])
    for (const link of await links.getByRole('link').all()) await expect(link).toHaveAttribute('rel', /noopener/)
    expect(await page.locator('a').evaluateAll((all) => all.filter((a) => (a as HTMLAnchorElement).protocol === 'javascript:').length)).toBe(0)
    await expect(page.getByText('alert(1)')).toHaveCount(0)
    await links.getByRole('button', { name: /Rounding is off by a cent/ }).tap()
    await expect(page.getByRole('dialog', { name: 'Rounding is off by a cent on some invoices' })).toBeVisible()
  })

  test('shows the text as Markdown, and HTML as text', async ({ page }) => {
    await page.goto('/?board=asking#/you')
    const key = await page.evaluate(() => (window as unknown as { board: { Ask: { insert(data: object): { key: string } } } }).board.Ask
      .insert({ question: '<img src=x onerror=alert(1)> may stay? It is **one** picture.', from: 'codex', dateCreated: new Date().toISOString() }).key)
    await page.goto(`/?board=asking#/you/${encodeURIComponent(key)}`)
    await expect(title(page)).toHaveText('<img src=x onerror=alert(1)> may stay?')
    await expect(question(page).locator('.body b')).toHaveText('one')
    await expect(question(page).locator('img')).toHaveCount(0)
  })

  test('tells what came before on its task, and which app wrote what is signed as the person', async ({ page }) => {
    await page.goto(LATE)
    const before = question(page).locator('ol li')
    await expect(before.filter({ hasText: 'Send it to every customer today.' })).toContainText('Signed as you, but written by Claude')
    await expect(before.filter({ hasText: 'Yes, and no exclamation marks.' }).locator('b')).toHaveText('You')
    await expect(before.filter({ hasText: 'Is a shorter first line better?' }).locator('b')).toHaveText('claude-code')
  })

  test('writes an answer only after the time to take it back, and opens the next question at once', async ({ page }) => {
    await page.clock.install()
    await page.goto(LATE)
    await note(page).fill('and at nine')
    await press(page, 'Seven days is good')
    await expect(title(page)).toHaveText('May the shop name two example customers?')
    await expect(page.getByRole('status').filter({ hasText: 'claude-code gets “Seven days is good: and at nine”' })).toBeVisible()
    await expect(page.getByText('Question 1 of 3')).toBeVisible()
    // The bar never covers the answer box, on a phone too.
    const [bar, box] = [(await page.locator('.toast').boundingBox())!, (await question(page).locator('form').boundingBox())!]
    expect(bar.y + bar.height).toBeLessThanOrEqual(box.y)
    await page.clock.fastForward(7000)
    expect(await written(page)).toEqual([])
    await page.clock.fastForward(1100)
    await expect(undo(page)).toHaveCount(0)
    expect(await written(page)).toEqual([[address('Ask/3'), 'Seven days is good: and at nine']])
  })

  test('takes an answer back, with the note', async ({ page }) => {
    await page.clock.install()
    await page.goto(LATE)
    await note(page).fill('only on weekdays')
    await press(page, 'Make it fourteen')
    await undo(page).tap()
    await expect(title(page)).toHaveText('Late invoices: may the reminder go out after seven days?')
    await expect(note(page)).toHaveValue('only on weekdays')
    await page.clock.fastForward(20_000)
    expect(await written(page)).toEqual([])
    await question(page).getByRole('button', { name: 'Send only my words' }).tap()
    await page.clock.fastForward(8100)
    await expect.poll(() => written(page)).toEqual([[address('Ask/3'), 'only on weekdays']])
  })

  test('writes an answer at once when the page is left', async ({ page }) => {
    await page.goto(LATE)
    await press(page, 'Not now')
    expect(await written(page)).toEqual([])
    await page.evaluate(() => dispatchEvent(new Event('pagehide')))
    expect(await written(page)).toEqual([[address('Ask/3'), 'Not now']])
    await expect(undo(page)).toHaveCount(0)
  })

  test('says so when nothing waits, with what was answered today', async ({ page }) => {
    await page.goto('/?board=asking#/you')
    for (let left = 4; left > 0; left--) {
      await page.getByRole('region', { name: 'Questions' }).locator('.item').first().tap()
      await question(page).locator('.option').first().click()
      await page.evaluate(() => { dispatchEvent(new Event('pagehide')); location.hash = '#/you' })
    }
    await expect(page.getByRole('heading', { name: 'Nothing waits for you' })).toBeVisible()
    await expect(page.locator('.item')).toHaveCount(4)
    await expect(page.getByRole('link', { name: 'For you', exact: true }).filter({ visible: true })).toBeVisible()
    await fits(page)
  })

  test('answers from Today and from the open task too', async ({ page }) => {
    await page.clock.install()
    await page.goto('/?board=asking#/today')
    const card = page.locator('.ask').filter({ hasText: 'Late invoices' })
    await expect(card.getByRole('link', { name: 'Read more, 5 links' })).toBeVisible()
    await card.getByRole('button', { name: 'Not now' }).tap()
    await expect(card).toHaveCount(0)
    await undo(page).tap()
    await page.goto('/?board=asking#/tasks')
    await page.locator('.line .name', { hasText: 'Send a reminder' }).tap()
    const sheet = page.getByRole('dialog', { name: 'Send a reminder when an invoice is a week late' })
    await sheet.getByRole('button', { name: 'Seven days is good' }).tap()
    await expect(sheet.locator('.question')).toHaveCount(0)
    await page.clock.fastForward(8100)
    await expect.poll(() => written(page)).toEqual([[address('Ask/3'), 'Seven days is good']])
  })

  test.describe('on a desktop', () => {
    test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

    test('answers with the number keys, and Z takes it back', async ({ page }) => {
      await page.clock.install()
      await page.goto(LATE)
      await expect(title(page)).toBeVisible()
      // A key right after a question opened belongs to the one before.
      await page.keyboard.press('1')
      await expect(undo(page)).toHaveCount(0)
      await page.clock.fastForward(600)
      await page.keyboard.press('2')
      await page.keyboard.press('2')
      await expect(title(page)).toHaveText('May the shop name two example customers?')
      await expect(page.getByText('claude-code gets “Make it fourteen”')).toBeVisible()
      await page.keyboard.press('z')
      await expect(title(page)).toHaveText('Late invoices: may the reminder go out after seven days?')
      await page.clock.fastForward(600)
      await note(page).fill('')
      await note(page).press('3')
      await expect(note(page)).toHaveValue('3')
      await page.clock.fastForward(20_000)
      expect(await written(page)).toEqual([])
    })

    for (const width of [770, 820, 1024, 1180, 1440, 1920]) {
      test(`shows the list, the question and its task inside a window of ${width} pixels`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(LATE)
        await expect(page.getByRole('region', { name: 'Questions' })).toBeVisible()
        await expect(title(page)).toBeVisible()
        await expect(page.getByText('Invoices app').filter({ visible: true }).last()).toBeVisible()
        await fits(page)
        // The bar at the top keeps every name on one line, and the New button inside it.
        const bar = (await page.locator('.bar').boundingBox())!
        for (const link of await page.locator('.bar .nav a').all()) expect((await link.boundingBox())!.height).toBeLessThan(34)
        const add = (await page.locator('.bar').getByRole('button', { name: /New/ }).first().boundingBox())!
        expect(add.x + add.width).toBeLessThanOrEqual(bar.x + bar.width - 8)
        await expect(note(page)).toBeInViewport()
      })
    }
  })
})
