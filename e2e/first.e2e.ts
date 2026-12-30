// The first visit: a first task, an agent to do it and its first question, and the page before connecting.
import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

const title = (page: Page) => page.getByRole('heading', { level: 1 })
const fits = (page: Page) => page.evaluate((wide) => document.documentElement.scrollWidth - wide, page.viewportSize()!.width)
type Kind = { rows: { toArray: { key: string, data: Record<string, unknown> }[] }, insert(data: object): void, update(key: string, data: object): void, stored(key: string): void }
/** What an agent does on the board. */
const agent = (page: Page, does: { claims?: boolean, asks?: string, delivers?: boolean }) => page.evaluate(({ claims, asks, delivers }) => {
  const { Task, Ask } = (window as unknown as { board: Record<string, Kind> }).board as Record<'Task' | 'Ask', Kind>
  const task = Task.rows.toArray[0]!.key
  if (claims) Task.update(task, { status: 'Claimed', claimedBy: 'claude' })
  if (asks) Ask.insert({ question: asks, options: ['Yes', 'No'], from: 'claude', task, dateCreated: new Date().toISOString() })
  if (delivers) Task.update(task, { status: 'Review', claimedBy: 'claude' })
}, does)
const TASK = 'Compare three quotes for new windows'

async function begin(page: Page) {
  await page.goto('/?board=empty#/today')
  await expect(title(page)).toHaveText('What would you like off your plate?')
  await page.getByLabel('Your first task').fill(TASK)
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Who should do it?')
  // Hypersona stores the task a moment later, under an address of its own.
  await page.evaluate(() => { const { Task } = (window as unknown as { board: { Task: Kind } }).board; Task.stored(Task.rows.toArray[0]!.key) })
}

for (const [where, use] of [['on a computer', { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false }], ['on a phone', {}]] as const) {
  test.describe(where, () => {
    test.use(use)

    test('leads from a first task to its first question', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      await begin(page)
      await expect(title(page)).toBeFocused()
      await expect(page.getByRole('link', { name: 'Open Hypersona in Claude' })).toHaveAttribute('href', 'https://claude.ai/directory/hypersona')
      await page.getByRole('button', { name: 'ChatGPT' }).click()
      await expect(page.getByText('Waiting for ChatGPT to take the task')).toBeVisible()
      await page.getByRole('button', { name: 'Copy', exact: true }).click()
      await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
      expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(new RegExp(`^Take the task “${TASK}” from my Recall board`))
      // What teaches it the board is open on a computer. On a phone it opens when asked for, as the line is for a computer.
      const extra = page.getByRole('heading', { name: 'In Codex, add the Recall plugin' })
      const line = page.getByText('codex plugin add recall@hypersona')
      if (where === 'on a phone') { await expect(line).toBeHidden(); await extra.click() }
      await expect(line).toBeVisible()
      await page.getByRole('button', { name: 'Copy the line' }).click()
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('codex plugin marketplace add hypersona-org/plugins ; codex plugin marketplace upgrade hypersona ; codex plugin add recall@hypersona')
      expect(await fits(page)).toBe(0)
      await agent(page, { claims: true })
      await expect(title(page)).toHaveText('Claude has your task.')
      await agent(page, { asks: 'Do you want triple glazing? Two of the three quotes offer it.' })
      await expect(title(page)).toHaveText('Claude is on it, and has a question.')
      await expect(page.getByRole('heading', { level: 2, name: 'Do you want triple glazing?' })).toBeVisible()
      expect(await fits(page)).toBe(0)
      await page.getByRole('button', { name: /^Yes/ }).click()
      await expect(page.getByText(/claude gets “Yes”/)).toBeVisible()
      await expect(page.getByRole('region', { name: 'Your day' })).toBeVisible()
      // Undo puts the question back where questions stand from now on.
      await page.getByRole('button', { name: 'Undo' }).click()
      await expect(page.getByRole('region', { name: 'Waiting on you' })).toContainText('Do you want triple glazing?')
    })

    test('fits the smallest phone', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 })
      await begin(page)
      // Until Recall's own letters are there, the device has its own, which can be much wider.
      await page.addStyleTag({ content: ':root { --sans: monospace !important; }' })
      for (const who of ['Claude', 'ChatGPT', 'Cursor', 'Another']) {
        await page.getByRole('button', { name: who, exact: true }).click()
        await page.locator('details').evaluate((extra: HTMLDetailsElement) => { extra.open = true })
        expect(await fits(page), who).toBe(0)
      }
    })

    test('a result without a question leads to its review', async ({ page }) => {
      await begin(page)
      await agent(page, { delivers: true })
      await expect(title(page)).toHaveText('Claude is done.')
      await page.getByRole('button', { name: 'See the result' }).click()
      await expect(title(page)).toHaveText(TASK)
    })

    test('can be left at any time, and started again on an empty board', async ({ page }) => {
      await page.goto('/?board=empty#/today')
      await page.getByRole('button', { name: 'Plan a weekend in Ghent' }).click()
      await expect(page.getByLabel('Your first task')).toHaveValue('Plan a weekend in Ghent')
      // The keys of the board do nothing here.
      await title(page).click()
      await page.keyboard.press('/')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.getByRole('button', { name: 'Look around first' }).filter({ visible: true }).click()
      await expect(page.getByText('Your board is empty. Here is where to start.')).toBeVisible()
      await page.reload()
      await expect(page.getByText('Your board is empty. Here is where to start.')).toBeVisible()
      await page.getByRole('button', { name: /^Hand over a first task/ }).click()
      await expect(title(page)).toHaveText('What would you like off your plate?')
    })

    test('keeps the words of the first task when the board gets something meanwhile', async ({ page }) => {
      await page.goto('/?board=empty#/today')
      await page.getByLabel('Your first task').fill(TASK)
      await page.evaluate(() => (window as unknown as { board: { Update: Kind } }).board.Update.insert({ text: 'Hello', from: 'claude', dateCreated: new Date().toISOString() }))
      await expect(page.getByLabel('Your first task')).toHaveValue(TASK)
      await page.getByRole('button', { name: 'Put it on my board' }).click()
      await expect(title(page)).toHaveText('Who should do it?')
    })

    test('goes on after a reload without showing Today first', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('recall.first https://pod.example/p/sam/storage', '{"task":"https://pod.example/Task/1"}'))
      await page.goto('/?board=slow#/today')
      await expect(page.getByText('Opening your board…')).toBeVisible()
      await expect(page.getByRole('navigation')).toHaveCount(0)
    })

    test('before connecting, says what Recall is and shows it', async ({ page }) => {
      await page.goto('/')
      await expect(title(page)).toHaveText('Your agents’ work, on a board you own.')
      await expect(page.getByRole('button', { name: 'Connect with Hypersona' })).toBeInViewport()
      expect(await page.getByRole('img', { name: /^Recall with the questions/ }).evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBe(2000)
      for (const [name, href] of [['Terms', 'legal/terms'], ['Privacy', 'legal/privacy']] as const) await expect(page.getByRole('link', { name })).toHaveAttribute('href', href)
      expect(await fits(page)).toBe(0)
    })
  })
}
