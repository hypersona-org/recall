// The timeline: a day on one clock with a list below it, the days around it, and what to show.
import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(async ({ page }) => {
  errors.length = 0; page.on('pageerror', (error) => errors.push(error.message))
  // Late in the morning, so what happened hours ago is still of today.
  const now = new Date(); now.setHours(11, 57, 0, 0)
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 1000))
})
test.afterEach(() => { expect(errors).toEqual([]) })

const list = (page: Page) => page.getByRole('list', { name: 'What happened' })
const entries = (page: Page) => list(page).getByRole('listitem')
const show = (page: Page) => page.getByRole('complementary', { name: 'Show' })
/** A day as the page says it, some days ago. */
const dayAgo = (days: number) => {
  const at = new Date(); at.setHours(12, 0, 0, 0); at.setDate(at.getDate() - days)
  return `${at.toLocaleDateString('en-GB', { weekday: 'long' })} ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`
}

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1600, height: 900 }, isMobile: false, hasTouch: false })

  test('tells the day and opens what it was about', async ({ page }) => {
    await page.goto('/?board=crew#/timeline')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Timeline')
    await expect(page.getByText(dayAgo(0))).toBeVisible()
    await expect(entries(page).first()).toContainText(/^11:37codex asked you.*May the shop name two example customers\?/)
    await expect(entries(page).nth(2)).toContainText('HYP-221 · Invoices app')
    // A result opens its task, a question that waits opens under For you, and a comment leads to its task by the number.
    await list(page).getByRole('button', { name: 'Rounding is off by a cent on some invoices' }).first().click()
    await expect(page.getByRole('dialog', { name: /Rounding is off/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await list(page).getByRole('button', { name: 'HYP-214' }).first().click()
    await expect(page.getByRole('dialog', { name: /reminder when an invoice/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await list(page).getByRole('link', { name: /^Late invoices/ }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Late invoices: may the reminder go out after seven days?')
  })

  test('a sign on the clock leads to its entry', async ({ page }) => {
    await page.goto('/?board=crew#/timeline')
    await page.getByTitle('could not finish').click()
    await expect(list(page).locator(':focus')).toContainText('codex could not finish')
    await expect(list(page).locator(':focus')).toBeInViewport()
  })

  test('shows one kind or one agent, and counts them', async ({ page }) => {
    await page.goto('/?board=crew#/timeline')
    const total = await entries(page).count()
    await expect(show(page).getByRole('button', { name: `Everything ${total}` })).toHaveAttribute('aria-pressed', 'true')
    await show(page).getByRole('button', { name: /^Results and reviews/ }).click()
    await show(page).getByRole('button', { name: /^codex/ }).click()
    await expect(entries(page)).toHaveCount(1)
    await expect(entries(page)).toContainText('could not finish')
    await show(page).getByRole('button', { name: /^Memories/ }).click()
    await page.getByRole('button', { name: 'Show everything' }).click()
    await expect(entries(page)).toHaveCount(total)
  })

  test('goes to the days on which something happened, and back to today', async ({ page }) => {
    await page.goto('/?board=crew#/timeline')
    await page.getByRole('link', { name: dayAgo(1) }).first().click()
    await expect(page.getByText(dayAgo(1)).first()).toBeVisible()
    await expect(entries(page).filter({ hasText: 'You approved' })).toContainText('Store the due date with each invoice')
    await page.getByRole('link', { name: 'Today', exact: true }).last().click()
    await expect(page).toHaveURL(/#\/timeline$/)
    // An address that is no day is today.
    await page.goto('/?board=crew#/timeline/soon')
    await expect(entries(page).first()).toContainText('May the shop name')
  })

  test('takes many new tasks together', async ({ page }) => {
    await page.goto('/?board=crew#/timeline/2026-01-05')
    const added = entries(page).filter({ hasText: /added \S+ tasks/ })
    await expect(added.getByRole('button')).toHaveCount(6)
    await added.getByRole('button', { name: /^Show all/ }).click()
    expect(await added.getByRole('button').count()).toBeGreaterThan(5)
    await expect(added.getByRole('button', { name: /^Show all/ })).toHaveCount(0)
  })

  test('a board without a trace says what comes here', async ({ page }) => {
    await page.goto('/?board=empty#/timeline')
    await expect(page.getByText('Nothing happened yet today')).toBeVisible()
  })

  for (const width of [768, 1024, 1366, 1920]) {
    test(`fits a window of ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/?board=crew#/timeline')
      await expect(entries(page).first()).toBeVisible()
      expect(await page.evaluate((wide) => document.documentElement.scrollWidth - wide, page.viewportSize()!.width)).toBe(0)
    })
  }
})

test.describe('on a phone', () => {
  test('picks what to show under the day, and leads back to More', async ({ page }) => {
    await page.goto('/?board=crew#/timeline')
    await expect(entries(page).first()).toContainText('codex asked you · 11:37')
    await page.getByRole('button', { name: 'What to show' }).click()
    await page.getByRole('combobox', { name: 'Who' }).selectOption({ label: 'codex (3)' })
    await expect(entries(page)).toHaveCount(3)
    expect(await page.evaluate((wide) => document.documentElement.scrollWidth - wide, page.viewportSize()!.width)).toBe(0)
    await page.getByRole('link', { name: 'Back to More' }).click()
    await expect(page.getByRole('navigation', { name: 'More pages' })).toBeVisible()
  })
})
