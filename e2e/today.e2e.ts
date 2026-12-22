import { expect, test } from '@playwright/test'

test.describe('Today', () => {
  test('an empty board starts with three first steps, and shows the day once something is on it', async ({ page }) => {
    await page.goto('/?board=empty#/today')
    await expect(page.getByText('Your board is empty. Here is where to start.')).toBeVisible()
    await expect(page.getByRole('link', { name: /Connect an agent/ })).toHaveAttribute('href', 'https://developer.hypersona.org/agents/mcp/')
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
    await expect(page.getByText('Connect an agent')).toHaveCount(0)
    await expect(page.getByText('A free day')).toHaveCount(0)
  })
})
