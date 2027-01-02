import { expect, test, type Page } from '@playwright/test'
import { weekOf } from './weeks'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

const names = (page: Page) => page.locator('.line .name')
/** Takes what the search finds to the list. */
async function find(page: Page, words: string) {
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const search = page.getByRole('dialog', { name: 'Search', exact: true })
  await search.getByRole('combobox').fill(words)
  await search.getByRole('option', { name: /^See \d+ tasks? in the list$/ }).click()
}
const filter = (page: Page) => page.getByRole('dialog', { name: 'Filter' })
/** No page may be wider than the screen it is on. */
/** A phone makes innerWidth as wide as the page, so compare with the window the test asked for. */
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)

test.describe('the task list', () => {
  test('groups tasks by status, the most urgent first, and leaves dropped ones out', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['In review', 'Working', 'To do', 'Done'])
    await expect(names(page)).toHaveText([
      'Rounding is off by a cent on some invoices', 'Rewrite the delivery page',
      'Send a reminder when an invoice is a week late', 'Show totals per customer',
      'Export invoices for the accountant', 'Checkout button hides behind the keyboard', 'Explain returns in one paragraph', 'Choose a floor plan for the new studio',
      'Store the due date with each invoice',
    ])
    const first = page.locator('.line').first()
    await expect(first.locator('.under')).toHaveText(/HYP-221\s*Invoices app\s*Bug\s*Payments/)
    await expect(first.getByRole('img', { name: 'Urgent priority' })).toBeVisible()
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
    await find(page, 'paid more')
    await expect(names(page)).toHaveText(['Send a reminder when an invoice is a week late'])
    await expect(page.locator('.said')).toHaveText(/^claude-code …?.*14 of 120 were paid more than a week late/)
    await expect(page.locator('.said mark')).toHaveText('paid more')
    await expect(page.getByRole('button', { name: 'Remove Search paid more' })).toBeVisible()
    await find(page, 'hyp-226')
    await expect(names(page)).toHaveText(['Checkout button hides behind the keyboard'])
    await find(page, 'old-77')
    await expect(names(page)).toHaveText(['Store the due date with each invoice'])
    // The board shows the same ones, and a filter holds beside the search.
    await page.getByRole('link', { name: 'Board' }).tap()
    await expect(page.locator('.tcard:visible .name')).toHaveCount(1)
    await page.getByRole('link', { name: 'List' }).tap()
    await page.getByRole('button', { name: 'Filter' }).tap()
    await filter(page).getByRole('button', { name: 'Low', exact: true }).tap()
    await filter(page).getByRole('button', { name: 'Show 0 tasks' }).tap()
    await expect(page.getByText('No task matches. Clear a filter to see more.')).toBeVisible()
    await page.getByRole('button', { name: 'Remove Search old-77' }).tap()
    await expect(names(page)).toHaveText(['Explain returns in one paragraph'])
    await page.getByRole('button', { name: 'Clear', exact: true }).tap()
    await expect(names(page)).toHaveCount(9)
  })

  test('shows the found words in a comment in full', async ({ page }) => {
    await page.goto('/?board=crowded#/tasks')
    for (const words of ['pull/75', 'changed them. Done', '**changed', 'I looked at all the places']) {
      await find(page, words)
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
    await find(page, 'the keyboard')
    await expect(page.locator('.said')).toContainText('<img src=x onerror=alert(1)>')
    await expect(page.locator('.said img')).toHaveCount(0)
  })

  test('filters from a sheet, and the board shows the same tasks', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await page.getByRole('button', { name: 'Filter' }).tap()
    await expect(filter(page)).toBeFocused()
    await filter(page).getByRole('button', { name: 'High', exact: true }).tap()
    await filter(page).getByRole('button', { name: weekOf(13), exact: true }).tap()
    await filter(page).getByRole('button', { name: 'Show 4 tasks' }).tap()
    await expect(filter(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Remove / })).toHaveText([/Priority\s*High/, new RegExp(`Week\\s*${weekOf(13)}`)])
    await expect(names(page)).toHaveCount(4)
    await fits(page)

    await page.getByRole('link', { name: 'Board' }).tap()
    const open = () => page.locator('.four').evaluateAll((all) => all.map((four) => four.querySelector('b')!.textContent))
    expect(await open()).toEqual(['1', '1'])
    await page.getByRole('button', { name: 'Remove Priority High' }).tap()
    await page.getByRole('button', { name: `Remove Week ${weekOf(13)}` }).tap()
    await page.getByRole('button', { name: /^Week:/ }).tap()
    await page.getByRole('menuitemradio', { name: 'All weeks' }).tap()
    await expect.poll(open).toEqual(['1', '2', '1'])
  })

  test('shows the weeks around today first, and all of them after More', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await page.getByRole('button', { name: 'Filter' }).tap()
    const cycles = filter(page).getByRole('group', { name: 'Week' })
    await expect(cycles.getByRole('button')).toHaveText([...[11, 12, 13, 14, 15].map((n) => weekOf(n)), 'More'])
    await cycles.getByRole('button', { name: 'Show every week' }).tap()
    await expect(cycles.getByRole('button')).toHaveCount(30)
    // Everything still fits: the values scroll, and the button that closes the sheet stays on the screen.
    await expect(filter(page).getByRole('button', { name: 'Show 9 tasks' })).toBeInViewport({ ratio: 1 })
  })

  test('works under an older approval, and offers to allow the rest', async ({ page }) => {
    await page.goto('/?board=refused#/tasks')
    await expect(names(page)).toHaveCount(9)
    await expect(page.getByRole('button', { name: 'Allow it on Hypersona' })).toBeVisible()
    await expect(page.locator('.line').first().locator('.under')).toHaveText(/^\s*#221\s*Invoices app\s*$/)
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

    test('shows the label, the project and who has it in columns, and the filter beside its button', async ({ page }) => {
      await page.goto('/?board=sorted#/tasks')
      const row = page.locator('.line', { hasText: 'Rounding is off' })
      await expect(row.locator('.num')).toHaveText('HYP-221')
      await expect(row.locator('.labels')).toHaveText(/Bug\s*\+1/)
      await expect(row.locator('.project')).toHaveText('Invoices app')
      await expect(row.locator('.who')).toHaveText('claude-code')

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
      await filter(page).getByRole('button', { name: 'Show every week' }).click()
      await expect(filter(page).getByRole('button', { name: weekOf(30) })).toBeVisible()
    })

    for (const width of [770, 820, 1010, 1110, 1290, 1310, 1440, 1510]) {
      test(`leaves room for a name beside many labels at ${width} pixels`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto('/?board=crowded#/tasks')
        await expect(page.locator('.what')).toBeVisible()
        expect((await page.locator('.what').boundingBox())!.width).toBeGreaterThan(280)
        await fits(page)
        // The top bar keeps on one line.
        const button = page.getByRole('button', { name: 'New', exact: true })
        expect(await button.evaluate((e) => e.scrollHeight <= e.clientHeight && e.scrollWidth <= e.clientWidth)).toBe(true)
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

/** What the board holds for a task, by its name. */
const held = (page: Page, name: string) => page.evaluate((wanted) => {
  const { Task } = (window as unknown as { board: { Task: { rows: { toArray: { data: Record<string, unknown> }[] } } } }).board
  return Task.rows.toArray.find((row) => row.data.name === wanted)!.data
}, name)
const bar = (page: Page) => page.getByRole('group', { name: 'Change the selected tasks' })
const EXPORT = 'Export invoices for the accountant'
const RETURNS = 'Explain returns in one paragraph'

test.describe('several tasks at once', () => {
  test('moves them to another week, and takes it back', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    const before = await held(page, EXPORT)
    await page.getByRole('button', { name: 'Select', exact: true }).tap()
    await expect(bar(page).getByRole('button', { name: 'Status' })).toBeDisabled()
    // While selecting, a press anywhere on a row selects it instead of opening it.
    await page.getByRole('button', { name: EXPORT }).tap()
    await page.getByRole('checkbox', { name: `Select ${RETURNS}` }).tap()
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(2)
    await expect(bar(page).locator('b')).toHaveText(/^2/)
    await fits(page)

    await bar(page).getByRole('button', { name: 'Week' }).tap()
    await expect(bar(page).getByRole('button', { name: weekOf(13) })).toHaveText(/now/)
    await bar(page).getByRole('button', { name: weekOf(15) }).tap()
    await expect(bar(page)).toHaveCount(0)
    await expect(page.getByText(`2 tasks moved to ${weekOf(15)}`)).toBeVisible()
    expect((await held(page, EXPORT)).cycle).toBe('https://pod.example/Cycle/15')
    expect((await held(page, RETURNS)).cycle).toBe('https://pod.example/Cycle/15')

    await page.getByRole('button', { name: 'Undo' }).tap()
    await expect(page.getByText('Undone')).toBeVisible()
    expect(await held(page, EXPORT)).toEqual(before)
    expect((await held(page, RETURNS)).cycle).toBe('https://pod.example/Cycle/14')
  })

  test('leaves what waits for a review, and what changed since', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await page.getByRole('button', { name: 'Select', exact: true }).tap()
    for (const name of [EXPORT, RETURNS, 'Rewrite the delivery page']) await page.getByRole('checkbox', { name: `Select ${name}` }).tap()
    await bar(page).getByRole('button', { name: 'Status' }).tap()
    await bar(page).getByRole('button', { name: 'Done' }).tap()
    await expect(page.getByText('2 tasks moved to Done. 1 task left as it was, waiting for your answer or review')).toBeVisible()
    await fits(page)
    // An agent goes on with one of them before the person takes it back.
    await page.evaluate(() => (window as unknown as { board: { Task: { update(key: string, patch: object): void } } }).board.Task.update('https://pod.example/Task/7', { result: 'https://example.org/7' }))
    await page.evaluate(() => (window as unknown as { board: { Task: { update(key: string, patch: object): void } } }).board.Task.update('https://pod.example/Task/5', { status: 'Claimed', claimedBy: 'codex' }))
    await page.getByRole('button', { name: 'Undo' }).tap()
    await expect(page.getByText('Undone, except for 1 task that changed since')).toBeVisible()
    expect(await held(page, EXPORT)).toMatchObject({ status: 'Open', result: 'https://example.org/7' })
    expect(await held(page, RETURNS)).toMatchObject({ status: 'Claimed', claimedBy: 'codex' })
  })

  test('counts only the tasks the list shows', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await page.getByRole('button', { name: 'Select', exact: true }).tap()
    for (const name of [EXPORT, RETURNS]) await page.getByRole('checkbox', { name: `Select ${name}` }).tap()
    await find(page, 'returns')
    await expect(bar(page).locator('b')).toHaveText(/^1/)
    await page.getByRole('link', { name: 'Board' }).tap()
    await expect(bar(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Select', exact: true })).toHaveCount(0)
  })

  test.describe('on a desktop', () => {
    test.use({ viewport: { width: 1440, height: 960 }, isMobile: false, hasTouch: false })

    test('works from the keyboard, and gives tasks to an agent', async ({ page }) => {
      await page.goto('/?board=sorted#/tasks')
      await page.getByRole('checkbox', { name: `Select ${EXPORT}` }).press('Space')
      await expect(bar(page).locator('b')).toHaveText('1 selected')
      await bar(page).getByRole('button', { name: 'Project' }).press('Enter')
      await expect(bar(page).getByRole('button', { name: 'Invoices app' })).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(bar(page).getByRole('button', { name: 'Project' })).toBeFocused()
      await bar(page).getByRole('button', { name: 'Give to' }).press('Enter')
      await bar(page).getByRole('button', { name: 'codex' }).press('Enter')
      await expect(page.getByText('1 task given to codex')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Select', exact: true })).toBeFocused()
      expect(await held(page, EXPORT)).toMatchObject({ status: 'Open', for: 'codex' })
      await page.getByRole('checkbox', { name: `Select ${RETURNS}` }).click()
      await page.keyboard.press('Escape')
      await expect(bar(page)).toHaveCount(0)
      await fits(page)
    })
  })
})

test.describe('a window on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false })

  test('lets the list get narrower after the window got lower', async ({ page }) => {
    await page.goto('/?board=sorted#/tasks')
    await expect(page.getByText(EXPORT).filter({ visible: true }).first()).toBeVisible()
    // Lines out of sight remember how wide they were drawn, so the window has to be drawn at each size.
    for (const size of [{ width: 1280, height: 600 }, { width: 700, height: 600 }]) {
      await page.setViewportSize(size)
      await page.waitForTimeout(300)
    }
    await fits(page)
  })
})

test('fits a name of a hundred letters without a space, in the filter and on the board', async ({ page }) => {
  await page.goto('/?board=sorted#/board')
  const long = 'x'.repeat(100)
  await page.evaluate((name) => {
    const { board } = window as unknown as { board: Record<string, { insert(data: object): { key: string } }> }
    const dateCreated = new Date().toISOString()
    const project = board.Project!.insert({ name, from: 'you', stage: 'Building', dateCreated }).key
    const label = board.Label!.insert({ name, dateCreated }).key
    board.Task!.insert({ name, status: 'Open', from: 'you', for: name, project, labels: [label], cycle: 'https://pod.example/Cycle/13', dateCreated })
  }, long)
  for (const width of [390, 820, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const view of ['board', 'tasks']) {
      await page.evaluate((hash) => { location.hash = hash }, `#/${view}`)
      if (width === 390 && view === 'board') await page.getByRole('group', { name: `${long}, by status` }).getByRole('button', { name: /To do$/ }).click()
      await expect(page.getByText(long).filter({ visible: true }).first()).toBeVisible()
      await fits(page)
    }
    await page.getByRole('button', { name: /^Filter/ }).click()
    const facets = filter(page).locator('.facets')
    expect(await facets.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
    await page.keyboard.press('Escape')
  }
  await page.evaluate(() => { location.hash = '#/tasks' })
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  await page.getByRole('checkbox', { name: `Select ${long}` }).click()
  for (const width of [390, 761, 768, 900, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const name of ['Status', 'Priority', 'Label', 'Give to']) {
      const button = bar(page).getByRole('button', { name, exact: true })
      await button.click()
      const menu = bar(page).getByRole('group', { name, exact: true })
      const box = (await menu.boundingBox())!
      expect(box.x, `${name} at ${width}`).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, `${name} at ${width}`).toBeLessThanOrEqual(width)
      expect(await menu.evaluate((e) => e.scrollWidth - e.clientWidth), `${name} at ${width}`).toBeLessThanOrEqual(0)
      await button.click()
    }
  }
})
