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

  /** Something new from an agent, some minutes ago. */
  const wrote = (page: Page, kind: string, data: Record<string, unknown>) => page.evaluate(([kind, data]) => { (window as unknown as { board: Record<string, { insert(data: unknown): void }> }).board[kind as string]!.insert(data) }, [kind, data] as const)
  /** Minutes before now, as an agent two hours east writes it. */
  const east = (minutes: number) => { const at = new Date(); at.setHours(11, 57 - minutes, 0, 0); return new Date(at.getTime() + 120 * 60_000).toISOString().replace('Z', '+02:00') }

  test('a time with an offset stands where it belongs', async ({ page }) => {
    await page.goto('/?board=crew#/timeline')
    await expect(entries(page).first()).toContainText('11:37')
    await wrote(page, 'Update', { text: 'From the east.', from: 'codex', dateCreated: east(25) })
    await expect(entries(page).nth(1)).toContainText(/^11:32codex wrote.*From the east\./)
  })

  test('an approved task that is finished again stands there again', async ({ page }) => {
    await page.goto('/?board=crew#/timeline')
    const again = entries(page).filter({ hasText: 'You finished' }).filter({ hasText: 'Store the due date with each invoice' })
    await expect(again).toHaveCount(0)
    await page.evaluate((now) => {
      const { Task } = (window as unknown as { board: Record<string, { update(key: string, data: unknown): void }> }).board
      Task!.update('https://pod.example/Task/9', { status: 'Done', claimedBy: undefined, dateModified: now })
    }, east(1))
    await expect(again).toHaveCount(1)
  })

  test('an agent that only works has its bar', async ({ page }) => {
    await page.goto('/?board=empty#/timeline')
    await expect(page.getByText('Nothing happened yet today')).toBeVisible()
    await wrote(page, 'Run', { task: 'https://pod.example/Task/1', agent: 'codex', outcome: 'Running', started: east(90) })
    await expect(page.getByText('Nothing to read yet today')).toBeVisible()
    await expect(page.locator('.lane')).toContainText('codex')
  })

  test('a sign leads to a task that was added, not to where it was finished', async ({ page }) => {
    await page.goto('/?board=empty#/timeline')
    const task = (name: string, added: number) => ({ name, status: 'Done', from: 'codex', dateCreated: east(added), dateModified: east(5), claimedBy: 'codex' })
    await wrote(page, 'Task', task('One', 300))
    await wrote(page, 'Task', task('Two', 200))
    await page.locator('.track').getByTitle('added a task: Two').click()
    await expect(list(page).locator(':focus')).toContainText('added two tasks')
  })

  for (const width of [1020, 1100, 1280]) {
    test(`signs and hours stand apart at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/?board=empty#/timeline')
      for (let i = 0; i < 45; i++) await wrote(page, 'Update', { text: `Step ${i}`, from: 'codex', dateCreated: east(i * 15) })
      await expect(page.locator('.track .sign').first()).toBeVisible()
      const least = (what: string) => page.locator(what).evaluateAll((all) => {
        const at = all.map((one) => one.getBoundingClientRect()).sort((a, b) => a.left - b.left)
        return Math.min(...at.slice(1).map((one, i) => one.left - at[i]!.right))
      })
      await expect.poll(() => least('.track .sign')).toBeGreaterThanOrEqual(0)
      expect(await least('.hours span')).toBeGreaterThan(4)
    })
  }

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
