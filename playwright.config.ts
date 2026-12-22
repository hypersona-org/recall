import { defineConfig, devices } from '@playwright/test'

// Phone checks of the app in a browser. They need no Hypersona: the board is kept in memory (e2e/fake-sync.ts).
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:5190', trace: 'off' },
  projects: [{ name: 'phone', use: { ...devices['Pixel 7'] } }],
  webServer: {
    command: 'npx vite --port 5190 --strictPort',
    env: { RECALL_E2E: '1' },
    url: 'http://localhost:5190',
    reuseExistingServer: !process.env.CI,
  },
})
