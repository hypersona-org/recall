import { expect, test, type Page } from '@playwright/test'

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
    const links = card(page).getByRole('region', { name: 'Linked' })
    await expect(links.getByRole('button')).toHaveText([/Waits for\s*HYP-198/, /Holds up\s*HYP-231/, /Related\s*HYP-221/])
    // The address that is no web page is left out.
    await expect(links.getByRole('link')).toHaveText([/Pull request\s*#48\s*Open on GitHub/])
    await links.getByRole('button', { name: /Related/ }).click()
    await expect(page.getByRole('dialog', { name: 'Rounding is off by a cent on some invoices' })).toBeVisible()
    // The link is written on the other task only.
    await expect(card(page).getByRole('region', { name: 'Linked' }).getByRole('button')).toHaveText([/Related\s*HYP-214/])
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
    await pick('Cycle: Cycle 13', 'Cycle 14')
    await pick('Add a label or a date', 'Docs')
    await pick('Label: Payments', 'Payments')
    await pick('Who does it: claude-code', 'codex')
    await card(page).getByRole('button', { name: 'Add a label or a date' }).click()
    await card(page).getByLabel('Due date').fill('2027-02-03')
    await expect(card(page).getByRole('button', { name: 'Due date: 3 Feb' })).toBeVisible()
    const now = await task(page)
    expect(now).toMatchObject({ priority: 'Low', cycle: 'https://pod.example/Cycle/14', labels: ['https://pod.example/Label/3'], for: 'codex', status: 'Open', due: '2027-02-03T00:00:00.000Z' })
    expect(now).not.toHaveProperty('claimedBy')
    await pick('Cycle: Cycle 14', 'No cycle')
    expect(await task(page)).not.toHaveProperty('cycle')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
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
})
