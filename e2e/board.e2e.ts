import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

/** What the board holds of a task, as Recall wrote it. */
const stored = (page: Page, name: string) => page.evaluate((wanted) => {
  const { board } = window as unknown as { board: Record<string, { rows: { toArray: { data: Record<string, unknown> }[] } }> }
  return board.Task!.rows.toArray.find((row) => row.data.name === wanted)?.data
}, name)
const sheet = (page: Page, name: string) => page.getByRole('dialog', { name })

test.describe('moving a task without dragging', () => {
  test('the open card moves it to Working and Done, and back to anyone', async ({ page }) => {
    await page.goto('/?board=busy#/board')
    // A phone shows one column, first the one that needs the person.
    await expect(page.getByRole('button', { name: /^To review/ })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: /^To do/ }).tap()
    await page.getByRole('button', { name: 'Order the seed catalogue' }).tap()
    const status = sheet(page, 'Order the seed catalogue').getByRole('group', { name: 'Status' })
    await expect(status.getByRole('button', { name: 'To do' })).toHaveAttribute('aria-pressed', 'true')
    for (const button of await status.getByRole('button').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)

    await status.getByRole('button', { name: 'Working' }).tap()
    await expect(status.getByRole('button', { name: 'Working' })).toHaveAttribute('aria-pressed', 'true')
    expect(await stored(page, 'Order the seed catalogue')).toMatchObject({ status: 'Claimed', claimedBy: 'you' })

    await status.getByRole('button', { name: 'Done' }).tap()
    expect(await stored(page, 'Order the seed catalogue')).toMatchObject({ status: 'Done', claimedBy: 'you' })

    await status.getByRole('button', { name: 'To do' }).tap()
    const open = await stored(page, 'Order the seed catalogue')
    expect(open).toMatchObject({ status: 'Open' })
    expect(open).not.toHaveProperty('claimedBy')
  })

  test('pressing the status it has leaves the agent that works on it', async ({ page }) => {
    await page.goto('/?board=busy#/board')
    await page.getByRole('button', { name: /^Working/ }).tap()
    await page.getByRole('button', { name: 'Compare three quotes' }).tap()
    const before = await stored(page, 'Compare three quotes')
    await sheet(page, 'Compare three quotes').getByRole('button', { name: 'Working' }).tap()
    expect(await stored(page, 'Compare three quotes')).toEqual(before)
    expect(before).toMatchObject({ claimedBy: 'claude' })
  })

  test('a result to review has no status to press', async ({ page }) => {
    await page.goto('/?board=busy#/board')
    await page.getByRole('button', { name: /^To review/ }).tap()
    await page.getByRole('button', { name: 'Add frost dates' }).tap()
    await expect(sheet(page, 'Add frost dates')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Status' })).toHaveCount(0)
  })

  test.describe('on a desktop', () => {
    test.use({ viewport: { width: 1440, height: 960 }, isMobile: false, hasTouch: false })

    test('a card says what it is about, and what nobody can take yet stands last', async ({ page }) => {
      await page.goto('/?board=results#/board')
      const column = (name: string) => page.getByRole('region', { name, exact: true })
      await expect(page.locator('.col h2')).toHaveText(['To do', 'Working', 'Waiting on you', 'To review', 'Done'])
      await expect(column('To do').getByText('1 not ready')).toBeVisible()
      await expect(column('To do').locator('.name')).toHaveText([
        'Checkout button hides behind the keyboard', 'Pay the hosting bill', 'Explain returns in one paragraph', 'Read the pricing page', 'Send the totals to the bookkeeper',
      ])
      await expect(column('To do').locator('.tcard').last()).toContainText('Not ready')
      const card = column('Waiting on you').locator('.tcard').first()
      await expect(card).toContainText(/HYP-214.*Send a reminder.*Invoices app.*Late invoices: may the reminder go out after seven days\?/s)
      await expect(card.getByRole('img', { name: '2 comments' })).toBeVisible()
      await expect(card.getByRole('img', { name: 'claude-code' })).toBeVisible()
      // A question about no task opens where it is answered.
      await column('Waiting on you').getByRole('link', { name: /May the shop name two example customers/ }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'May the shop name two example customers?' })).toBeVisible()
    })

    test('the keys answer the question in the panel, and never one behind it', async ({ page }) => {
      await page.goto('/?board=asking#/you')
      await expect(page.getByText('1 of 4').filter({ visible: true })).toBeVisible()
      await page.keyboard.press('/')
      await page.getByRole('combobox').fill('floor plan for')
      await page.getByRole('option', { name: /Choose a floor plan/ }).click()
      const panel = sheet(page, 'Choose a floor plan for the new studio')
      await expect(panel.getByRole('region', { name: 'Question' })).toBeVisible()
      await page.waitForTimeout(600)
      await page.keyboard.press('2')
      await expect(page.getByRole('status').getByText('claude gets “The one with two rooms”')).toBeVisible()
      // The task is open now, so a number does nothing.
      await page.waitForTimeout(600)
      await page.keyboard.press('1')
      await expect(page.getByText('1 of 3').filter({ visible: true })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel).toHaveCount(0)
    })

    test('the panel leads to the question on its own page', async ({ page }) => {
      await page.goto('/?board=results#/board')
      await page.locator('.tcard', { hasText: 'Rounding is off' }).click()
      await sheet(page, 'Rounding is off').getByRole('button', { name: 'Open in For you' }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page.getByRole('region', { name: 'Result', exact: true })).toContainText('Rounding is off')
      await expect(page).toHaveURL(/#\/review\//)
    })

    test('the heads of the columns stay in sight', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 420 })
      await page.goto('/?board=results#/board')
      await expect(page.locator('.tcard').first()).toBeVisible()
      await page.mouse.move(700, 300)
      await page.mouse.wheel(0, 250)
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200)
      await expect(page.getByRole('heading', { name: 'Waiting on you' })).toBeInViewport({ ratio: 1 })
      expect((await page.locator('.col header').first().boundingBox())!.y).toBe(72)
    })

    test('the keyboard alone moves it, and the focus comes back to the card', async ({ page }) => {
      await page.goto('/?board=busy#/board')
      await page.getByRole('button', { name: 'Order the seed catalogue' }).press('Enter')
      await expect(page.getByRole('button', { name: 'Close' })).toBeFocused()
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await page.keyboard.press('Enter')
      expect(await stored(page, 'Order the seed catalogue')).toMatchObject({ status: 'Claimed', claimedBy: 'you' })
      await page.keyboard.press('Escape')
      await expect(page.getByRole('button', { name: 'Order the seed catalogue' })).toBeFocused()
    })

    test('dragging writes the same', async ({ page }) => {
      await page.goto('/?board=busy#/board')
      const columns = page.locator('.col')
      await page.locator('.tcard', { hasText: 'Order the seed catalogue' }).dragTo(columns.nth(1))
      expect(await stored(page, 'Order the seed catalogue')).toMatchObject({ status: 'Claimed', claimedBy: 'you' })
      await page.locator('.tcard', { hasText: 'Compare three quotes' }).dragTo(columns.nth(0))
      expect(await stored(page, 'Compare three quotes')).not.toHaveProperty('claimedBy')
    })
  })
})
