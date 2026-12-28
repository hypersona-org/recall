// The agents, the lines they follow and what they know: Agents, Lines and Memory.
import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

const title = (page: Page) => page.getByRole('heading', { level: 1 })
const address = (name: string) => encodeURIComponent(`https://pod.example/${name}`)
const MAIL = 'Start a mail with what the customer has to do.'
/** What the board holds of a kind. */
const held = <T>(page: Page, kind: string) => page.evaluate((name) => (window as unknown as { board: Record<string, { rows: { toArray: { data: unknown }[] } }> }).board[name]!.rows.toArray.map((row) => row.data), kind) as Promise<T[]>

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1600, height: 900 }, isMobile: false, hasTouch: false })

  test('a line reads as a path, with how it goes beside it', async ({ page }) => {
    await page.goto('/?board=crew#/lines')
    await expect(title(page)).toHaveText('Fix a reported bug')
    const line = page.getByRole('region', { name: 'Line', exact: true })
    await expect(line.getByRole('heading', { level: 2 }).filter({ visible: true })).toHaveText(['The agent reads this first', 'Then it works like this', 'A result must pass these checks', 'You review every result'])
    await expect(line.getByText('Fix it with the smallest change.')).toBeVisible()
    // An address that would run something is no link.
    await expect(line.getByRole('link', { name: /writing-rules/ })).toHaveAttribute('href', 'https://example.org/writing-rules')
    await expect(line.locator('[href^=javascript]')).toHaveCount(0)
    const goes = page.getByRole('complementary', { name: 'How it goes' })
    await expect(goes.getByText('One approved the first time, one sent back.')).toBeVisible()
    await goes.getByRole('button', { name: /Rounding is off by a cent on some invoices$/ }).click()
    await expect(page.getByRole('dialog', { name: /Rounding is off/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await line.getByRole('link', { name: new RegExp(MAIL) }).click()
    await expect(page.getByRole('complementary', { name: 'This memory' }).getByRole('textbox')).toHaveValue(new RegExp(MAIL))
  })

  test('a line gets a task, which goes to the agent that may take it', async ({ page }) => {
    await page.goto(`/?board=crew#/line/${address('Line/2')}`)
    await expect(title(page)).toHaveText('Write a page')
    await page.getByRole('button', { name: 'Give it a task' }).click()
    const dialog = page.getByRole('dialog', { name: 'New task' })
    await expect(dialog.getByText('It follows the line Write a page')).toBeVisible()
    await dialog.getByLabel('Name').fill('A page about refunds')
    await dialog.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(page.getByRole('complementary', { name: 'How it goes' }).getByText('A page about refunds')).toBeVisible()
    expect((await held<Record<string, unknown>>(page, 'Task')).at(-1)).toMatchObject({ name: 'A page about refunds', line: 'https://pod.example/Line/2', for: 'codex' })
  })

  test('changing a line leads back to it as a new version', async ({ page }) => {
    await page.goto(`/?board=crew#/line/${address('Line/1')}`)
    await page.getByRole('link', { name: 'Change' }).click()
    await expect(title(page)).toHaveText('Fix a reported bug')
    await page.getByLabel('How it is done').fill('1. Ask who reported it.')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText(/^Version 4/)).toBeVisible()
    await expect(page.getByText('Ask who reported it.')).toBeVisible()
  })

  test('agents stand under what they do now, each with a page', async ({ page }) => {
    await page.goto('/?board=crew#/agents')
    const all = page.getByRole('region', { name: 'All agents' })
    await expect(all.getByRole('heading', { level: 3 })).toHaveText(['Working now', 'Waiting on you', 'Quiet'])
    await expect(title(page)).toHaveText('codex')
    await all.getByRole('link', { name: /^claude-code/ }).click()
    await expect(title(page)).toHaveText('claude-code')
    const agent = page.getByRole('region', { name: 'Agent', exact: true })
    await expect(agent.getByText('Comes in through Claude')).toBeVisible()
    await expect(agent.getByRole('definition')).toHaveText(['1', '1 of 2', '2', '2'])
    await agent.getByRole('button', { name: /^Show all/ }).click()
    await expect(agent.getByText('Finished Store the due date with each invoice. You approved it.')).toBeVisible()
    await page.getByRole('button', { name: 'Give it a task' }).click()
    await expect(page.getByRole('button', { name: /Who does it/ })).toContainText('claude-code')
    await page.keyboard.press('Escape')
    await agent.getByRole('link', { name: /^Late invoices/ }).click()
    await expect(title(page)).toHaveText('Late invoices: may the reminder go out after seven days?')
  })

  test('an address with a name or a line nobody has says so', async ({ page }) => {
    await page.goto('/?board=crew#/agents/nobody')
    await expect(title(page)).toHaveText('No agent has this name')
    await page.goto('/?board=crew#/line/gone')
    await expect(title(page)).toHaveText('This line is not there any more')
  })

  test('a memory is changed in place', async ({ page }) => {
    await page.goto('/?board=crew#/memory')
    await expect(page.getByRole('region', { name: 'All memories' }).getByRole('heading', { level: 2 })).toHaveText(['How you like things done 2', 'People 1', 'Projects 1', 'Facts 1', 'Everything else 1'])
    await page.getByRole('link', { name: /^Noor pays/ }).click()
    const one = page.getByRole('complementary', { name: 'This memory' })
    await expect(one.getByRole('button', { name: 'Save' })).toBeDisabled()
    await one.getByRole('textbox').fill('Noor pays every invoice of the studio.')
    // What is typed stays while another memory is looked at.
    await page.getByRole('link', { name: /^The shop opens/ }).click()
    await expect(one.getByRole('textbox')).toHaveValue('The shop opens on a Monday.')
    await page.getByRole('link', { name: /^Noor pays/ }).click()
    await expect(one.getByRole('textbox')).toHaveValue('Noor pays every invoice of the studio.')
    await one.getByLabel('Kind').selectOption('Facts')
    await one.getByRole('button', { name: 'Save' }).click()
    await expect(one.getByRole('status')).toHaveText('Saved. Every agent reads the new words.')
    expect((await held<Record<string, unknown>>(page, 'Memory'))[2]).toMatchObject({ body: 'Noor pays every invoice of the studio.', kind: 'Fact', about: 'Noor', writer: 'claude-code' })
    await page.keyboard.press('Escape')
    await expect(one).toHaveCount(0)
    await expect(page.getByRole('link', { name: /^Noor pays every/ })).toBeFocused()
  })

  test('a memory is forgotten after a moment, and comes back with Undo', async ({ page }) => {
    const start = new Date('2026-02-03T11:00:00')
    await page.clock.install({ time: start })
    await page.goto(`/?board=crew#/memory/${address('Memory/2')}`)
    await expect(page.getByRole('button', { name: 'Forget this' })).toBeVisible()
    await page.clock.pauseAt(new Date(start.getTime() + 60_000))
    const row = page.getByRole('link', { name: new RegExp(`^${MAIL}`) })
    await page.getByRole('button', { name: 'Forget this' }).click()
    await expect(row).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: `Forgotten: “${MAIL}”` })).toBeVisible()
    await page.getByRole('button', { name: /^Undo/ }).click()
    await expect(row).toBeVisible()
    await expect(page.getByRole('complementary', { name: 'This memory' })).toBeVisible()
    expect(await held(page, 'Memory')).toHaveLength(6)
    await page.getByRole('button', { name: 'Forget this' }).click()
    await page.clock.runFor(9000)
    await expect(page.getByRole('button', { name: /^Undo/ })).toHaveCount(0)
    await expect(row).toHaveCount(0)
    expect(await held(page, 'Memory')).toHaveLength(5)
  })

  test('a memory stays forgotten when the page is loaded again right away', async ({ page }) => {
    await page.goto(`/?board=crew#/memory/${address('Memory/2')}`)
    await page.getByRole('button', { name: 'Forget this' }).click()
    await page.reload()
    await expect(page.getByRole('link', { name: /^Noor pays/ })).toBeVisible()
    await expect(page.getByRole('link', { name: new RegExp(`^${MAIL}`) })).toHaveCount(0)
    await expect.poll(async () => (await held(page, 'Memory')).length).toBe(5)
  })

  for (const width of [1920, 1440, 1100, 820]) {
    test(`fits a window of ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/?board=crew#/today')
      for (const hash of ['lines', `line/${address('Line/1')}`, `line/${address('Line/1')}?change`, 'agents', 'agents/claude-code', 'memory', `memory/${address('Memory/2')}`]) {
        await page.evaluate((to) => { location.hash = to }, `#/${hash}`)
        await expect(title(page), hash).toHaveCount(1)
        expect(await page.evaluate((wide) => document.documentElement.scrollWidth - wide, page.viewportSize()!.width), hash).toBeLessThanOrEqual(0)
      }
    })
  }
})

