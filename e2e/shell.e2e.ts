// The way around Recall: the side navigation of a computer, the top row and tabs of a phone, and the search.
import { expect, test, type Page } from '@playwright/test'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (error) => errors.push(error.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

const search = (page: Page) => page.getByRole('dialog', { name: 'Search', exact: true })
const words = (page: Page) => search(page).getByRole('combobox')
const picked = (page: Page) => search(page).getByRole('option', { selected: true })
const group = (page: Page, name: string) => search(page).getByRole('group', { name }).getByRole('option')
const LATE = 'Late invoices: may the reminder go out after seven days?'
const PAGES = ['today', 'you', 'review', 'board', 'backlog', 'tasks', 'projects', 'project/https%3A%2F%2Fpod.example%2FProject%2F1', 'lines', 'lines/new?example', 'agents', 'memory', 'timeline', 'more']
/** No page may be wider than the window the test asked for: a phone makes innerWidth as wide as the page. */
async function fits(page: Page) {
  for (const hash of PAGES) {
    await page.evaluate((to) => { location.hash = to }, `#/${hash}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), hash).toBeLessThanOrEqual(page.viewportSize()!.width)
  }
}

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })
  const side = (page: Page) => page.getByRole('navigation', { name: 'Recall' })

  test('a project and an open task keep their mark when Hypersona stores them under another address', async ({ page }) => {
    type Kind = { rows: { toArray: { key: string }[] }, stored(key: string): void }
    const store = (kind: string, key?: string) => page.evaluate(([kind, key]) => {
      const kept = (window as unknown as { board: Record<string, Kind> }).board[kind!]!
      kept.stored(key ?? kept.rows.toArray.at(-1)!.key)
    }, [kind, key])
    await page.goto('/?board=asking#/today')
    await page.getByRole('button', { name: 'New', exact: true }).click()
    await page.getByRole('menuitem', { name: /^Project/ }).click()
    await page.getByLabel('Name').fill('Attic')
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    const attic = side(page).getByRole('link', { name: 'Attic' })
    await expect(attic).toHaveAttribute('aria-current', 'page')
    await store('Project')
    await expect(attic).toHaveAttribute('href', /-stored$/)
    await expect(attic).toHaveAttribute('aria-current', 'page')
    for (const view of ['board', 'tasks']) {
      await page.goto(`/?board=busy#/${view}`)
      await page.reload()
      const card = page.locator('[data-task]').first()
      const key = await card.getAttribute('data-task')
      await card.locator('.name').click()
      await expect(card).toHaveClass(/picked/)
      await store('Task', key!)
      await expect(page.locator(`[data-task="${key}-stored"]`), view).toHaveClass(/picked/)
    }
  })

  test('the side navigation goes everywhere and marks where you are', async ({ page }) => {
    await page.goto('/?board=asking#/today')
    await expect(side(page).getByRole('link', { name: 'For you' })).toContainText('6')
    for (const [link, title] of [['For you', LATE], ['Tasks', 'Tasks'], ['Agents', 'codex'], ['Lines', 'Your first line'], ['Memory', 'Memory'], ['Timeline', 'Timeline'], ['Invoices app', 'Invoices app']] as const) {
      await side(page).getByRole('link', { name: link }).click()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
      await expect(side(page).getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page')
    }
    // A project is opened from Tasks, so both are marked.
    await expect(side(page).locator('[aria-current=page]')).toHaveCount(2)
    await page.getByRole('link', { name: 'Recall, to Today' }).first().click()
    await expect(side(page).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
  })

  test('the New menu closes with Escape and gives the focus back', async ({ page }) => {
    await page.goto('/?board=asking#/today')
    const add = page.getByRole('button', { name: 'New', exact: true })
    await add.press('Enter')
    await expect(page.getByRole('menuitem')).toHaveCount(4)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menuitem')).toHaveCount(0)
    await expect(add).toBeFocused()
    await add.click()
    await page.getByRole('menuitem', { name: /^Line/ }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New line')
  })

  test('the persona menu says what Recall sees', async ({ page }) => {
    await page.goto('/?board=asking#/today')
    await page.getByRole('button', { name: /your persona$/ }).click()
    await expect(page.getByText('It sees only this persona.')).toBeVisible()
    await expect(page.getByRole('menuitem')).toHaveText([/^Switch persona/, /^Manage what Recall can see/, /^Disconnect Recall/, /^Source on GitHub/])
  })

  test('finds a question, a task, a comment and a memory with the keyboard', async ({ page }) => {
    await page.goto('/?board=asking#/timeline')
    await page.getByRole('button', { name: 'New', exact: true }).click()
    await page.getByRole('menuitem', { name: /^Memory/ }).click()
    await page.getByLabel('What agents should know').fill('Send invoices on a Monday')
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await page.keyboard.press('/')
    await expect(words(page)).toBeFocused()
    await words(page).fill('invoice')
    await expect(group(page, 'Questions')).toHaveText([new RegExp(`^${LATE.replace('?', '\\?')}`)])
    await expect(group(page, 'Tasks')).toHaveCount(5)
    await expect(group(page, 'Memories')).toHaveText([/^Send invoices on a Monday/])
    await expect(picked(page)).toContainText('Late invoices')

    // The keys go around: up from the first is the last, which adds a task with the words.
    await page.keyboard.press('ArrowUp')
    await expect(picked(page)).toHaveText('New task “invoice”')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Enter')
    await expect(search(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Memory')
    await expect(page.getByText('Send invoices on a Monday')).toBeInViewport()

    await page.keyboard.press('/')
    await words(page).fill('on one page')
    await expect(group(page, 'Tasks').locator('mark')).toHaveText('on one page')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Send a reminder when an invoice is a week late' })).toBeVisible()
    // The page underneath stays.
    await expect(page.getByRole('heading', { level: 1, name: 'Memory' })).toHaveCount(1)
  })

  test('goes to a question, or adds a task with the words', async ({ page }) => {
    await page.goto('/?board=asking#/today')
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await words(page).fill('late inv')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: LATE })).toBeVisible()

    await page.keyboard.press('/')
    await words(page).fill('Call the printer')
    await expect(page.getByText('Nothing on your board holds these words.')).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'New task' }).getByLabel('Name')).toHaveValue('Call the printer')
  })

  test('shows six tasks, and the rest in the list', async ({ page }) => {
    await page.goto('/?board=asking#/today')
    await page.evaluate(() => {
      const { Task } = (window as unknown as { board: { Task: { insert(data: object): void } } }).board
      for (let i = 1; i < 10; i++) Task.insert({ name: `Label the jar ${i}`, status: 'Open', from: 'you', dateCreated: new Date().toISOString() })
    })
    await page.keyboard.press('/')
    await words(page).fill('the jar')
    await expect(group(page, 'Tasks')).toHaveCount(7)
    await group(page, 'Tasks').last().click()
    await expect(page.locator('.line .name')).toHaveCount(9)
  })

  test('Escape closes the search and gives the focus back, and a field keeps its own letters', async ({ page }) => {
    await page.goto('/?board=asking#/today')
    const button = page.getByRole('button', { name: 'Search', exact: true })
    await button.press('Enter')
    await page.keyboard.press('Escape')
    await expect(search(page)).toHaveCount(0)
    await expect(button).toBeFocused()

    await page.goto('/?board=asking#/you')
    await page.getByRole('textbox', { name: 'Your note or answer' }).press('/')
    await page.keyboard.type('n')
    await expect(page.getByRole('textbox', { name: 'Your note or answer' })).toHaveValue('/n')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('heading', { level: 1 }).click()
    await page.keyboard.press('n')
    await expect(page.getByRole('dialog', { name: 'New task' })).toBeVisible()
  })

  test('marks a project that was made a moment ago, by the key it had first', async ({ page }) => {
    await page.goto('/?board=asking#/today')
    await page.evaluate(() => {
      const { Project } = (window as unknown as { board: Record<string, { currentKey(key: string): string }> }).board
      Project!.currentKey = (key) => key === 'first' ? 'https://pod.example/Project/1' : key
      location.hash = '#/project/first'
    })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Invoices app')
    await expect(side(page).getByRole('link', { name: 'Invoices app' })).toHaveAttribute('aria-current', 'page')
  })

  for (const width of [800, 1280]) {
    test(`a long name leaves every button in a window of ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/?board=asking#/today')
      const LONG = 'Prepare the spring release of the invoices app and move every customer to the new price list'
      const pages = await page.evaluate((name) => {
        const { Project, Line } = (window as unknown as { board: Record<string, { insert(data: object): { key: string } }> }).board
        const made = { name, from: 'you', dateCreated: '2026-01-05T09:00:00Z' }
        return [['project', Project!.insert({ ...made, stage: 'Building' }).key], ['line', Line!.insert({ ...made, purpose: 'Every spring', instructions: '1. Look', review: 'EveryResult', agents: [], revision: 1 }).key]]
      }, LONG)
      for (const [kind, key] of pages) {
        await page.evaluate((to) => { location.hash = to }, `#/${kind}/${encodeURIComponent(key!)}${kind === 'line' ? '?change' : ''}`)
        const bar = page.locator('.page-bar')
        await expect(bar.getByRole('heading', { level: 1 })).toHaveText(LONG)
        const buttons = await bar.getByRole('button').all()
        expect(buttons.length, kind).toBeGreaterThan(0)
        for (const button of buttons) {
          await expect(button).toBeInViewport({ ratio: 1 })
          expect(await button.evaluate((el) => el.scrollWidth - el.clientWidth), kind).toBeLessThanOrEqual(0)
        }
        // The name keeps a part that says what it is.
        expect((await bar.getByRole('heading', { level: 1 }).boundingBox())!.width, kind).toBeGreaterThan(120)
      }
      // The page of the line itself, under the same name.
      await page.evaluate((to) => { location.hash = to }, `#/line/${encodeURIComponent(pages[1]![1]!)}`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(LONG)
      await expect(page.getByRole('button', { name: 'Give it a task' })).toBeInViewport({ ratio: 1 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    })
  }

  test('the menus stay inside a low window', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 400 })
    await page.goto('/?board=asking#/today')
    for (const name of [/^New$/, /your persona$/]) {
      await page.getByRole('button', { name }).filter({ visible: true }).click()
      const { y, height } = (await page.getByRole('menu').boundingBox())!
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y + height).toBeLessThanOrEqual(400)
      await page.keyboard.press('Escape')
    }
  })

  for (const width of [770, 1000, 1024, 1440, 1920]) {
    test(`every page fits in a window of ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/?board=asking#/today')
      await fits(page)
      // The names go on a narrow window, and the icons keep them for a screen reader.
      await expect(side(page).getByRole('link', { name: 'Agents' })).toBeVisible()
    })
  }
})

test.describe('on a phone', () => {
  const tabs = (page: Page) => page.getByRole('navigation', { name: 'Recall' })

  test('the tabs go to the pages, and More holds the rest', async ({ page }) => {
    await page.goto('/?board=asking#/today')
    for (const name of ['For you', 'Tasks', 'Memory', 'More']) {
      await tabs(page).getByRole('link', { name }).tap()
      await expect(tabs(page).locator('[aria-current=page]')).toHaveText(new RegExp(name))
    }
    await expect(page.getByRole('navigation', { name: 'Projects' }).getByRole('link')).toHaveCount(3)
    await page.getByRole('link', { name: /^Agents/ }).tap()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agents')
    await expect(tabs(page).locator('[aria-current=page]')).toHaveText(/More/)
  })

  test('a project goes back to the projects, and New stands on every page', async ({ page }) => {
    await page.goto('/?board=asking#/more')
    await page.getByRole('link', { name: /^Shop website/ }).tap()
    await page.getByRole('link', { name: 'Back to projects' }).filter({ visible: true }).tap()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tasks')
    await page.getByRole('button', { name: 'New', exact: true }).tap()
    await page.getByRole('menuitem', { name: /^Memory/ }).tap()
    await expect(page.getByLabel('What agents should know')).toBeVisible()
  })

  test('the New menu stays above the tabs on a small phone held sideways', async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 })
    await page.goto('/?board=empty#/lines')
    await page.getByRole('button', { name: 'New', exact: true }).tap()
    const menu = (await page.getByRole('menu').boundingBox())!
    expect(menu.y + menu.height).toBeLessThanOrEqual((await tabs(page).boundingBox())!.y)
    await page.getByRole('menuitem', { name: /^Memory/ }).tap()
    await expect(page.getByLabel('What agents should know')).toBeVisible()
  })

  test('the search fills the screen and closes with Cancel', async ({ page }) => {
    await page.goto('/?board=asking#/board')
    await page.getByRole('button', { name: 'Search', exact: true }).tap()
    expect(await search(page).boundingBox()).toMatchObject({ x: 0, y: 0, width: page.viewportSize()!.width })
    await words(page).fill('invoice')
    await expect(group(page, 'Tasks')).toHaveCount(5)
    await page.getByRole('button', { name: 'Close the search' }).tap()
    await expect(search(page)).toHaveCount(0)
  })

  for (const width of [320, 390, 760]) {
    test(`every page fits in ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/?board=asking#/today')
      await fits(page)
    })
  }
})
