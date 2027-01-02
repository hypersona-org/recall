import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', (error) => errors.push(error.message))
  await page.clock.install({ time: new Date('2027-01-07T10:00:00Z') })
})
test.afterEach(() => { expect(errors).toEqual([]) })

const list = (page: Page) => page.getByRole('region', { name: 'Questions' })
const question = (page: Page) => page.getByRole('region', { name: 'Question', exact: true })
const names = (page: Page) => list(page).getByRole('heading', { level: 3 })
const items = (page: Page) => list(page).locator('.item .what')
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
const all = [/^Late\s*1$/, /^By Monday\s*1$/, /^Next week\s*2$/, /^Before Opening week\s*1$/, /^No date\s*1$/, /^Closed by itself\s*2$/]

test('puts the questions under the day they are needed, with what they matter for', async ({ page }) => {
  await page.goto('/?board=ordered#/you')
  await expect(names(page)).toHaveText(all)
  await expect(items(page)).toHaveText([/^Send the numbers/, /^Read the words/, /^Put the new/, /^Try the payment/, /^Two rooms/])
  const second = list(page).locator('.item').nth(1)
  await expect(second).toContainText('Mon 11 Jan')
  await expect(second).toContainText('Look · 2 tasks wait')
  await expect(second.getByRole('img', { name: 'High priority' })).toBeVisible()
  await list(page).getByRole('button', { name: 'No date' }).tap()
  await expect(items(page)).toHaveCount(6)
  await fits(page)
})

test('sorts and groups as the person picks, also when Recall is opened again', async ({ page }) => {
  await page.goto('/?board=ordered#/you')
  await list(page).getByRole('button', { name: /^Order and group/ }).tap()
  await page.getByRole('menuitemradio', { name: /^Priority/ }).tap()
  await list(page).getByRole('button', { name: /^Order and group/ }).tap()
  await page.getByRole('menuitemradio', { name: 'By kind of answer' }).tap()
  const sorted = async () => {
    await expect(names(page)).toHaveText([/^Only you can do this\s*2$/, /^Look\s*1$/, /^Merge or release\s*1$/, /^Decide\s*2$/, /^Closed by itself/])
    await expect(items(page)).toHaveText([/^Try the payment/, /^Send the numbers/, /^Read the words/, /^Put the new/, /^Two rooms/, /^Is a second/])
  }
  await sorted()
  await page.reload()
  await sorted()
})

test('shows one kind of answer, and every kind again once its last question is answered', async ({ page }) => {
  await page.goto('/?board=ordered#/you')
  await list(page).getByRole('button', { name: /^Kind of answer/ }).tap()
  await page.getByRole('menuitemradio', { name: /^Look/ }).tap()
  await expect(items(page)).toHaveText([/^Read the words/])
  await list(page).locator('.item').first().tap()
  await question(page).getByRole('button', { name: 'Yes', exact: true }).tap()
  await expect(items(page)).toHaveCount(4)
})

test('says on a question by when, what waits for it and what comes after it', async ({ page }) => {
  await page.goto('/?board=ordered#/you')
  await list(page).getByRole('link', { name: /Read the words/ }).tap()
  await expect(page.getByText('Question 41', { exact: true })).toBeVisible()
  await expect(question(page).locator('.fact')).toHaveText(['High', 'By Monday 11 January', 'Look', '2 tasks wait'])
  await expect(page.getByRole('region', { name: 'What waits for this' }).getByRole('button')).toHaveCount(2)
  const after = page.getByRole('region', { name: 'After your answer' })
  await expect(after).toContainText('That one closes by itself')
  await fits(page)
  await after.getByRole('link').tap()
  await expect(question(page).getByRole('link', { name: 'After question 41' })).toBeVisible()
})

test('sets a question aside until tomorrow, and still counts it', async ({ page }) => {
  await page.goto('/?board=ordered#/you')
  await list(page).getByRole('link', { name: /Send the numbers/ }).tap()
  await question(page).getByRole('button', { name: 'More' }).tap()
  await page.getByRole('menuitem', { name: /^Later/ }).tap()
  await expect(question(page).getByRole('heading', { level: 1 })).toHaveText('Read the words about late invoices.')
  await page.goto('/?board=ordered#/you')
  await expect(names(page).filter({ hasText: 'Late' })).toHaveCount(0)
  await expect(names(page).filter({ hasText: 'Set aside until tomorrow' })).toContainText('1')
  await expect(page.getByRole('link', { name: /^Questions\s*6$/ })).toBeVisible()
  await page.clock.setFixedTime(new Date('2027-01-08T08:00:00Z'))
  await page.reload()
  await expect(names(page).first()).toContainText('Late')
})

test('takes a question off the list as soon as its agent closes it', async ({ page }) => {
  await page.goto('/?board=ordered#/you')
  await list(page).getByRole('link', { name: /Put the new reminder/ }).tap()
  await page.evaluate(() => (window as unknown as { board: { Ask: { update(key: string, patch: object): void } } }).board.Ask.update('https://pod.example/Ask/2', { closed: '2027-01-07T10:00:00.000Z', closedBecause: 'seen as merged' }))
  await expect(page.getByRole('heading', { name: 'This question needs no answer any more' })).toBeVisible()
  await expect(page.getByText(/seen as merged/).filter({ visible: true })).toBeVisible()
})

