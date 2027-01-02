import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

/** What the board holds of a task, as Recall wrote it. */
const stored = (page: Page, name: string) => page.evaluate((wanted) => {
  const { board } = window as unknown as { board: Record<string, { rows: { toArray: { data: Record<string, unknown> }[] } }> }
  return board.Task!.rows.toArray.find((row) => row.data.name === wanted)?.data
}, name)
const sheet = (page: Page, name: string) => page.getByRole('dialog', { name })

/** The four counts of a row on a phone. */
const counts = (page: Page, row: string) => page.getByRole('group', { name: `${row}, by status` })
const row = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const cell = (page: Page, name: string, status: string) => row(page, name).getByRole('group', { name: status, exact: true })
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
/** The board with projects, milestones, areas and weeks is made for this moment. */
const openRows = async (page: Page, hash = '#/board') => {
  await page.clock.setFixedTime(new Date('2027-01-07T10:00:00Z'))
  await page.goto(`/?board=rows${hash}`)
}

const at = (kind: string, n: number) => `https://pod.example/${kind}/${n}`
/** Puts a task on the made-up board, as another device would. */
const add = (page: Page, name: string, data: Record<string, unknown>) => page.evaluate((said) => {
  (window as unknown as { board: { Task: { insert(data: unknown): unknown } } }).board.Task.insert(said)
}, { name, status: 'Open', from: 'codex', dateCreated: '2026-12-10T09:00:00.000Z', ...data })
const rowsBy = async (page: Page, name: RegExp) => { await page.getByRole('button', { name: /^Rows:/ }).click(); await page.getByRole('menuitemradio', { name }).click() }

