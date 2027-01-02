import { expect, test, type Locator, type Page } from '@playwright/test'
import { weekOf } from './weeks'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

const REMINDER = 'Send a reminder when an invoice is a week late'
const card = (page: Page) => page.getByRole('dialog')
async function open(page: Page, name = REMINDER) {
  await page.goto('/?board=sorted#/tasks')
  await page.locator('.line .name', { hasText: name }).click()
  await expect(card(page)).toBeVisible()
}
/** The rows the app wrote, by kind. */
const rows = (page: Page, kind: string) => page.evaluate((name) => (window as unknown as { board: Record<string, { rows: { toArray: { data: Record<string, unknown> }[] } }> }).board[name]!.rows.toArray.map((row) => row.data), kind)
const task = async (page: Page, name = REMINDER) => (await rows(page, 'Task')).find((data) => data.name === name)!

test.describe('an open task', () => {
  test('shows its description as Markdown and what it is linked to', async ({ page }) => {
    await open(page)
    await expect(card(page).locator('.crumbs')).toHaveText(/HYP-214\s*·\s*Invoices app/)
    const about = card(page).getByRole('region', { name: 'Description' })
    await expect(about.locator('b')).toHaveText('seven days')
    await expect(about.getByRole('listitem')).toHaveCount(3)
    await expect(about.getByRole('link', { name: 'payment link' })).toHaveAttribute('href', 'https://example.org/pay')
    await expect(card(page).getByRole('region', { name: 'Waits for' }).getByRole('button', { name: /^HYP-198/ })).toContainText('Done')
    const links = card(page).getByRole('region', { name: 'Linked' })
    await expect(links.getByRole('button')).toHaveText([/HYP-231.*Holds up/, /HYP-221.*Related/])
    // The address that is no web page is left out.
    await expect(card(page).getByRole('region', { name: 'Pull requests' }).getByRole('link')).toHaveText([/#48\s*Open on GitHub/])
    await links.getByRole('button', { name: /Related/ }).click()
    await expect(page.getByRole('dialog', { name: 'Rounding is off by a cent on some invoices' })).toBeVisible()
    // The link is written on the other task only.
    await expect(card(page).getByRole('group', { name: 'Waits for you' })).toContainText('Ready for you to review')
    await expect(card(page).getByRole('region', { name: 'Linked' }).getByRole('button')).toHaveText([/HYP-214.*Related/])
  })

  test('keeps its ✕ and its comments in reach on a phone held sideways, also after a menu', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await open(page)
    await card(page).getByRole('button', { name: 'Add a label or a date' }).click()
    await page.keyboard.press('Escape')
    await expect(card(page).locator('.options')).toHaveCount(0)
    const inside = async (part: Locator) => {
      await part.hover()
      const [box, whole] = [(await part.boundingBox())!, (await card(page).boundingBox())!]
      expect(box.y).toBeGreaterThanOrEqual(whole.y)
      expect(box.y + box.height).toBeLessThanOrEqual(whole.y + whole.height)
    }
    await inside(card(page).getByRole('textbox', { name: /comment/i }))
    await inside(card(page).locator('.entry .meta').last())
    await inside(card(page).getByRole('button', { name: 'Close' }))
  })

  test('stays in place in a window where only its comments scroll, when a menu opens', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 640 })
    await open(page)
    await card(page).getByRole('button', { name: 'Add a label or a date' }).click()
    await expect(card(page).locator('.options')).toBeVisible()
    expect(await card(page).evaluate((element) => element.scrollTop)).toBe(0)
    await card(page).evaluate((element) => { element.scrollTop = 40 })
    expect(await card(page).evaluate((element) => element.scrollTop)).toBe(0)
  })

  test('says when an agent signed a comment as the person', async ({ page }) => {
    await open(page)
    const entries = card(page).locator('.entry')
    await expect(entries).toHaveCount(3)
    await expect(entries.nth(1).locator('.meta b')).toHaveText('You')
    await expect(entries.nth(1).locator('.odd')).toHaveCount(0)
    await expect(entries.nth(2).locator('.meta b')).toHaveText('Claude')
    await expect(entries.nth(2)).toContainText('Signed as you, but written by Claude')
    await expect(entries.nth(2).locator('.mine')).toHaveCount(0)
  })

  for (const [how, back] of [['at once when the connection is back', true], ['by itself after a while', false]] as const) {
    test(`asks again who wrote a comment when that failed, ${how}`, async ({ page }) => {
      await page.addInitScript(() => { window.unreachable = true })
      await open(page)
      const last = card(page).locator('.entry').nth(2)
      await expect(last.locator('.meta b')).toHaveText('You')
      await page.evaluate((online) => { window.unreachable = false; if (online) dispatchEvent(new Event('online')) }, back)
      await expect(last).toContainText('Signed as you, but written by Claude', { timeout: back ? 1_500 : 9_000 })
    })
  }

  test('only closes a menu with a tap beside it on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    const before = await task(page)
    const targets = [card(page).getByRole('button', { name: 'Done', exact: true }), card(page).getByRole('button', { name: 'Close' })]
    for (const target of targets) {
      const box = (await target.boundingBox())!
      await card(page).getByRole('button', { name: 'Priority: High' }).click()
      const menu = card(page).getByRole('group', { name: 'Priority', exact: true })
      await expect(menu).toBeVisible()
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await expect(menu).toHaveCount(0)
      await expect(card(page)).toBeVisible()
    }
    expect(await task(page)).toEqual(before)
  })

  test('takes no due date of more than four digits for the year', async ({ page }) => {
    await open(page)
    await card(page).getByRole('button', { name: 'Add a label or a date' }).click()
    await card(page).getByLabel('Due date', { exact: true }).evaluate((field: HTMLInputElement) => { field.value = '20289-04-03'; field.dispatchEvent(new Event('change')) })
    expect(await task(page)).not.toHaveProperty('due')
  })

  test('keeps names of a hundred letters inside the card', async ({ page }) => {
    await open(page)
    const long = 'x'.repeat(100)
    await page.evaluate((name) => {
      const { board } = window as unknown as { board: Record<string, { update(key: string, patch: object): void, insert(data: object): void }> }
      board.Project!.update('https://pod.example/Project/1', { name })
      board.Label!.update('https://pod.example/Label/1', { name })
      board.Task!.update('https://pod.example/Task/2', { name, claimedBy: name })
      board.Update!.insert({ text: 'Done', from: name, task: 'https://pod.example/Task/2', dateCreated: new Date().toISOString() })
    }, long)
    await expect(card(page).locator('h2')).toHaveText(long)
    await expect(card(page).locator('.entry').last()).toContainText('Done')
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      const { x, width: wide } = (await card(page).boundingBox())!
      for (const part of [card(page).getByRole('button', { name: 'Close' }), ...await card(page).locator('.chip, h2').all()]) {
        const box = (await part.boundingBox())!
        expect(box.x + box.width, `at ${width} pixels`).toBeLessThanOrEqual(x + wide + 0.5)
      }
      expect(await card(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    }
  })

  test('shows HTML in a comment as text', async ({ page }) => {
    await open(page, 'Checkout button hides behind the keyboard')
    await expect(card(page).locator('.bubble')).toContainText('<img src=x onerror=alert(1)>')
    await expect(card(page).locator('.bubble img')).toHaveCount(0)
  })

  test('sends a comment to the agent that has it, and keeps one that was not sent', async ({ page }) => {
    await open(page)
    const field = card(page).getByRole('textbox', { name: 'Comment' })
    await expect(field).toHaveAttribute('placeholder', 'Write to claude-code')
    await expect(card(page).getByRole('button', { name: 'Send' })).toBeDisabled()
    await field.fill('Use this subject\n\n- keep the number')
    await card(page).getByRole('button', { name: 'Close' }).click()
    await page.locator('.line .name', { hasText: REMINDER }).click()
    await expect(field).toHaveValue('Use this subject\n\n- keep the number')
    await field.press('Control+Enter')
    await expect(field).toHaveValue('')
    await expect(card(page).locator('.entry').last()).toBeInViewport()
    await expect(card(page).locator('.entry').last().getByRole('listitem')).toHaveText('keep the number')
    expect((await rows(page, 'Update')).at(-1)).toMatchObject({ from: 'you', to: 'claude-code', task: 'https://pod.example/Task/2', project: 'https://pod.example/Project/1' })
  })

  test('changes its details', async ({ page }) => {
    await open(page)
    const pick = async (chip: string, option: string, menuOf = chip.split(':')[0]!) => {
      await card(page).getByRole('button', { name: chip }).click()
      const menu = card(page).getByRole('group', { name: menuOf, exact: true })
      // On a phone the menu is as wide as the screen, and each choice has a line of its own.
      expect((await menu.getByRole('button').first().boundingBox())!.width).toBeGreaterThan(300)
      await menu.getByRole('button', { name: option }).click()
      await expect(menu).toHaveCount(0)
      await page.waitForTimeout(20)
    }
    await pick('Priority: High', 'Low')
    await pick(`Week: ${weekOf(13, true)}`, weekOf(14))
    await pick('Add a label or a date', 'Docs')
    await pick('Label: Payments', 'Payments')
    await pick('Who does it: claude-code', 'codex')
    await card(page).getByRole('button', { name: 'Add a label or a date' }).click()
    await card(page).getByLabel('Due date', { exact: true }).fill('2027-02-03')
    await expect(card(page).getByRole('button', { name: 'Due date: 3 Feb' })).toBeVisible()
    const now = await task(page)
    expect(now).toMatchObject({ priority: 'Low', cycle: 'https://pod.example/Cycle/14', labels: ['https://pod.example/Label/3'], for: 'codex', status: 'Open', due: '2027-02-03T00:00:00.000Z' })
    expect(now).not.toHaveProperty('claimedBy')
    await pick(`Week: ${weekOf(14, true)}`, 'No week')
    expect(await task(page)).not.toHaveProperty('cycle')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  })

  test('closes a menu first, then the card', async ({ page }) => {
    await open(page)
    await card(page).getByRole('button', { name: 'Priority: High' }).press('Enter')
    await expect(card(page).getByRole('button', { name: 'Urgent' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(card(page).getByRole('button', { name: 'Priority: High' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(card(page)).toHaveCount(0)
  })

  test('stays open when Escape closes a window over it', async ({ page }) => {
    await open(page)
    await card(page).getByRole('button', { name: 'Close' }).focus()
    await page.keyboard.press('/')
    await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Search' })).toHaveCount(0)
    await expect(card(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(card(page)).toHaveCount(0)
  })
})
