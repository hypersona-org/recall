// The agents, the lines they follow and what they know: Agents, Lines and Memory.
import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

const title = (page: Page) => page.getByRole('heading', { level: 1 })
const address = (name: string) => encodeURIComponent(`https://pod.example/${name}`)
const MAIL = 'Start a mail with what the customer has to do.'
type Kept = { rows: { toArray: { key: string, data: unknown }[] }, update(key: string, data: unknown): void, stored(key: string): void }
/** Somebody else changes a row, such as an agent. */
const change = (page: Page, kind: string, name: string, data: unknown) => page.evaluate(([kind, key, data]) => (window as unknown as { board: Record<string, Kept> }).board[kind as string]!.update(key as string, data), [kind, decodeURIComponent(address(name)), data])
/** Something new comes on the board. */
const put = (page: Page, kind: string, data: object) => page.evaluate(([kind, data]) => { (window as unknown as { board: Record<string, { insert(data: object): void }> }).board[kind as string]!.insert(data as object) }, [kind, data] as const)
const now = () => new Date().toISOString()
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

  test('adding an agent goes on to its page when it does its first thing', async ({ page }) => {
    await page.goto('/?board=crew#/agents')
    await page.getByRole('link', { name: 'Add', exact: true }).click()
    await expect(title(page)).toHaveText('Which agent shall we add?')
    await page.getByRole('button', { name: 'Cursor', exact: true }).click()
    await expect(page.getByText('npx skills add hypersona-org/recall')).toBeVisible()
    await expect(page.getByText(/^Look at my Recall board in Hypersona/)).toBeVisible()
    await change(page, 'Task', 'Task/1', { claimedBy: 'claude-code' })
    await expect(page.getByText('Waiting for Cursor to come on your board')).toBeVisible()
    await put(page, 'Update', { text: 'Hello', from: 'cursor', dateCreated: now() })
    await expect(title(page)).toHaveText('cursor')
  })

  test('an agent that was given a task before comes when it does its first thing', async ({ page }) => {
    await page.goto('/?board=crew#/agents')
    await put(page, 'Task', { name: 'Tidy the photos', status: 'Open', from: 'you', for: 'newbie', dateCreated: now() })
    await expect(page.getByRole('link', { name: /^newbie/ })).toBeVisible()
    await page.getByRole('link', { name: 'Add', exact: true }).click()
    await expect(title(page)).toHaveText('Which agent shall we add?')
    await put(page, 'Update', { text: 'Hello', from: 'newbie', dateCreated: now() })
    await expect(title(page)).toHaveText('newbie')
  })

  test('naming an agent while the steps are open does not mean that it came', async ({ page }) => {
    await page.goto('/?board=crew#/agents/%2B')
    await expect(title(page)).toHaveText('Which agent shall we add?')
    await put(page, 'Task', { name: 'Tidy the photos', status: 'Open', from: 'you', for: 'asked', dateCreated: now() })
    await put(page, 'Update', { text: 'Could you look?', from: 'you', to: 'told', dateCreated: now() })
    await put(page, 'Line', { name: 'Sort the post', review: 'NoReview', from: 'you', agents: ['listed'], dateCreated: now() })
    for (const name of ['asked', 'told', 'listed']) await expect(page.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible()
    await expect(title(page)).toHaveText('Which agent shall we add?')
  })

  test('what agents did before this device caught up does not count as a new one', async ({ page }) => {
    /** Whether the updates were read since the page opened. */
    const read = (fresh: boolean) => page.evaluate((fresh) => { (window as unknown as { board: { Update: { fresh: boolean } } }).board.Update.fresh = fresh }, fresh)
    await page.goto('/?board=crew#/agents')
    await expect(page.getByRole('link', { name: /^claude-code/ })).toBeVisible()
    await read(false)
    await page.getByRole('link', { name: 'Add', exact: true }).click()
    await expect(title(page)).toHaveText('Which agent shall we add?')
    await put(page, 'Update', { text: 'From yesterday', from: 'older', dateCreated: new Date(Date.now() - 86_400_000).toISOString() })
    await expect(page.getByRole('link', { name: /^older/ })).toBeVisible()
    await read(true)
    await page.waitForTimeout(600) // The steps look every quarter of a second.
    await expect(title(page)).toHaveText('Which agent shall we add?')
    await put(page, 'Update', { text: 'Hello', from: 'cursor', dateCreated: now() })
    await expect(title(page)).toHaveText('cursor')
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

  test('a memory that changed after it was forgotten stays, and says so', async ({ page }) => {
    const start = new Date('2026-02-03T11:00:00')
    await page.clock.install({ time: start })
    await page.goto(`/?board=crew#/memory/${address('Memory/2')}`)
    await expect(page.getByRole('button', { name: 'Forget this' })).toBeVisible()
    await page.clock.pauseAt(new Date(start.getTime() + 60_000))
    await page.getByRole('button', { name: 'Forget this' }).click()
    // The page leaves the memory a moment later. Until then the message would count as seen.
    await expect(page.getByText('The memory you wanted to open is not there any more.')).toHaveCount(0)
    await change(page, 'Memory', 'Memory/2', { body: 'Start a mail with the name of the customer.' })
    await page.clock.runFor(9000)
    expect(await held(page, 'Memory')).toHaveLength(6)
    const says = page.getByRole('status').filter({ hasText: `Not forgotten, because it changed: “${MAIL}”` })
    await expect(says).toBeVisible()
    await expect(page.getByRole('link', { name: /^Start a mail with the name/ })).toBeVisible()
    await says.getByRole('link', { name: 'See' }).click()
    await expect(page.getByRole('textbox')).toHaveValue('Start a mail with the name of the customer.')
    await expect(page.getByText('You forgot this, but it changed before it was deleted.')).toBeVisible()
    await expect(says).toHaveCount(0)
    await page.getByRole('button', { name: 'Forget this' }).click()
    await page.clock.runFor(9000)
    expect(await held(page, 'Memory')).toHaveLength(5)
  })

  for (const { how, data, says, note } of [
    { how: 'conflict', data: { body: 'Start with the name.' }, says: 'Not forgotten, because it changed: “Start with the name.”', note: 'it changed before it was deleted' },
    { how: 'failure', data: {}, says: `Hypersona did not delete this memory: “${MAIL}”`, note: 'Hypersona did not delete it' },
  ]) {
    test(`a memory that Hypersona keeps says so (${how})`, async ({ page }) => {
      const start = new Date('2026-02-03T11:00:00')
      await page.clock.install({ time: start })
      await page.goto(`/?board=crew#/memory/${address('Memory/2')}`)
      await expect(page.getByRole('button', { name: 'Forget this' })).toBeVisible()
      await page.clock.pauseAt(new Date(start.getTime() + 60_000))
      await page.evaluate(([how, data]) => (window as unknown as { board: Record<string, { refuse(how: unknown, data: unknown): void }> }).board.Memory!.refuse(how, data), [how, data])
      await page.getByRole('button', { name: 'Forget this' }).click()
      // The page leaves the memory a moment later. Until then the message would count as seen.
      await expect(page.getByText('The memory you wanted to open is not there any more.')).toHaveCount(0)
      await page.clock.runFor(12_000)
      const bar = page.getByRole('status').filter({ hasText: says })
      await expect(bar).toBeVisible()
      await bar.getByRole('link', { name: 'See' }).click()
      await expect(page.getByText(note)).toBeVisible()
      await expect(bar).toHaveCount(0)
      expect(await held(page, 'Memory')).toHaveLength(6)
      // Seen once, it is not told again, here or on another page.
      expect(await page.evaluate((key) => {
        const { Memory } = (window as unknown as { board: Record<string, Record<'conflict' | 'failure', (key: string) => unknown>> }).board
        return [Memory!.conflict(key), Memory!.failure(key)]
      }, decodeURIComponent(address('Memory/2')))).toEqual([undefined, undefined])
    })
  }

  test('what is typed in a new memory stays when Hypersona stores it, with the keyboard in it', async ({ page }) => {
    await page.goto(`/?board=crew#/memory/${address('Memory/3')}`)
    const box = page.getByRole('complementary', { name: 'This memory' }).getByRole('textbox')
    await box.fill('Noor pays, but')
    const stored = (key: string) => page.evaluate((key) => (window as unknown as { board: Record<string, Kept> }).board.Memory!.stored(key), key)
    await stored('https://pod.example/Memory/3')
    await expect(page.locator('[data-memory$="Memory/3-stored"]')).toHaveCount(1)
    await expect(box).toBeFocused()
    await page.keyboard.type(' not in May.')
    await expect(box).toHaveValue('Noor pays, but not in May.')
    // Also when it is stored while another one is open.
    await page.getByRole('link', { name: /^The shop opens/ }).click()
    await expect(box).toHaveValue('The shop opens on a Monday.')
    await box.fill('The shop opens on a Friday.')
    await page.getByRole('link', { name: /^Noor pays/ }).click()
    await expect(box).toHaveValue('Noor pays, but not in May.')
    await stored('https://pod.example/Memory/4')
    await page.getByRole('link', { name: /^The shop opens/ }).click()
    await expect(box).toHaveValue('The shop opens on a Friday.')
    await page.getByRole('button', { name: 'Save' }).click()
    expect((await held<{ body: string }>(page, 'Memory')).map((one) => one.body)).toContain('The shop opens on a Friday.')
  })

  test('a memory that changes while the person types says so', async ({ page }) => {
    await page.goto(`/?board=crew#/memory/${address('Memory/3')}`)
    const one = page.getByRole('complementary', { name: 'This memory' })
    await one.getByRole('textbox').fill('Noor pays, but not in May.')
    await expect(one.getByText('It changed while you were typing.')).toHaveCount(0)
    await change(page, 'Memory', 'Memory/3', { body: 'Noor pays every invoice.' })
    await expect(one.getByText('It changed while you were typing. It now says: “Noor pays every invoice.”')).toBeVisible()
    await expect(one.getByRole('textbox')).toHaveValue('Noor pays, but not in May.')
    await one.getByRole('button', { name: 'Cancel' }).click()
    await expect(one.getByRole('textbox')).toHaveValue('Noor pays every invoice.')
    await expect(one.getByText('It changed while you were typing.')).toHaveCount(0)
  })

  test('a line says when something it uses is not there any more, and keeps its page as wide as the window', async ({ page }) => {
    await page.route('https://app.hypersona.org/p/**', (route) => route.fulfill({ status: 404 }))
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto(`/?board=crew#/line/${address('Line/1')}`)
    await change(page, 'Line', 'Line/1', { context: ['https://app.hypersona.org/p/one/r/two'], checks: ['a'.repeat(200)] })
    await expect(page.getByText('Not found, or not open to Recall')).toBeVisible()
    const cut = () => page.evaluate(() => [...document.querySelectorAll('main *')].filter((one) => one.getBoundingClientRect().right > innerWidth + 1).length)
    expect(await cut()).toBe(0)
    await page.goto(`/?board=crew#/line/${address('Line/1')}?change`)
    await expect(title(page)).toBeVisible()
    await change(page, 'Line', 'Line/1', { checks: ['a'.repeat(200)] })
    expect(await cut()).toBe(0)
  })

  for (const width of [1920, 1440, 1100, 820]) {
    test(`fits a window of ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/?board=crew#/today')
      for (const hash of ['lines', `line/${address('Line/1')}`, `line/${address('Line/1')}?change`, 'agents', 'agents/%2B', 'agents/claude-code', 'memory', `memory/${address('Memory/2')}`]) {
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
    await page.getByRole('link', { name: 'How to connect another agent' }).tap()
    await expect(title(page)).toHaveText('Which agent shall we add?')
    await page.getByRole('link', { name: 'Back to agents' }).tap()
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
