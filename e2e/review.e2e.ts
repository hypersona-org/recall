import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

const address = (path: string) => `https://pod.example/${path}`
const ROUNDING = `/?board=results#/review/${encodeURIComponent(address('Task/4'))}`
const result = (page: Page) => page.getByRole('region', { name: 'Result', exact: true })
const title = (page: Page) => result(page).getByRole('heading', { level: 1 })
const words = (page: Page) => page.getByRole('textbox', { name: 'What should change, or a word of thanks' })
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' })
/** Hides the page, as another tab or app does, and waits until what was held is written. */
const hide = async (page: Page) => {
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await expect(undo(page)).toHaveCount(0)
}
type Kinds = Record<string, { rows: { toArray: { key: string, data: Record<string, unknown> }[] } }>
/** What was written about the task: its reviews, its status and the last words to its agent. */
const written = (page: Page) => page.evaluate((key) => {
  const board = (window as unknown as { board: Kinds }).board
  const task = board.Task!.rows.toArray.find((one) => one.key === key)!.data
  return {
    reviews: board.Review!.rows.toArray.map(({ data }) => [data.verdict, data.run, data.comment]), status: task.status, who: task.claimedBy,
    said: board.Update!.rows.toArray.map(({ data }) => data).filter((one) => one.task === key && one.from === 'you').map((one) => one.text),
  }
}, address('Task/4'))
const BEFORE = { reviews: [], status: 'Review', who: 'claude-code', said: ['Rounding twice was the cause. Please say how many invoices change.'] }

