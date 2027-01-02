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
/** What stands under the three dots. */
const more = async (page: Page, name: string) => { await question(page).getByRole('button', { name: 'More' }).click(); await page.getByRole('menuitem', { name }).click() }
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' })
/** The answers written to Hypersona since the page opened. */
const written = (page: Page) => page.evaluate(() => (window as unknown as { board: { Answer: { rows: { toArray: { data: { ask: string, text: string } }[] } } } }).board.Answer.rows.toArray.slice(1).map(({ data }) => [data.ask, data.text]))
/** Hides the page, as another tab or app does. */
const hide = (page: Page) => page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
/** The bar at the bottom of a phone. */
const tabBar = (page: Page) => page.getByRole('navigation', { name: 'Recall' }).filter({ hasText: 'More' })
/** A phone makes innerWidth as wide as the page, so compare with the window the test asked for. */
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)

test.describe('For you', () => {
  test('lists what most work waits for first, and opens a question on a page of its own', async ({ page }) => {
    await page.goto('/?board=asking#/today')
    await page.getByRole('link', { name: /^For you/ }).filter({ visible: true }).tap()
    const list = page.getByRole('region', { name: 'Questions' })
    // No question names a day, so there is nothing to group.
    await expect(list.getByRole('heading', { level: 3 })).toHaveCount(0)
    await expect(list.locator('.item .what')).toHaveText(['Late invoices: may the reminder go out after seven days?', 'Have you called the accountant?', 'Studio move: which floor plan do you want?', 'May the shop name two example customers?'])
    await expect(list.locator('.item').first()).toContainText('claude-code · 2 tasks wait')
    await fits(page)
    await list.locator('.item').first().tap()
    await expect(list).toBeHidden()
    await expect(title(page)).toHaveText('Late invoices: may the reminder go out after seven days?')
    await expect(page.getByText('1 of 4').filter({ visible: true })).toBeVisible()
    await fits(page)
    await more(page, 'Next question')
    await expect(title(page)).toHaveText('Have you called the accountant?')
    await page.getByRole('link', { name: 'All questions' }).tap()
    await expect(list).toBeVisible()
  })

  test('says nothing waits or not only once the answers were read, and reads them first', async ({ page }) => {
    await page.goto('/?board=half#/you')
    const list = page.getByRole('region', { name: 'Questions' })
    // Another kind has its rows on the screen already.
    await expect(page.getByRole('link', { name: 'Reviews 2' })).toBeVisible()
    await expect(list.locator('.item')).toHaveCount(0)
    expect(await page.evaluate(() => Object.keys((window as unknown as { board: object }).board).slice(0, 3))).toEqual(['Answer', 'Task', 'Ask'])
    await page.evaluate(() => (window as unknown as { board: { Answer: { arrive(): void } } }).board.Answer.arrive())
    await expect(list.locator('.item .what')).toHaveCount(4)
    await expect(list).not.toContainText('Is a shorter first line better?')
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
    await expect(title(page)).toHaveText('Have you called the accountant?')
    await expect(page.getByRole('status').filter({ hasText: 'claude-code gets “Seven days is good: and at nine”' })).toBeVisible()
    await expect(page.getByText('1 of 3').filter({ visible: true })).toBeVisible()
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

  test('writes an answer when the person goes to another tab or app', async ({ page }) => {
    await page.goto(LATE)
    await press(page, 'Not now')
    expect(await written(page)).toEqual([])
    await hide(page)
    await expect.poll(() => written(page), { timeout: 3000 }).toEqual([[address('Ask/3'), 'Not now']])
    await expect(undo(page)).toHaveCount(0)
  })

  test('says so when nothing waits, with what was answered today', async ({ page }) => {
    await page.goto('/?board=asking#/you')
    for (let left = 4; left > 0; left--) {
      await page.getByRole('region', { name: 'Questions' }).locator('.item').first().tap()
      await question(page).locator('.option').first().click()
      await hide(page)
      await expect(undo(page)).toHaveCount(0)
      await page.evaluate(() => { location.hash = '#/you' })
    }
    // Two results still wait under the other tab.
    await expect(page.getByRole('heading', { name: 'No questions wait for you' })).toBeVisible()
    await expect(page.locator('.item')).toHaveCount(4)
    await page.getByRole('link', { name: 'See 2 results' }).tap()
    await expect(page.getByRole('region', { name: 'Reviews' }).locator('.item')).toHaveCount(2)
    await expect(page.getByRole('link', { name: /^For you\s*2$/ }).filter({ visible: true })).toBeVisible()
    await fits(page)
  })

  test('opens a question from Today, and answers it from the board and from the open task', async ({ page }) => {
    await page.clock.install()
    await page.goto('/?board=asking#/today')
    await page.getByRole('region', { name: 'Waiting on you' }).getByRole('link', { name: /^Late invoices/ }).tap()
    await expect(title(page)).toHaveText('Late invoices: may the reminder go out after seven days?')
    await page.goto('/?board=asking#/board')
    await page.getByRole('group', { name: 'Invoices app, by status' }).getByRole('button', { name: /Working$/ }).tap()
    await page.locator('.tcard', { hasText: 'Send a reminder' }).tap()
    const sheet = page.getByRole('dialog', { name: 'Send a reminder when an invoice is a week late' })
    await sheet.getByRole('group', { name: 'Waits for you' }).getByRole('button', { name: 'Answer' }).first().tap()
    await expect(sheet.getByRole('heading', { name: 'What came before' })).toBeVisible()
    await sheet.getByRole('button', { name: 'Not now' }).tap()
    // The task takes its place, and after Undo the question is one press away.
    await expect(question(page)).toHaveCount(0)
    await expect(sheet.getByRole('region', { name: 'Description' })).toBeVisible()
    await undo(page).tap()
    await sheet.getByRole('group', { name: 'Waits for you' }).getByRole('button', { name: /^Answer: Late invoices/ }).tap()
    await sheet.getByRole('button', { name: /HYP-214/ }).tap()
    await expect(sheet.getByRole('textbox', { name: 'Comment' })).toBeVisible()
    await sheet.getByRole('button', { name: /^Answer: Late invoices/ }).tap()
    await sheet.getByRole('button', { name: 'Seven days is good' }).tap()
    await expect(question(page)).toHaveCount(0)
    await page.clock.fastForward(8100)
    await expect.poll(() => written(page)).toEqual([[address('Ask/3'), 'Seven days is good']])
  })

  test.describe('on a device that keeps the answers a moment later', () => {
    const KEPT = LATE.replace('asking', 'kept')

    test('writes an answer that was held when the page was loaded again, once', async ({ page }) => {
      await page.goto(KEPT)
      await note(page).fill('and at nine')
      await press(page, 'Seven days is good')
      await expect(undo(page)).toBeVisible()
      await page.reload()
      const wanted = [[address('Ask/3'), 'Seven days is good: and at nine']]
      await expect(page.getByText('1 of 3').filter({ visible: true })).toBeVisible()
      await expect.poll(() => written(page)).toEqual(wanted)
      await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('recall.held')))).toEqual([])
      await page.reload()
      await expect(page.getByText('1 of 3').filter({ visible: true })).toBeVisible()
      expect(await written(page)).toEqual(wanted)
    })

    for (const stored of [true, false]) {
      test(`has an answer once when the page went while it was written, and it was ${stored ? '' : 'not '}stored`, async ({ page }) => {
        const start = Date.now()
        await page.clock.install({ time: start })
        await page.goto(KEPT)
        // From here only the test moves the clock, so a slow computer does not change what is stored in time.
        await expect(title(page)).toBeVisible()
        await page.clock.pauseAt(start + 60_000)
        await press(page, 'Not now')
        await page.clock.runFor(stored ? 8100 : 8010)
        await page.reload()
        await expect(page.getByText('1 of 3').filter({ visible: true })).toBeVisible()
        expect(await written(page)).toHaveLength(stored ? 1 : 0)
        await page.clock.runFor(20_000)
        await expect.poll(() => written(page)).toEqual([[address('Ask/3'), 'Not now']])
      })
    }

    test('does not write one that was taken back', async ({ page }) => {
      await page.goto(KEPT)
      await press(page, 'Not now')
      await undo(page).tap()
      await page.reload()
      await expect(title(page)).toHaveText('Late invoices: may the reminder go out after seven days?')
      expect(await written(page)).toEqual([])
    })

    test('writes an answer from another open tab when its page is closed', async ({ page, context }) => {
      await page.goto(KEPT)
      const other = await context.newPage()
      await other.goto(KEPT)
      await press(other, 'Not now')
      await expect(undo(other)).toBeVisible()
      expect(await written(page)).toEqual([])
      await other.close()
      await expect.poll(() => written(page)).toEqual([[address('Ask/3'), 'Not now']])
      await expect(page.getByRole('heading', { name: 'This question has its answer' })).toBeVisible()
    })

    test('leaves an answer to the page that holds it, also when another one opens', async ({ page, context }) => {
      await page.goto(KEPT)
      await press(page, 'Not now')
      const other = await context.newPage()
      await other.goto(KEPT)
      await expect(title(other)).toBeVisible()
      await undo(page).tap()
      await page.close()
      await other.reload()
      await expect(title(other)).toHaveText('Late invoices: may the reminder go out after seven days?')
      expect(await written(other)).toEqual([])
    })
  })

  for (const holds of [false, true]) {
    test(`keeps the open question when a new one ${holds ? 'that holds up work ' : ''}comes in while the person types`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto('/?board=asking#/you')
      const open = 'Late invoices: may the reminder go out after seven days?'
      await expect(title(page)).toHaveText(open)
      await note(page).pressSequentially('half a thou')
      await page.evaluate((task) => (window as unknown as { board: { Ask: { insert(data: object): void } } }).board.Ask.insert({
        question: 'A brand new question?', options: ['Delete everything', 'Keep it'], from: 'codex', dateCreated: new Date().toISOString(), ...(task ? { task } : {}),
      }), holds ? address('Task/9') : '')
      await expect(page.getByText(/\d of 5$/).filter({ visible: true })).toBeVisible()
      await page.keyboard.type('ght 2 of 1')
      await expect(title(page)).toHaveText(open)
      await expect(note(page)).toHaveValue('half a thought 2 of 1')
      await expect(undo(page)).toHaveCount(0)
    })
  }

  for (const [where, size] of [['a desktop', { width: 1280, height: 800 }], ['a phone', { width: 390, height: 844 }]] as const) {
    test(`says that the open question was answered elsewhere, on ${where}`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto(where === 'a phone' ? LATE : '/?board=asking#/you')
      await note(page).pressSequentially('Thirteen of')
      await page.evaluate((ask) => (window as unknown as { board: { Answer: { insert(data: object): void } } }).board.Answer
        .insert({ ask, text: 'Not now', dateCreated: new Date().toISOString() }), address('Ask/3'))
      const gone = page.getByRole('heading', { name: 'This question has its answer' })
      await expect(gone).toBeVisible()
      await expect(question(page)).toContainText('You: Not now')
      await page.keyboard.type(' 2')
      expect(await written(page)).toHaveLength(1)
      // The tab bar makes room for a question, and comes back with the list.
      if (where === 'a phone') await expect(tabBar(page)).not.toBeInViewport()
      await page.getByRole('link', { name: 'Go to the next question' }).tap()
      await expect(title(page)).toHaveText('Have you called the accountant?')
      if (where !== 'a phone') return
      const all = page.getByRole('link', { name: 'All questions' })
      await all.tap()
      await expect(tabBar(page)).toBeInViewport()
      await page.goto(LATE)
      await expect(gone).toBeVisible()
      await expect(tabBar(page)).not.toBeInViewport()
      await all.tap()
      await expect(tabBar(page)).toBeInViewport()
      await expect(page.getByRole('region', { name: 'Questions' })).toBeVisible()
    })
  }

  test.describe('on a desktop', () => {
    test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

    test('answers with the number keys, and Z takes it back', async ({ page }) => {
      // The clock stands still, or a slow computer lets the time pass that the first key must fall in.
      const now = new Date('2026-02-03T11:00:00')
      await page.clock.install({ time: now })
      await page.clock.pauseAt(now)
      await page.goto(LATE)
      await expect(title(page)).toBeVisible()
      // A key right after a question opened belongs to the one before.
      await page.keyboard.press('1')
      await expect(undo(page)).toHaveCount(0)
      await page.clock.fastForward(600)
      await page.keyboard.press('2')
      await page.keyboard.press('2')
      await expect(title(page)).toHaveText('Have you called the accountant?')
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
      test(`shows the list, the question and what waits for it inside a window of ${width} pixels`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(LATE)
        await expect(page.getByRole('region', { name: 'Questions' })).toBeVisible()
        await expect(title(page)).toBeVisible()
        await expect(page.getByRole('region', { name: 'What waits for this' })).toContainText('Send a reminder when an invoice is a week late')
        await fits(page)
        await expect(note(page)).toBeInViewport()
      })
    }
  })
})