test.describe('on a phone', () => {
  test('the list and what is open are two pages', async ({ page }) => {
    await page.goto('/?board=crew#/lines')
    await expect(title(page)).toHaveText('Lines')
    await page.getByRole('link', { name: /^Write a page/ }).tap()
    await expect(title(page)).toHaveText('Write a page')
    await expect(page.getByRole('heading', { name: 'How it goes' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to lines' }).tap()
    await expect(title(page)).toHaveText('Lines')
    await page.goto('/?board=crew#/agents')
    await expect(page.getByRole('link', { name: 'How to connect another agent' })).toBeVisible()
    await page.getByRole('link', { name: /^codex/ }).tap()
    await expect(title(page)).toHaveText('codex')
    await page.getByRole('link', { name: 'Back to agents' }).tap()
    await expect(title(page)).toHaveText('Agents')
  })

  test('a memory has a page of its own, and Forget leads back to the list', async ({ page }) => {
    await page.goto('/?board=crew#/memory')
    await page.getByRole('link', { name: /^Noor pays/ }).tap()
    await expect(title(page)).toHaveText('This memory')
    await expect(page.getByRole('link', { name: /^The shop opens/ })).toBeHidden()
    await page.getByRole('button', { name: 'Forget this' }).tap()
    await expect(title(page)).toHaveText('Memory')
    await expect(page.getByRole('link', { name: /^Noor pays/ })).toHaveCount(0)
    await page.getByRole('button', { name: /^Undo/ }).tap()
    await expect(title(page)).toHaveText('This memory')
  })
})