test.describe('Results to review', () => {
  test('stand under For you, first what other work waits for', async ({ page }) => {
    await page.goto('/?board=results#/you')
    await page.getByRole('navigation', { name: 'What waits' }).getByRole('link', { name: 'Reviews 2' }).tap()
    const list = page.getByRole('region', { name: 'Reviews' })
    await expect(list.locator('.item .what')).toHaveText(['Rounding is off by a cent on some invoices', 'Rewrite the delivery page'])
    await expect(list.locator('.item').first()).toContainText('Invoices app · 2 of 3 checks pass · 1 task waits')
    await list.locator('.item').first().tap()
    await expect(title(page)).toHaveText('Rounding is off by a cent on some invoices')
    await expect(page.getByText('1 of 2').filter({ visible: true })).toBeVisible()
    await expect(result(page).getByText(/^finished .* · second try$/)).toBeVisible()
    await expect(result(page).locator('.checks li')).toHaveText([/Somebody else tried it\s*Not done/, /A test fails without the fix/, /All tests pass/])
    await expect(result(page).locator('.links').first().getByRole('link')).toHaveText([/^Three invoices that changed\s*example\.org$/, /^Pull request 51\s*GitHub · invoices$/])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  })

  test('approves after the time to take it back, and opens the next result at once', async ({ page }) => {
    await page.clock.install()
    await page.goto(ROUNDING)
    await press(page, 'Approve')
    await expect(title(page)).toHaveText('Rewrite the delivery page')
    await expect(undo(page)).toBeVisible()
    expect(await written(page)).toEqual(BEFORE)
    await page.clock.fastForward(8100)
    await expect.poll(() => written(page)).toMatchObject({ reviews: [['Approved', address('Run/2'), undefined]], status: 'Done' })
  })

  test('writes a review that was held when the page was loaded again, once', async ({ page }) => {
    await page.goto(ROUNDING.replace('results', 'kept'))
    await words(page).fill('Say how many invoices changed.')
    await press(page, 'Send back')
    await expect(undo(page)).toBeVisible()
    await page.reload()
    await expect.poll(() => written(page)).toMatchObject({ reviews: [['SentBack', address('Run/2'), address('Update/4')]], status: 'Claimed', said: [...BEFORE.said, 'Say how many invoices changed.'] })
    await expect(title(page)).toHaveText('Rewrite the delivery page')
  })

  test('keeps the open result when another one comes in, and says when it was reviewed elsewhere', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/?board=results#/review')
    await expect(title(page)).toHaveText('Rounding is off by a cent on some invoices')
    await words(page).pressSequentially('Say how')
    const change = (key: string, status: string) => page.evaluate(([key, status]) => (window as unknown as { board: { Task: { update(key: string, patch: object): void } } }).board.Task.update(key!, { status }), [address(key), status])
    await change('Task/2', 'Review')
    await expect(page.getByText(/\d of 3$/).filter({ visible: true })).toBeVisible()
    await expect(words(page)).toHaveValue('Say how')
    await change('Task/4', 'Done')
    await expect(page.getByRole('heading', { name: 'This result does not wait any more' })).toBeVisible()
    await page.getByRole('link', { name: 'Go to the next result' }).click()
    await expect(page.getByText('1 of 2').filter({ visible: true })).toBeVisible()
  })

  test('takes a review back, with the words', async ({ page }) => {
    await page.clock.install()
    await page.goto(ROUNDING)
    await words(page).fill('Say how many invoices changed.')
    await press(page, 'Send back')
    await undo(page).tap()
    await expect(title(page)).toHaveText('Rounding is off by a cent on some invoices')
    await expect(words(page)).toHaveValue('Say how many invoices changed.')
    await page.clock.fastForward(20_000)
    expect(await written(page)).toEqual(BEFORE)
  })

  test('sends back only with a few words, which the agent gets', async ({ page }) => {
    await page.goto(ROUNDING)
    await press(page, 'Send back')
    await expect(words(page)).toBeFocused()
    await expect(undo(page)).toHaveCount(0)
    await words(page).fill('Say how many invoices changed.')
    await press(page, 'Send back')
    await expect(title(page)).toHaveText('Rewrite the delivery page')
    await hide(page)
    await expect.poll(() => written(page)).toMatchObject({ reviews: [['SentBack', address('Run/2'), expect.anything()]], status: 'Claimed', who: 'claude-code', said: [...BEFORE.said, 'Say how many invoices changed.'] })
  })

  test('writes nothing when the task left Review in the meantime', async ({ page }) => {
    await page.goto(ROUNDING)
    await press(page, 'Approve')
    await page.evaluate((key) => (window as unknown as { board: Record<string, { update(key: string, patch: object): void }> }).board.Task!.update(key, { status: 'Claimed' }), address('Task/4'))
    await hide(page)
    expect(await written(page)).toEqual({ ...BEFORE, status: 'Claimed' })
  })

  const WORDS = 'Say how many invoices changed.'
  /** Changes the board as another device or an agent does. */
  const change = (page: Page, what: 'newer' | 'elsewhere') => page.evaluate(([task, what]) => {
    const { board } = window as unknown as { board: Record<string, { update(key: string, patch: object): void, insert(data: object): void }> }
    if (what === 'elsewhere') board.Task!.update(task!, { status: 'Done' })
    else board.Run!.insert({ task, agent: 'claude-code', outcome: 'Delivered', started: new Date().toISOString(), ended: new Date().toISOString(), summary: 'Third try.' })
  }, [address('Task/4'), what])
  const sendBack = async (page: Page) => {
    await words(page).fill(WORDS)
    await press(page, 'Send back')
    await expect(title(page)).toHaveText('Rewrite the delivery page')
  }

  test('puts the words back in the box when a newer result came in before they were sent', async ({ page }) => {
    await page.goto(ROUNDING)
    await sendBack(page)
    await change(page, 'newer')
    await hide(page)
    expect(await written(page)).toEqual(BEFORE)
    await expect(page.getByText(`Not sent to claude-code: “${WORDS}”`)).toBeVisible()
    await page.getByRole('link', { name: 'See' }).tap()
    await expect(result(page)).toContainText('Third try.')
    await expect(words(page)).toHaveValue(WORDS)
    await expect(result(page).getByText('Your words were not sent')).toBeVisible()
    await expect(page.getByText('Not sent to claude-code')).toHaveCount(0)
    // They are kept on the device until the person is done with them.
    await page.reload()
    await expect(words(page)).toHaveValue(WORDS)
    await words(page).fill('Name the invoices.')
    await press(page, 'Send back')
    await hide(page)
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('recall.held')))).toEqual([])
  })

  test('shows the words when the result was reviewed elsewhere, and makes them a comment', async ({ page }) => {
    await page.goto(ROUNDING)
    await sendBack(page)
    await change(page, 'elsewhere')
    await hide(page)
    expect(await written(page)).toEqual({ ...BEFORE, status: 'Done' })
    await page.getByRole('link', { name: 'See' }).tap()
    await expect(page.getByRole('heading', { name: 'This result does not wait any more' })).toBeVisible()
    await expect(result(page).getByText(`Your words were not sent to claude-code: “${WORDS}”`)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
    await page.getByRole('button', { name: 'Write them as a comment' }).tap()
    await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Comment' })).toHaveValue(WORDS)
    await page.getByRole('dialog').getByRole('button', { name: 'Send', exact: true }).tap()
    await expect.poll(async () => (await written(page)).said).toEqual([...BEFORE.said, WORDS])
  })

  for (const stored of ['Update', 'Update and Review']) {
    test(`finishes a review of which only the ${stored} was stored, and stores nothing twice`, async ({ page }) => {
      // Leaves the page as it is when the browser is closed between two of the writes of a review.
      await page.goto(ROUNDING.replace('results', 'kept'))
      await expect(title(page)).toBeVisible()
      await page.evaluate(([task, run, text, stored]) => {
        const at = new Date(Date.now() - 60_000).toISOString()
        localStorage.setItem('kept Update', JSON.stringify([{ text, from: 'you', to: 'claude-code', task, dateCreated: at }]))
        if (stored !== 'Update') localStorage.setItem('kept Review', JSON.stringify([{ run, task, verdict: 'SentBack', dateCreated: at, comment: 'https://pod.example/Update/4' }]))
        localStorage.setItem(`recall.held https://pod.example/p/sam/storage ${task}`, JSON.stringify({ key: task, to: 'claude-code', text, typed: text, verdict: 'SentBack', run, at, page: 'gone', sent: false }))
      }, [address('Task/4'), address('Run/2'), WORDS, stored])
      await page.reload()
      await expect.poll(() => written(page)).toMatchObject({ reviews: [['SentBack', address('Run/2'), address('Update/4')]], status: 'Claimed', said: [...BEFORE.said, WORDS] })
    })
  }

  test('is also done in the open task', async ({ page }) => {
    await page.goto('/?board=results#/tasks')
    await page.locator('.line .name', { hasText: 'Rounding is off' }).tap()
    const sheet = page.getByRole('dialog', { name: 'Rounding is off by a cent on some invoices' })
    await sheet.getByRole('button', { name: 'Review the result' }).tap()
    await expect(sheet.getByRole('region', { name: 'Result' })).toContainText('Somebody else tried it')
    await sheet.getByRole('button', { name: 'Approve' }).tap()
    await expect(sheet.getByRole('region', { name: 'Result' })).toHaveCount(0)
    await hide(page)
    await expect.poll(() => written(page)).toMatchObject({ status: 'Done' })
  })

  test('says so when none waits, and names the questions that do', async ({ page }) => {
    await page.goto('/?board=results#/review')
    for (let left = 2; left > 0; left--) {
      await page.getByRole('region', { name: 'Reviews' }).locator('.item').first().tap()
      await press(page, 'Approve')
      await hide(page)
      await page.evaluate(() => { location.hash = '#/review' })
    }
    await expect(page.getByRole('heading', { name: 'No results wait for you' })).toBeVisible()
    await page.getByRole('link', { name: 'See 4 questions' }).tap()
    await expect(page.getByRole('region', { name: 'Questions' }).locator('.item')).toHaveCount(4)
  })

  test.describe('on a desktop', () => {
    test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

    test('A approves and S asks for words, outside a text field only', async ({ page }) => {
      await page.clock.install()
      await page.goto(ROUNDING)
      await expect(title(page)).toBeVisible()
      await page.clock.fastForward(600)
      await page.keyboard.press('s')
      await expect(words(page)).toBeFocused()
      await page.keyboard.type('as is')
      await expect(words(page)).toHaveValue('as is')
      await expect(undo(page)).toHaveCount(0)
      await words(page).blur()
      await page.keyboard.press('a')
      await expect(title(page)).toHaveText('Rewrite the delivery page')
      await expect(undo(page)).toBeVisible()
    })
  })
})
