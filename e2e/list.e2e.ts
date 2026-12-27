import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

const names = (page: Page) => page.locator('.line .name')
const search = (page: Page) => page.getByRole('searchbox', { name: 'Search tasks and comments' })
const filter = (page: Page) => page.getByRole('dialog', { name: 'Filter' })
/** No page may be wider than the screen it is on. */
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

test.describe('the task list', () => {
  test('groups tasks by status, the most urgent first, and leaves dropped ones out', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Working', 'Review', 'To do', 'Done'])
    await expect(names(page)).toHaveText([
      'Send a reminder when an invoice is a week late', 'Show totals per customer',
      'Rounding is off by a cent on some invoices', 'Rewrite the delivery page',
      'Export invoices for the accountant', 'Checkout button hides behind the keyboard', 'Explain returns in one paragraph', 'Choose a floor plan for the new studio',
      'Store the due date with each invoice',
    ])
    const first = page.locator('.line').first()
    await expect(first.locator('.under')).toHaveText(/HYP-214\s*Payments\s*Invoices app/)
    await expect(first.getByRole('img', { name: 'High priority' })).toBeVisible()
    await fits(page)
  })

  test('opens a task, and gives the focus back to its row', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await page.getByRole('button', { name: 'Show totals per customer' }).tap()
    await expect(page.getByRole('dialog', { name: 'Show totals per customer' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Show totals per customer' })).toBeFocused()
  })

  test('finds names, numbers, old names and comments', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await search(page).fill('paid more')
    await expect(names(page)).toHaveText(['Send a reminder when an invoice is a week late'])
    await expect(page.locator('.said')).toHaveText(/^claude-code …?.*14 of 120 were paid more than a week late/)
    await expect(page.locator('.said mark')).toHaveText('paid more')
    await search(page).fill('hyp-226')
    await expect(names(page)).toHaveText(['Checkout button hides behind the keyboard'])
    await search(page).fill('old-77')
    await expect(names(page)).toHaveText(['Store the due date with each invoice'])
    await search(page).fill('nothing like it')
    await expect(page.getByText('No task matches. Clear the search to see more.')).toBeVisible()
    await page.getByRole('button', { name: 'Clear the search' }).tap()
    await expect(names(page)).toHaveCount(9)
  })

  test('shows the found words in a comment in full', async ({ page }) => {
    await page.goto('/?board=crowded#/tasks')
    for (const words of ['pull/75', 'changed them. Done', '**changed', 'I looked at all the places']) {
      await search(page).fill(words)
      const mark = page.locator('.said mark')
      await expect(mark).toHaveText(words.replaceAll('*', ''))
      // Nothing below the last line it shows.
      expect(await page.locator('.said').evaluate((said) => said.scrollHeight <= said.clientHeight + 1), words).toBe(true)
    }
    await fits(page)
  })

  test('keeps a picked value in reach when no task has it any more', async ({ page }) => {
    await page.goto('/?board=crowded#/tasks')
    await page.getByRole('button', { name: 'Filter' }).tap()
    await filter(page).getByRole('button', { name: 'codex' }).tap()
    await filter(page).getByRole('button', { name: 'Show 1 task' }).tap()
    await page.evaluate(() => (window as unknown as { board: { Task: { update(key: string, patch: object): void } } }).board.Task.update('https://pod.example/Task/1', { for: 'claude-code' }))
    await expect(page.getByText('No task matches.')).toBeVisible()
    await page.getByRole('button', { name: 'Remove Who codex' }).tap()
    await expect(names(page)).toHaveCount(1)
  })

  test('shows a comment as text, never as a page', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await search(page).fill('the keyboard')
    await expect(page.locator('.said')).toContainText('<img src=x onerror=alert(1)>')
    await expect(page.locator('.said img')).toHaveCount(0)
  })

  test('filters from a sheet, and the board shows the same tasks', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await page.getByRole('button', { name: 'Filter' }).tap()
    await expect(filter(page)).toBeFocused()
    await filter(page).getByRole('button', { name: 'High', exact: true }).tap()
    await filter(page).getByRole('button', { name: 'Cycle 13', exact: true }).tap()
    await filter(page).getByRole('button', { name: 'Show 4 tasks' }).tap()
    await expect(filter(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Remove / })).toHaveText([/Priority\s*High/, /Cycle\s*Cycle 13/])
    await expect(names(page)).toHaveCount(4)
    await fits(page)

    await page.getByRole('link', { name: 'Board' }).tap()
    await expect(page.locator('.pills').getByRole('button', { name: /^To do/ })).toHaveText(/2/)
    await page.getByRole('button', { name: 'Remove Priority High' }).tap()
    await page.getByRole('button', { name: 'Remove Cycle Cycle 13' }).tap()
    await expect(page.locator('.pills').getByRole('button', { name: /^To do/ })).toHaveText(/4/)
  })

  test('shows the cycles around today first, and all of them after More', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await page.getByRole('button', { name: 'Filter' }).tap()
    const cycles = filter(page).getByRole('group', { name: 'Cycle' })
    await expect(cycles.getByRole('button')).toHaveText(['Cycle 11', 'Cycle 12', 'Cycle 13', 'Cycle 14', 'Cycle 15', 'More'])
    await cycles.getByRole('button', { name: 'Show every cycle' }).tap()
    await expect(cycles.getByRole('button')).toHaveCount(30)
    // Everything still fits: the values scroll, and the button that closes the sheet stays on the screen.
    await expect(filter(page).getByRole('button', { name: 'Show 9 tasks' })).toBeInViewport({ ratio: 1 })
  })

  test('works under an older approval, and offers to allow the rest', async ({ page }) => {
    await page.goto('/?board=refused#/tasks')
    await expect(names(page)).toHaveCount(9)
    await expect(page.getByRole('button', { name: 'Allow it on Hypersona' })).toBeVisible()
    await expect(page.locator('.line').first().locator('.under')).toHaveText(/^\s*#214\s*Invoices app\s*$/)
    await page.goto('/?board=busy#/tasks')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Allow it on Hypersona' })).toHaveCount(0)
  })

  test('says so on a board without tasks', async ({ page }) => {
    await page.goto('/?board=empty#/tasks')
    await expect(page.getByText('No tasks yet.')).toBeVisible()
  })

  test.describe('on a desktop', () => {
    test.use({ viewport: { width: 1440, height: 960 }, isMobile: false, hasTouch: false })

    test('shows labels, project and cycle in columns, and the filter beside its button', async ({ page }) => {
      await page.goto('/?board=sorted#/tasks')
      const row = page.locator('.line', { hasText: 'Rounding is off' })
      await expect(row.locator('.num')).toHaveText('HYP-221')
      await expect(row.locator('.labels')).toHaveText(/Bug\s*Payments/)
      await expect(row.locator('.project')).toHaveText('Invoices app')
      await expect(row.locator('.cycle')).toHaveText('Cycle 13')

      const button = page.getByRole('button', { name: /^Filter/ })
      await button.press('Enter')
      await filter(page).getByRole('button', { name: 'claude-code' }).click()
      await page.keyboard.press('Escape')
      await expect(filter(page)).toHaveCount(0)
      await expect(button).toBeFocused()
      await expect(names(page)).toHaveCount(3)
      await button.click()
      await page.getByRole('heading', { level: 1 }).click()
      await expect(filter(page)).toHaveCount(0)
      await fits(page)
    })

    test('keeps every value of the filter in reach when few tasks are left', async ({ page }) => {
      await page.goto('/?board=sorted#/board')
      await page.getByRole('button', { name: /^Filter/ }).click()
      await filter(page).getByRole('button', { name: 'Urgent' }).click()
      await filter(page).getByRole('button', { name: 'Show every cycle' }).click()
      await expect(filter(page).getByRole('button', { name: 'Cycle 30' })).toBeVisible()
    })

    for (const width of [770, 820, 1024, 1110, 1290, 1310, 1440]) {
      test(`leaves room for a name beside many labels at ${width} pixels`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto('/?board=crowded#/tasks')
        await expect(page.locator('.what')).toBeVisible()
        expect((await page.locator('.what').boundingBox())!.width).toBeGreaterThan(280)
        await fits(page)
      })

      for (const view of ['tasks', 'board']) {
        test(`keeps the open filter in the window at ${width} pixels, on #/${view}`, async ({ page }) => {
          await page.setViewportSize({ width, height: 900 })
          await page.goto(`/?board=sorted#/${view}`)
          await page.getByRole('button', { name: /^Filter/ }).click()
          const panel = (await filter(page).boundingBox())!
          expect(panel.x).toBeGreaterThanOrEqual(0)
          expect(panel.x + panel.width).toBeLessThanOrEqual(width)
        })
      }
    }
  })
})
