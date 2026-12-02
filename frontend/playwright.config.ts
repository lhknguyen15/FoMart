import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests', fullyParallel: false, workers: 1, timeout: 20_000,
  reporter: [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/browser.xml' }]],
  use: { channel: process.env.FOMART_BROWSER_CHANNEL, baseURL: 'https://127.0.0.1:5187', ignoreHTTPSErrors: true, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 5187', url: 'https://127.0.0.1:5187', ignoreHTTPSErrors: true, reuseExistingServer: false },
})
