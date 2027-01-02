// The backlog that a week is planned out of, the list of projects and the page of one, around Thursday 7 January 2027.
import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

type Stored = { data: Record<string, unknown> }
const stored = (page: Page, kind: string, name: string) => page.evaluate(([kind, name]) => {
  const { board } = window as unknown as { board: Record<string, { rows: { toArray: Stored[] } }> }
  return board[kind!]!.rows.toArray.find((row) => row.data.name === name)!.data
}, [kind, name])
const open = async (page: Page, hash: string) => {
  await page.clock.setFixedTime(new Date('2027-01-07T10:00:00Z'))
  await page.goto(`/?board=rows${hash}`)
}
const project = (n: number) => `#/project/${encodeURIComponent(`https://pod.example/Project/${n}`)}`
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)

test.describe('on a phone', () => {
  test('chosen tasks are planned for next week from the bar at the bottom', async ({ page }) => {
    await open(page, '#/backlog')
    await page.getByRole('checkbox', { name: 'Choose Gift cards' }).tap()
    await page.getByRole('checkbox', { name: 'Choose Send a reminder by itself' }).tap()
    await expect(page.getByText('2 chosen')).toBeVisible()
    await fits(page)
    await page.getByRole('button', { name: 'Plan for next week' }).tap()
    await expect(page.getByText('2 chosen')).toHaveCount(0)
    expect(await stored(page, 'Task', 'Gift cards')).toMatchObject({ cycle: 'https://pod.example/Cycle/3', status: 'Open' })
    expect(await stored(page, 'Task', 'Gift cards')).not.toHaveProperty('readiness')
    await expect(page.getByRole('checkbox', { name: 'Choose Gift cards' })).toHaveCount(0)
  })

  test('the backlog has its buttons on one line, and says why nothing can be planned without a week', async ({ page }) => {
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 800 })
      await open(page, '#/backlog')
      const top = async (name: RegExp) => (await page.getByRole('button', { name }).first().boundingBox())!.y
      expect(await top(/^Filter/)).toBe(await top(/^Group/))
    }
    await page.evaluate(() => {
      const { board } = window as unknown as { board: { Cycle: { rows: { toArray: { key: string }[] }, remove(key: string): void } } }
      for (const { key } of board.Cycle.rows.toArray) board.Cycle.remove(key)
    })
    await page.getByRole('checkbox', { name: 'Choose Gift cards' }).tap()
    await expect(page.locator('.bottom')).toContainText('No week to plan yet')
  })

  test('a project says how far it is, and a step on the way is added and reached', async ({ page }) => {
    await open(page, '#/projects')
    const shop = page.getByRole('region', { name: 'Projects', exact: true }).getByRole('link', { name: /Shop opens/ })
    await expect(shop).toContainText(/1 to 5 Feb.*4 of 19 done.*Ready to show on 15 Jan.*4 wait for you/s)
    await fits(page)
    await shop.tap()
    await expect(page.getByRole('heading', { name: 'The shop opens to everyone, and people order without help' })).toBeVisible()
    await fits(page)
    await page.getByRole('button', { name: 'Add', exact: true }).first().tap()
    await expect(page.getByRole('textbox', { name: 'Milestone' })).toBeFocused()
    await page.getByRole('textbox', { name: 'Milestone' }).fill('Everyone tried it')
    await page.getByLabel('By', { exact: true }).fill('2027-01-29')
    await page.locator('form.draft').getByRole('button', { name: 'Add' }).tap()
    const step = page.getByRole('region', { name: 'Everyone tried it' })
    await expect(step).toBeVisible()
    await page.getByRole('button', { name: 'More for Everyone tried it' }).tap()
    await page.getByRole('menuitem', { name: 'Mark as reached' }).tap()
    expect(await stored(page, 'Project', 'Shop opens')).toMatchObject({ milestones: [{ key: 'quiet' }, { key: 'ready' }, { key: 'opening' }, { name: 'Everyone tried it', due: '2027-01-29', reached: '2027-01-07' }] })
    await page.getByRole('button', { name: 'More for Everyone tried it' }).tap()
    await page.getByRole('menuitem', { name: /^Take it off/ }).tap()
    await expect(step).toHaveCount(0)
  })
})

