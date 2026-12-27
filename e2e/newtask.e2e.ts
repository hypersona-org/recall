// The form for a new task, on a computer and on a phone.
import { expect, test, type Page } from '@playwright/test'

interface Kept { board: Record<string, { rows: { toArray: { data: Record<string, unknown> }[] } }> }
const made = (page: Page) => page.evaluate(() => (window as unknown as Kept).board.Task!.rows.toArray.at(-1)!.data)
const form = (page: Page) => page.getByRole('dialog', { name: 'New task' })
async function open(page: Page, board = 'sorted') {
  await page.goto(`/?board=${board}#/tasks`)
  await page.getByRole('button', { name: '＋ New' }).click()
  await page.getByRole('menuitem', { name: /^✓ ?Task/ }).click()
  await expect(form(page)).toBeVisible()
}
async function choose(page: Page, chip: string | RegExp, option: string) {
  await form(page).getByRole('button', { name: chip }).click()
  const menu = form(page).locator('.options')
  const box = (await menu.boundingBox())!
  const size = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(size.width)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(size.height)
  await menu.getByRole('button', { name: option }).click()
}

for (const [device, size] of [['computer', { width: 1440, height: 900 }], ['low window', { width: 1280, height: 640 }], ['phone', { width: 390, height: 844 }]] as const) {
  test.describe(`a new task on a ${device}`, () => {
    test.use({ viewport: size })

    test('takes its details from chips and gets the next number', async ({ page }) => {
      await open(page)
      await form(page).getByLabel('Name').fill('Send a thank-you when an invoice is paid')
      await form(page).getByLabel('Description').fill('The customer reads it **once**.')
      await choose(page, /^Project/, 'Invoices app')
      await choose(page, /^Who does it/, 'codex')
      await choose(page, /^Priority/, 'High')
      await choose(page, /^Cycle/, 'Cycle 14')
      await choose(page, /^Label/, 'Payments')
      await form(page).getByRole('button', { name: 'Due date' }).click()
      await form(page).locator('input[type=date]').fill('2027-01-08')
      await page.keyboard.press('Escape')
      await expect(form(page)).toBeVisible()
      await expect(form(page).getByRole('button', { name: 'Due date: 8 Jan' })).toBeVisible()
      await form(page).getByRole('button', { name: 'Add', exact: true }).click()
      await expect(form(page)).toBeHidden()
      await expect(page.getByText('Send a thank-you when an invoice is paid')).toBeVisible()
      await expect(page.getByText('HYP-236').filter({ visible: true }).first()).toBeVisible()
      expect(await made(page)).toMatchObject({
        name: 'Send a thank-you when an invoice is paid', description: 'The customer reads it **once**.', status: 'Open', from: 'you', number: 236,
        project: 'https://pod.example/Project/1', for: 'codex', priority: 'High', cycle: 'https://pod.example/Cycle/14', labels: ['https://pod.example/Label/4'], due: '2027-01-08T00:00:00.000Z',
      })
    })
  })
}

test('starts in the cycle that runs now, and leaves out what a board does not have', async ({ page }) => {
  await open(page)
  await form(page).getByLabel('Name').fill('One')
  await form(page).getByRole('button', { name: 'Add', exact: true }).click()
  await expect.poll(() => made(page)).toMatchObject({ name: 'One', number: 236, cycle: 'https://pod.example/Cycle/13', priority: 'Medium' })
  await open(page, 'busy')
  await expect(form(page).getByRole('button', { name: /^Cycle|^Label/ })).toHaveCount(0)
  await form(page).getByLabel('Name').fill('Two')
  await form(page).getByRole('button', { name: 'Add', exact: true }).click()
  await expect(form(page)).toBeHidden()
  expect(await made(page)).not.toHaveProperty('number')
})

test('only closes a menu with a tap beside it on a phone, and does not add the task', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await form(page).getByLabel('Name').fill('Half written')
  await form(page).getByRole('button', { name: /^Priority/ }).click()
  await page.mouse.click(195, 30)
  await expect(form(page).locator('.options')).toHaveCount(0)
  await expect(form(page).getByLabel('Name')).toHaveValue('Half written')
  await form(page).getByRole('button', { name: /^Priority/ }).click()
  await form(page).getByRole('button', { name: 'Cancel' }).click({ force: true })
  await expect(form(page)).toBeVisible()
})
