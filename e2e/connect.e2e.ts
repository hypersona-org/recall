import { expect, test, type Page } from '@playwright/test'

// When Connect fails, the page says so once, in words for the person. The Connect button has a line of its own for the
// maker of an app ("Is this address one of the app's redirect URIs?"), and Recall keeps that one away.
const HYPERSONA = 'https://app.hypersona.org'
const messages = (page: Page) => page.locator('.so-connect').getByText(/Hypersona (right now|did not|didn’t|does not)|redirect URI/)

test('Connect says once that Hypersona is out of reach', async ({ page }) => {
  await page.route(`${HYPERSONA}/**`, (route) => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: 'Connect with Hypersona' }).tap()
  await expect(messages(page)).toHaveText(['Recall can’t reach Hypersona right now. Try again in a moment.'])
  await expect(page.getByRole('button', { name: 'Connect with Hypersona' })).toBeEnabled()
})

test('Connect says that Hypersona refused Recall when it did', async ({ page }) => {
  const headers = { 'access-control-allow-origin': '*' }
  await page.route(`${HYPERSONA}/**`, (route) => route.request().url().includes('/.well-known/')
    ? route.fulfill({ headers, json: {
        issuer: HYPERSONA,
        authorization_endpoint: `${HYPERSONA}/oauth/authorize`,
        token_endpoint: `${HYPERSONA}/oauth/token`,
        pushed_authorization_request_endpoint: `${HYPERSONA}/oauth/par`,
        code_challenge_methods_supported: ['S256'],
        response_types_supported: ['code'],
      } })
    : route.fulfill({ status: 401, headers, json: { error: 'invalid_client' } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Connect with Hypersona' }).tap()
  await expect(messages(page)).toHaveText(['Hypersona didn’t accept Recall at this address.'])
})