test.describe('on a desktop', () => {
  test.use({ viewport: { width: 1440, height: 960 }, isMobile: false, hasTouch: false })

  test('the backlog has every idea in its group, what is on hold last, and says whether the week can hold more', async ({ page }) => {
    await open(page, '#/backlog')
    const group = (name: string) => page.getByRole('region', { name, exact: true })
    await expect(page.locator('.groups section h2')).toHaveText([/Invoices without typing\s*1/, /Shop opens\s*7/, /Server\s*1/, /On hold\s*2, no agent picks these up/])
    await expect(group('Shop opens').locator('.name').first()).toHaveText('Gift cards')
    await group('Shop opens').getByRole('button', { name: '1 more' }).click()
    await expect(group('Shop opens').locator('.name')).toHaveCount(7)
    await expect(group('Invoices without typing')).toContainText('Waits for HYP-13')
    await group('On hold').getByRole('button', { name: /^On hold/ }).click()
    await expect(group('On hold').getByRole('checkbox')).toHaveCount(0)

    const week = page.getByRole('complementary', { name: 'The week to plan' })
    await expect(week.getByRole('heading', { name: 'Next week', exact: true })).toBeVisible()
    await expect(week).toContainText('11 to 17 January')
    await expect(week.getByRole('listitem')).toHaveText([/^Mon 11.*Read the words of the opening mail/, /^Tue 12.*Noor tries it/, /^Wed 13.*Pay one euro/, /^Fri 15.*Ready to show/, /^Fri 15.*Mail everyone/])
    await expect(week.getByRole('button', { name: 'Choose tasks to plan' })).toBeDisabled()
    await page.getByRole('checkbox', { name: 'Choose Gift cards' }).click()
    await expect(week).toContainText(/Chosen here\s*1/)
    await week.getByRole('button', { name: 'The week before' }).click()
    await expect(week.getByRole('heading', { name: 'This week', exact: true })).toBeVisible()
    await week.getByRole('button', { name: 'Plan 1 for this week' }).click()
    await expect(week.getByRole('status')).toHaveText('1 planned for this week')
    expect(await stored(page, 'Task', 'Gift cards')).toMatchObject({ cycle: 'https://pod.example/Cycle/2' })
  })

  test('the order and the groups of the backlog are what the person picked', async ({ page }) => {
    await open(page, '#/backlog')
    await page.getByRole('button', { name: /^Order:/ }).click()
    await page.getByRole('menuitemradio', { name: /^Date/ }).click()
    await expect(page.getByRole('region', { name: 'Shop opens' }).locator('.name').first()).toHaveText('Say when it is on its way')
    await page.getByRole('button', { name: /^Group:/ }).click()
    await page.getByRole('menuitemradio', { name: /^Priority/ }).click()
    await expect(page.locator('.groups section h2').first()).toHaveText(/High\s*2/)
    await page.reload()
    await expect(page.locator('.groups section h2').first()).toHaveText(/High\s*2/)
  })

  test('a project has its tasks under its milestones, what waits for the person and what happened', async ({ page }) => {
    await open(page, project(1))
    await expect(page.getByRole('region', { name: 'Ready to show' })).toContainText('Test paying with every card')
    // One that is reached is one line.
    await expect(page.getByRole('region', { name: 'Quiet test' })).not.toContainText('Rules for sending back')
    await expect(page.getByRole('link', { name: /answers from you/ })).toContainText(/^3 answers from you\s*First: Read the words of the opening mail, by Monday/)
    await expect(page.getByText('Delivery is free from fifty euro.').first()).toBeVisible()
    await page.getByRole('button', { name: 'Show on the board' }).click()
    await expect(page.locator('.nm')).toHaveText(['Shop opens'])
    await fits(page)
  })

  test('takes a task without a milestone, also when it has none yet', async ({ page }) => {
    await open(page, project(1))
    await page.evaluate(() => {
      const { board } = window as unknown as { board: { Task: { rows: { toArray: (Stored & { key: string })[] }, update(key: string, data: unknown): void } } }
      for (const { key, data } of board.Task.rows.toArray) if (!data.milestone) board.Task.update(key, { project: undefined })
    })
    await page.getByRole('region', { name: 'Without a milestone' }).getByRole('button', { name: 'Add' }).click()
    await expect(page.getByRole('dialog', { name: 'New task' })).toBeVisible()
  })

  test('changes its end and area, and finishing it takes it off the board', async ({ page }) => {
    await open(page, project(3))
    await page.getByRole('button', { name: 'No date yet' }).click()
    const form = page.getByRole('dialog')
    await form.getByLabel(/^Ends/).fill('2027-03-19')
    await form.getByRole('combobox', { name: 'Area' }).selectOption({ label: 'Studio' })
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('button', { name: '19 March' })).toBeVisible()
    expect(await stored(page, 'Project', 'A new look for spring')).toMatchObject({ due: '2027-03-19', area: 'https://pod.example/Project/5' })
    await page.getByRole('button', { name: 'More for A new look for spring' }).click()
    await page.getByRole('menuitem', { name: /^Finish the project/ }).click()
    await expect(page.getByText('Finished', { exact: true })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Recall' }).getByRole('link', { name: 'A new look for spring' })).toHaveCount(0)
  })

  test('an area has its projects, and no end', async ({ page }) => {
    await open(page, project(5))
    await expect(page.getByText('Area', { exact: true }).first()).toBeVisible()
    await expect(page.getByText('Target')).toHaveCount(0)
    await page.getByRole('navigation', { name: 'Projects in this area' }).getByRole('link', { name: /Shop opens/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Shop opens' })).toBeVisible()
  })
})
