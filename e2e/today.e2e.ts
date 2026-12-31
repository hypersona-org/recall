import { expect, test } from '@playwright/test'

test.describe('Today', () => {
  test('an empty board starts with three first steps, and shows the day once something is on it', async ({ page }) => {
    await page.goto('/?board=empty#/today')
    await page.getByRole('button', { name: 'Look around first' }).filter({ visible: true }).tap()
    await expect(page.getByText('Your board is empty. Here is where to start.')).toBeVisible()
    await expect(page.getByRole('button', { name: /Hand over a first task/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /Start a project/ })).toBeVisible()
    await expect(page.getByText('Due today')).toHaveCount(0)

    await page.getByRole('button', { name: /Add a memory/ }).tap()
    await page.getByLabel('What agents should know').fill('Prefers trains over planes')
    await page.getByRole('button', { name: 'Add', exact: true }).tap()
    await expect(page.getByText('A free day')).toBeVisible()
    await expect(page.getByRole('button', { name: /Start a project/ })).toHaveCount(0)
  })

  test('a free day offers to add a task', async ({ page }) => {
    await page.goto('/?board=busy#/today')
    await expect(page.getByText('A free day')).toBeVisible()
    await page.getByRole('button', { name: 'Add a task' }).tap()
    await expect(page.getByRole('dialog', { name: 'New task' })).toBeVisible()
  })

  test('a board that is still being read is not called empty', async ({ page }) => {
    await page.goto('/?board=slow#/today')
    await expect(page.getByText('Opening your board…')).toBeVisible()
    await expect(page.getByText('What would you like off your plate?')).toHaveCount(0)
    await expect(page.getByText('A free day')).toHaveCount(0)
  })

  test('does not say that nothing waits before the answers were read', async ({ page }) => {
    await page.goto('/?board=half#/today')
    const waits = page.getByRole('region', { name: 'Waiting on you' })
    await expect(waits.locator('.line')).toHaveCount(2)
    // No result to review is left, and which questions are open is not known yet.
    await page.evaluate(() => {
      type Kept = { rows: { toArray: { key: string, data: { status: string } }[] }, update(key: string, patch: object): void }
      const tasks = (window as unknown as { board: { Task: Kept } }).board.Task
      tasks.rows.toArray.filter((row) => row.data.status === 'Review').forEach((row) => tasks.update(row.key, { status: 'Done' }))
    })
    await expect(waits.locator('.line')).toHaveCount(0)
    await expect(page.getByText('Opening your board…')).toBeVisible()
    await expect(page.getByText('Nothing waits for you.')).toHaveCount(0)
    await expect(page.getByText('You hear from an agent here when it needs you.')).toHaveCount(0)
    await page.evaluate(() => (window as unknown as { board: { Answer: { arrive(): void } } }).board.Answer.arrive())
    await expect(waits.locator('.line')).toHaveCount(4)
    await expect(page.getByText(/^Four things wait for you\./)).toBeVisible()
  })

  test('shows what waits, the day by the hour and what the agents did', async ({ page }) => {
    await page.clock.setFixedTime(new Date(new Date().setHours(11, 57, 0, 0)))
    await page.goto('/?board=results#/today')
    await expect(page.getByText('Six things wait for you. Two of them hold up other work.')).toBeVisible()
    const waits = page.getByRole('region', { name: 'Waiting on you' })
    await expect(waits.locator('.name')).toHaveText([/^Late invoices/, /^Rounding is off/, /^May the shop/, /^Have you called/, /^Studio move/, /^Rewrite the delivery page/])
    await expect(waits.locator('.line').nth(1)).toContainText('claude-code · a result to review · 1 task waits')
    const day = page.getByRole('region', { name: 'Your day' })
    await expect(day.locator('.box')).toHaveText([/Call with the accountant\s*10:00 to 10:45/, /Lunch with Noor\s*12:30 to 13:30 · Café Central/, /Read the pricing page\s*Due today/])
    // The hour under the time it is now gives way.
    await expect(day.locator('.now')).toHaveText('11:57')
    await expect(day.getByText('12:00')).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Since yesterday evening' })).toContainText('Working now')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)

    await day.getByRole('checkbox', { name: /Pay the hosting bill/ }).tap()
    await expect(day.getByRole('checkbox', { name: /Pay the hosting bill/ })).toBeChecked()
    await day.getByRole('button', { name: /Read the pricing page/ }).tap()
    await expect(page.getByRole('dialog', { name: 'Read the pricing page' })).toBeVisible()
    await page.keyboard.press('Escape')
    await waits.getByRole('link', { name: /^Rounding is off/ }).tap()
    await expect(page.getByRole('region', { name: 'Result', exact: true }).getByRole('heading', { level: 1 })).toHaveText('Rounding is off by a cent on some invoices')
  })

  test('puts a whole day above the hours, and gives a box to tick only for what is the person’s own', async ({ page }) => {
    await page.clock.setFixedTime(new Date(new Date().setHours(11, 57, 0, 0)))
    await page.goto('/?board=results#/today')
    const day = page.getByRole('region', { name: 'Your day' })
    await expect(day.locator('.box')).toHaveCount(3)
    const height = (await day.locator('.plan').boundingBox())!.height
    const review = await page.evaluate(() => {
      const { board } = window as unknown as { board: Record<string, { insert(data: object): { key: string } }> }
      const midnight = (days: number) => { const at = new Date(); at.setDate(at.getDate() + days); at.setHours(0, 0, 0, 0); return at }
      const due = `${midnight(0).toLocaleDateString('sv')}T00:00:00Z`
      const task = { from: 'you', claimedBy: 'codex', dateCreated: new Date().toISOString(), due }
      board.Event!.insert({ summary: 'Trade fair', start: midnight(-1).toISOString(), end: midnight(1).toISOString(), location: 'Ghent' })
      board.Task!.insert({ ...task, name: 'Order the badges', status: 'Claimed' })
      return board.Task!.insert({ ...task, name: 'Write the invitation', status: 'Review' }).key
    })
    await expect(day.locator('.whole')).toHaveText(/Trade fair\s*All day · Ghent/)
    await expect(day.locator('.box')).toHaveCount(3)
    expect((await day.locator('.plan').boundingBox())!.height).toBe(height)
    await expect(day.getByRole('checkbox')).toHaveCount(1)
    await expect(day.getByRole('button', { name: /Order the badges\s*codex works on it/ })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
    // A finished task that nobody had, with a question still open, has no name to give.
    await page.evaluate(() => {
      const { board } = window as unknown as { board: Record<string, { insert(data: object): { key: string } }> }
      const dateCreated = new Date().toISOString()
      const { key } = board.Task!.insert({ name: 'Book the stand', status: 'Done', from: 'you', dateCreated, due: `${new Date().toLocaleDateString('sv')}T00:00:00Z` })
      board.Ask!.insert({ question: 'Which stand?', from: 'codex', task: key, dateCreated })
    })
    await expect(day.getByRole('button', { name: /^Book the stand/ })).toHaveText(/^\s*Book the stand\s*Done\s*$/)
    await day.getByRole('button', { name: /Write the invitation\s*Waits for your review/ }).tap()
    await expect(page.getByRole('dialog', { name: 'Write the invitation' })).toBeVisible()
    expect(await page.evaluate((key) => (window as unknown as { board: { Task: { rows: { get(key: string): { data: { status: string } } } } } }).board.Task.rows.get(key).data.status, review)).toBe('Review')
  })

  test('a tick can be taken back, and the task is with who had it', async ({ page }) => {
    await page.goto('/?board=results#/today')
    const key = await page.evaluate(() => {
      const { board } = window as unknown as { board: Record<string, { insert(data: object): { key: string } }> }
      return board.Task!.insert({ name: 'Call the printer', status: 'Claimed', claimedBy: 'you', from: 'you', dateCreated: new Date().toISOString(), due: `${new Date().toLocaleDateString('sv')}T00:00:00Z` }).key
    })
    const status = () => page.evaluate((key) => (window as unknown as { board: { Task: { rows: { get(key: string): { data: { status: string } } } } } }).board.Task.rows.get(key).data.status, key)
    const box = page.getByRole('checkbox', { name: /Call the printer/ })
    await box.check()
    expect(await status()).toBe('Done')
    await box.uncheck()
    expect(await status()).toBe('Claimed')
  })
})