test('keeps the words that were being written when a question closes', async ({ page }) => {
  await page.goto('/?board=ordered#/you')
  await list(page).getByRole('link', { name: /Put the new reminder/ }).tap()
  await page.getByRole('textbox', { name: 'Your note or answer' }).fill('Only after the weekend')
  await page.evaluate(() => (window as unknown as { board: { Ask: { update(key: string, patch: object): void } } }).board.Ask.update('https://pod.example/Ask/2', { closed: '2027-01-07T10:00:00.000Z', closedBecause: 'seen as merged' }))
  await expect(page.getByText('Your words were not sent: “Only after the weekend”')).toBeVisible()
  await page.getByRole('button', { name: 'Write them as a comment' }).tap()
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Comment' })).toHaveValue('Only after the weekend')
})

test('keeps them as a comment when the question closes in the open task', async ({ page }) => {
  await page.goto('/?board=ordered#/tasks')
  await page.locator('.line .name', { hasText: 'Send a reminder' }).tap()
  const task = page.getByRole('dialog')
  await task.getByRole('button', { name: 'Answer' }).first().tap()
  await task.getByRole('textbox', { name: 'Your note or answer' }).fill('Only after the weekend')
  await page.evaluate(() => {
    const { Ask } = (window as unknown as { board: { Ask: { update(key: string, patch: object): void } } }).board
    for (const n of [1, 2, 3]) Ask.update(`https://pod.example/Ask/${n}`, { closed: '2027-01-07T10:00:00.000Z' })
  })
  await expect(task.getByRole('textbox', { name: 'Comment' })).toHaveValue('Only after the weekend')
  await expect(task.getByText('your words were not sent')).toBeVisible()
})

test('shows every question when one has a date or a kind this version cannot place', async ({ page }) => {
  await page.goto('/?board=ordered#/you')
  await expect(page.getByRole('link', { name: /^Questions\s*6$/ })).toBeVisible()
  await page.evaluate(() => {
    const { Ask } = (window as unknown as { board: { Ask: { update(key: string, patch: object): void } } }).board
    Ask.update('https://pod.example/Ask/1', { neededBy: '2027-01-15+01:00' })
    Ask.update('https://pod.example/Ask/2', { neededBy: '99999-01-01', answerKind: 'https://example.org/board#Vote' })
  })
  await expect(list(page).getByRole('link', { name: /Read the words.*Fri 15 Jan/ })).toBeVisible()
  await list(page).getByRole('button', { name: /^No date/ }).tap()
  await list(page).getByRole('link', { name: /Put the new reminder/ }).tap()
  await expect(page.getByRole('heading', { level: 1, name: /Put the new reminder/ })).toBeVisible()
  await page.goto('/?board=ordered#/today')
  await expect(page.getByRole('region', { name: 'Waiting on you' }).locator('.line').first()).toBeVisible()
})

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 1440, height: 1000 }, isMobile: false, hasTouch: false })
  test('has the list beside the question, and its menus work with the keys', async ({ page }) => {
    await page.goto('/?board=ordered#/you')
    await expect(question(page).getByText('1 of 6').filter({ visible: true })).toBeVisible()
    await expect(question(page).getByText('Question 46', { exact: false }).first()).toBeVisible()
    const sort = list(page).getByRole('button', { name: /^Order and group/ })
    await sort.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitemradio', { name: /^Needed first/ })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('menuitemradio', { name: /^Priority/ })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(sort).toBeFocused()
    await question(page).getByRole('button', { name: 'Later' }).click()
    await expect(question(page).getByRole('heading', { level: 1 })).toHaveText('Read the words about late invoices.')
    await question(page).getByRole('link', { name: 'Next question' }).click()
    await expect(question(page).getByRole('heading', { level: 1 })).toHaveText('Put the new reminder live?')
    await fits(page)
  })
})

test('says on Today by when an answer is needed, and opens a question from a task that names it', async ({ page }) => {
  await page.goto('/?board=ordered#/today')
  const waits = page.getByRole('region', { name: 'Waiting on you' })
  await expect(waits.locator('.line').first()).toContainText('claude-code · late')
  await expect(waits.locator('.line').nth(1)).toContainText('claude-code · by Mon 11 Jan · 2 tasks wait')
  await page.goto('/?board=ordered#/board')
  await page.getByRole('group', { name: 'Invoices app, by status' }).getByRole('button', { name: /To do$/ }).tap()
  await page.getByRole('button', { name: /Export invoices for the accountant/ }).first().tap()
  const task = page.getByRole('dialog', { name: 'Export invoices for the accountant' })
  await task.getByRole('region', { name: 'Waits for' }).getByRole('button', { name: /^Your answer to question/ }).first().tap()
  await expect(task.getByRole('heading', { name: 'Read the words about late invoices.' })).toBeVisible()
})
