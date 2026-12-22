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
    await page.getByRole('button', { name: /^Review/ }).tap()
    await page.getByRole('button', { name: 'Add frost dates' }).tap()
    await expect(sheet(page, 'Add frost dates')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Status' })).toHaveCount(0)
  })

  test.describe('on a desktop', () => {
    test.use({ viewport: { width: 1440, height: 960 }, isMobile: false, hasTouch: false })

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