test.describe('on a phone', () => {
  test('each project has its counts, and a press on one shows those tasks', async ({ page }) => {
    await openRows(page)
    await expect(counts(page, 'Shop opens').getByRole('button')).toHaveText([/^4\s*To do$/, /^3\s*Working$/, /^1\s*In review$/, /^3\s*Done$/])
    await expect(page.locator('.tcard')).toHaveCount(0)
    for (const button of await counts(page, 'Shop opens').getByRole('button').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await counts(page, 'Shop opens').getByRole('button', { name: /Working$/ }).tap()
    await expect(page.locator('.tcard .name')).toHaveCount(3)
    await expect(page.locator('.tcard').first()).toContainText(/HYP-5.*Mail everyone on the list.*Question 41 to you/s)
    await fits(page)
    await counts(page, 'Shop opens').getByRole('button', { name: /Working$/ }).tap()
    await expect(page.locator('.tcard')).toHaveCount(0)
    // An area is one line until it is opened.
    await page.getByRole('button', { name: /^Server\s*2 open, 1 done/ }).tap()
    await expect(counts(page, 'Server')).toBeVisible()
  })

  test('the open card moves it to Working and Done, to Backlog and back to anyone', async ({ page }) => {
    await page.goto('/?board=busy#/board')
    await counts(page, 'Garden planner app').getByRole('button', { name: /To do$/ }).tap()
    await page.getByRole('button', { name: 'Order the seed catalogue' }).tap()
    const status = sheet(page, 'Order the seed catalogue').getByRole('group', { name: 'Status' })
    await expect(status.getByRole('button', { name: 'To do' })).toHaveAttribute('aria-pressed', 'true')
    for (const button of await status.getByRole('button').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)

    await status.getByRole('button', { name: 'Working' }).tap()
    await expect(status.getByRole('button', { name: 'Working' })).toHaveAttribute('aria-pressed', 'true')
    expect(await stored(page, 'Order the seed catalogue')).toMatchObject({ status: 'Claimed', claimedBy: 'you' })

    await status.getByRole('button', { name: 'Done' }).tap()
    expect(await stored(page, 'Order the seed catalogue')).toMatchObject({ status: 'Done', claimedBy: 'you' })

    await status.getByRole('button', { name: 'Backlog' }).tap()
    expect(await stored(page, 'Order the seed catalogue')).toMatchObject({ status: 'Open', readiness: 'Backlog' })
    await sheet(page, 'Order the seed catalogue').getByRole('button', { name: /^Put on hold/ }).tap()
    expect(await stored(page, 'Order the seed catalogue')).toMatchObject({ onHold: true, readiness: 'Backlog' })
    await sheet(page, 'Order the seed catalogue').getByRole('button', { name: 'Take off hold' }).tap()
    expect(await stored(page, 'Order the seed catalogue')).not.toHaveProperty('onHold')

    await status.getByRole('button', { name: 'To do' }).tap()
    const open = await stored(page, 'Order the seed catalogue')
    expect(open).toMatchObject({ status: 'Open' })
    for (const field of ['claimedBy', 'readiness', 'onHold']) expect(open).not.toHaveProperty(field)
  })

  test('pressing the status it has leaves the agent that works on it', async ({ page }) => {
    await page.goto('/?board=busy#/board')
    await counts(page, 'No project').getByRole('button', { name: /Working$/ }).tap()
    await page.getByRole('button', { name: 'Compare three quotes' }).tap()
    const before = await stored(page, 'Compare three quotes')
    await sheet(page, 'Compare three quotes').getByRole('button', { name: 'Working' }).tap()
    expect(await stored(page, 'Compare three quotes')).toEqual(before)
    expect(before).toMatchObject({ claimedBy: 'claude' })
  })

  test('a result to review has no status to press', async ({ page }) => {
    await page.goto('/?board=busy#/board')
    await counts(page, 'No project').getByRole('button', { name: /In review$/ }).tap()
    await page.getByRole('button', { name: 'Add frost dates' }).tap()
    await expect(sheet(page, 'Add frost dates')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Status', exact: true })).toHaveCount(0)
  })
})

test.describe('on a desktop', () => {
  test.use({ viewport: { width: 1440, height: 960 }, isMobile: false, hasTouch: false })

  test('a row for each project says when it ends and what comes next, and the areas come after', async ({ page }) => {
    await openRows(page)
    await expect(page.locator('.heads h2')).toHaveText([/^To do\s*7$/, /^Working\s*5$/, /^In review\s*1$/, /^Done\s*5$/])
    await expect(page.locator('.nm a')).toHaveText(['Invoices without typing', 'Shop opens', 'Server'])
    await expect(row(page, 'Shop opens').locator('header')).toContainText(/1 to 5 Feb.*Ready to show on 15 Jan/s)
    // What waits for the person stands first, and what it waits for is on the card.
    await expect(cell(page, 'Shop opens', 'To do').locator('.tcard').first()).toContainText('Question 42 to you')
    await expect(cell(page, 'Invoices without typing', 'Working').locator('.tcard')).toContainText('Late, it was due 5 January')
    await cell(page, 'Shop opens', 'To do').getByRole('button', { name: '2 more' }).click()
    await expect(cell(page, 'Shop opens', 'To do').locator('.tcard')).toHaveCount(4)
    // The area is one line, with its counts.
    await expect(row(page, 'Server').locator('.tcard')).toHaveCount(0)
    await row(page, 'Server').getByRole('button', { name: /Server/ }).click()
    await expect(row(page, 'Server').locator('.tcard')).toHaveCount(2)
  })

  test('the rows are what the person picked, also when Recall is opened again', async ({ page }) => {
    await openRows(page)
    const pick = async (name: RegExp) => { await page.getByRole('button', { name: /^Rows:/ }).click(); await page.getByRole('menuitemradio', { name }).click() }
    await pick(/^Agent/)
    await expect(page.locator('.nm')).toHaveText([/You$/, 'claude-code', 'codex', 'night-shift', 'Nobody yet'])
    await page.reload()
    await expect(page.locator('.nm').nth(1)).toHaveText('claude-code')
    await pick(/^Priority/)
    await expect(page.locator('.nm').first()).toHaveText('Urgent')
    await pick(/^No rows/)
    await expect(page.locator('.nm')).toHaveCount(0)
    await expect(page.locator('.tcard')).toHaveCount(13)
    await pick(/^Project/)
    await page.getByRole('button', { name: /^Rows:/ }).click()
    await page.getByRole('menu').getByText('Fold all rows to one line').click()
    await expect(page.locator('.tcard')).toHaveCount(0)
    await fits(page)
  })

  test('the week and the four parts narrow it down', async ({ page }) => {
    await openRows(page)
    await page.getByRole('button', { name: /^Waits for you/ }).click()
    await expect(page.locator('.tcard')).toHaveCount(5)
    await page.getByRole('button', { name: /^Late/ }).click()
    await expect(page.locator('.tcard .name')).toHaveText(['Read the hours from the calendar'])
    await page.getByRole('button', { name: 'Everything', exact: true }).click()
    await page.getByRole('button', { name: /^Week:/ }).click()
    await page.getByRole('menuitemradio', { name: /^11 to 17 Jan/ }).click()
    await expect(page.getByRole('button', { name: /^Week: 11 to 17 Jan/ })).toBeVisible()
    await expect(page.locator('.tcard .name', { hasText: 'Mail everyone' })).toHaveCount(0)
  })

  test('the keys answer the question in the panel, and never one behind it', async ({ page }) => {
    await page.goto('/?board=asking#/you')
    await expect(page.getByText('1 of 4').filter({ visible: true })).toBeVisible()
    await page.keyboard.press('/')
    await page.getByRole('combobox').fill('floor plan for')
    await page.getByRole('option', { name: /Choose a floor plan/ }).click()
    const panel = sheet(page, 'Choose a floor plan for the new studio')
    // The task stands first, so a number does nothing until its question is open.
    await page.waitForTimeout(600)
    await page.keyboard.press('2')
    await expect(page.getByText('1 of 4').filter({ visible: true })).toBeVisible()
    await panel.getByRole('button', { name: /^Answer: / }).click()
    await expect(panel.getByRole('region', { name: 'Question' })).toBeVisible()
    await page.waitForTimeout(600)
    await page.keyboard.press('2')
    await expect(page.getByRole('status').getByText('claude gets “The one with two rooms”')).toBeVisible()
    await page.waitForTimeout(600)
    await page.keyboard.press('1')
    await expect(page.getByText('1 of 3').filter({ visible: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  })

  test('the panel leads to the result on its own page', async ({ page }) => {
    await page.goto('/?board=results#/board')
    await page.locator('.tcard', { hasText: 'Rounding is off' }).click()
    await sheet(page, 'Rounding is off').getByRole('button', { name: 'Review the result' }).click()
    await sheet(page, 'Rounding is off').getByRole('button', { name: 'Open in For you' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Result', exact: true })).toContainText('Rounding is off')
    await expect(page).toHaveURL(/#\/review\//)
  })

  test('the heads of the columns stay in sight', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 420 })
    await openRows(page)
    await expect(page.locator('.tcard').first()).toBeVisible()
    await page.mouse.move(700, 300)
    await page.mouse.wheel(0, 250)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200)
    await expect(page.getByRole('heading', { name: /^Working/ })).toBeInViewport({ ratio: 1 })
    expect((await page.locator('.heads').boundingBox())!.y).toBe(72)
  })

  test('the keyboard alone moves it, and the focus comes back to the card', async ({ page }) => {
    await page.goto('/?board=busy#/board')
    await page.getByRole('button', { name: 'Order the seed catalogue' }).press('Enter')
    await expect(page.getByRole('button', { name: 'Close' })).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    expect(await stored(page, 'Order the seed catalogue')).toMatchObject({ status: 'Claimed', claimedBy: 'you' })
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Order the seed catalogue' })).toBeFocused()
  })

  test('dragging writes the same, and to another row also the project', async ({ page }) => {
    await page.goto('/?board=busy#/board')
    await page.locator('.tcard', { hasText: 'Order the seed catalogue' }).dragTo(cell(page, 'Garden planner app', 'Working'))
    expect(await stored(page, 'Order the seed catalogue')).toMatchObject({ status: 'Claimed', claimedBy: 'you', project: 'https://pod.example/Project/1' })
    await page.locator('.tcard', { hasText: 'Compare three quotes' }).dragTo(cell(page, 'No project', 'To do'))
    expect(await stored(page, 'Compare three quotes')).not.toHaveProperty('claimedBy')
    await page.locator('.tcard', { hasText: 'Compare three quotes' }).dragTo(cell(page, 'Garden planner app', 'To do'))
    expect(await stored(page, 'Compare three quotes')).toMatchObject({ status: 'Open', project: 'https://pod.example/Project/1' })
    // Nobody but an agent hands in a result.
    await page.locator('.tcard', { hasText: 'Compare three quotes' }).dragTo(cell(page, 'Garden planner app', 'In review'))
    expect(await stored(page, 'Compare three quotes')).toMatchObject({ status: 'Open' })
  })

  test('a card keeps what this device does not know, and stays in the week when it goes back to To do', async ({ page }) => {
    await openRows(page)
    await add(page, 'Of a project not read yet', { status: 'Open', cycle: at('Cycle', 2), project: at('Project', 77), milestone: 'ready', priority: 'Critical' })
    await page.locator('.tcard', { hasText: 'Of a project not read yet' }).dragTo(cell(page, 'No project', 'Working'))
    expect(await stored(page, 'Of a project not read yet')).toMatchObject({ status: 'Claimed', project: at('Project', 77), milestone: 'ready' })
    await rowsBy(page, /^Priority/)
    await page.locator('.tcard', { hasText: 'Of a project not read yet' }).dragTo(cell(page, 'No priority', 'To do'))
    expect(await stored(page, 'Of a project not read yet')).toMatchObject({ status: 'Open', priority: 'Critical' })
    await rowsBy(page, /^Area/)
    await add(page, 'Without a week', { status: 'Claimed', claimedBy: 'codex' })
    await page.locator('.tcard', { hasText: 'Without a week' }).dragTo(cell(page, 'No area', 'To do'))
    expect(await stored(page, 'Without a week')).toMatchObject({ status: 'Open', cycle: at('Cycle', 2) })
    await expect(page.locator('.heads h2').first()).toHaveText(/^To do\s*9$/)
  })

  test('a card that was let go is not moved by what is dragged after it', async ({ page }) => {
    await openRows(page)
    await page.locator('.tcard', { hasText: 'Read the hours from the calendar' }).evaluate((card) => {
      card.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: new DataTransfer() }))
      card.dispatchEvent(new DragEvent('dragend', { bubbles: true }))
    })
    const before = await stored(page, 'Read the hours from the calendar')
    await page.locator('.nm a', { hasText: 'Shop opens' }).dragTo(cell(page, 'Shop opens', 'Done'))
    expect(await stored(page, 'Read the hours from the calendar')).toEqual(before)
  })

  test('says so when a filter only leaves tasks of another week, and goes on to the new week at night', async ({ page }) => {
    await page.clock.install({ time: new Date('2027-01-07T10:00:00Z') })
    await page.goto('/?board=rows#/board')
    await expect(page.getByRole('button', { name: /^Week: 4 to 10 Jan/ })).toBeVisible()
    await page.getByRole('button', { name: 'Filter' }).click()
    await page.getByRole('group', { name: 'Project' }).getByRole('button', { name: 'A new look for spring' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('status').filter({ hasText: 'No task for 4 to 10 January matches. Clear a filter to see more.' })).toBeVisible()
    await page.getByRole('button', { name: 'Clear', exact: true }).click()
    await page.clock.fastForward(4 * 86_400_000)
    await expect(page.getByRole('button', { name: /^Week: 11 to 17 Jan/ })).toBeVisible()
  })

  test('a number typed in Waits for is that task, and a week takes a task out of the backlog', async ({ page }) => {
    await openRows(page)
    for (const n of [210, 211, 212, 213]) await add(page, `Another ${n}`, { number: n, priority: 'Urgent' })
    await page.locator('.tcard', { hasText: 'Read the hours from the calendar' }).click()
    const card = sheet(page, 'Read the hours from the calendar')
    const waits = card.getByRole('region', { name: 'Waits for' })
    await waits.getByRole('button', { name: /^Add a question/ }).click()
    const field = waits.getByRole('textbox', { name: 'What it waits for' })
    await field.fill('hyp-21')
    await expect(waits.getByRole('button', { name: /^HYP-/ }).first()).toHaveText('HYP-21 Gift cards')
    await field.press('Enter')
    expect(await stored(page, 'Read the hours from the calendar')).toMatchObject({ blockedBy: [at('Task', 21)] })
    expect(await stored(page, 'Read the hours from the calendar')).not.toHaveProperty('waitsFor')

    await waits.getByRole('button', { name: /^HYP-21/ }).click()
    const idea = sheet(page, 'Gift cards')
    await idea.getByRole('button', { name: /^Week/ }).click()
    await idea.getByRole('group', { name: 'Week' }).getByRole('button', { name: /^4 to 10 Jan/ }).click()
    expect(await stored(page, 'Gift cards')).toMatchObject({ cycle: at('Cycle', 2) })
    expect(await stored(page, 'Gift cards')).not.toHaveProperty('readiness')
  })

  test('an open task takes the whole page and changes its project, milestone and what it waits for', async ({ page }) => {
    await openRows(page)
    await page.locator('.tcard', { hasText: 'Read the hours from the calendar' }).click()
    const card = sheet(page, 'Read the hours from the calendar')
    await expect(card.getByText('last heard')).toBeVisible()
    await card.getByRole('button', { name: 'Open full' }).click()
    expect((await card.boundingBox())!.width).toBeGreaterThan(1200)
    await card.getByRole('button', { name: 'Open beside' }).click()

    const waits = card.getByRole('region', { name: 'Waits for' })
    const add = async (words: string, press: RegExp) => {
      await waits.getByRole('button', { name: /^Add a question/ }).click()
      await waits.getByRole('textbox', { name: 'What it waits for' }).fill(words)
      await waits.getByRole('button', { name: press }).click()
    }
    await add('gift', /^HYP-21 Gift cards/)
    await add('question 42', /^Question 42/)
    await add('release 2.1', /^Wait for/)
    await waits.getByRole('button', { name: /^Add a question/ }).click()
    await waits.getByLabel('Not before').fill('2027-01-20')
    await expect(waits.getByRole('listitem')).toHaveText([/Your answer to question 42/, /HYP-21 Gift cards/, /release 2\.1/, /Not before Wednesday 20 January/, /^Add/])
    expect(await stored(page, 'Read the hours from the calendar')).toMatchObject({ blockedBy: ['https://pod.example/Task/21'], waitsForAnswers: ['https://pod.example/Ask/2'], waitsFor: ['release 2.1'], notBefore: '2027-01-20' })
    await expect(card.getByRole('group', { name: 'Waits for you' })).toContainText('Waits for your answer')
    for (const name of ['HYP-21 Gift cards', 'release 2.1', 'a day']) await waits.getByRole('button', { name: `Don't wait for ${name}` }).click()
    for (const field of ['blockedBy', 'waitsFor', 'notBefore']) expect(await stored(page, 'Read the hours from the calendar')).not.toHaveProperty(field)

    await card.getByRole('button', { name: /^Project: / }).click()
    await card.getByRole('group', { name: 'Project' }).getByRole('button', { name: 'Shop opens' }).click()
    expect(await stored(page, 'Read the hours from the calendar')).not.toHaveProperty('milestone')
    await card.getByRole('button', { name: 'Milestone' }).click()
    await card.getByRole('group', { name: 'Milestone' }).getByRole('button', { name: /^Ready to show/ }).click()
    expect(await stored(page, 'Read the hours from the calendar')).toMatchObject({ project: 'https://pod.example/Project/1', milestone: 'ready' })
  })
})
